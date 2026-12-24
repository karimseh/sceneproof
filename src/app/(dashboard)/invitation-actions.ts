"use server";

import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { user } from "@/db/auth-schema";
import { workspaceInvitations, workspaceMembers } from "@/db/schema";
import { requireSession } from "@/lib/auth-session";
import { sendEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { createInvitationToken } from "@/lib/invitation-token";

const invitationSchema = z.object({
  workspaceId: z.uuid(),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  role: z.enum(["member", "viewer"]),
});

export type CreateWorkspaceInvitationState = {
  error: string | null;
  invitationUrl?: string;
  expiresAt?: string;
  emailSent?: boolean;
  replacedExisting?: boolean;
};

export async function createWorkspaceInvitation(
  _previousState: CreateWorkspaceInvitationState,
  formData: FormData,
): Promise<CreateWorkspaceInvitationState> {
  const session = await requireSession();

  const validation = invitationSchema.safeParse({
    workspaceId: formData.get("workspaceId"),
    email: formData.get("email"),
    role: formData.get("role"),
  });

  if (!validation.success) {
    return {
      error: "Please provide a valid workspace, email address, and role.",
    };
  }

  const { workspaceId, email, role } = validation.data;

  try {
    const membership = await db.query.workspaceMembers.findFirst({
      where: and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.userId, session.user.id),
      ),
      with: {
        workspace: {
          columns: {
            name: true,
          },
        },
      },
    });

    if (
      !membership ||
      (membership.role !== "owner" && membership.role !== "admin")
    ) {
      return {
        error: "Only workspace owners and admins can invite people.",
      };
    }

    const [existingMember] = await db
      .select({ userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .innerJoin(user, eq(workspaceMembers.userId, user.id))
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          sql`lower(${user.email}) = ${email}`,
        ),
      )
      .limit(1);

    if (existingMember) {
      return {
        error: "This person is already a member of this workspace.",
      };
    }

    const { token, tokenHash, expiresAt } = createInvitationToken();

    const invitationUrl = new URL("/invite", env.BETTER_AUTH_URL);
    invitationUrl.searchParams.set("token", token);

    const { replacedCount } = await db.transaction(async (tx) => {
      const revokedInvitations = await tx
        .update(workspaceInvitations)
        .set({
          revokedAt: sql`clock_timestamp()`,
        })
        .where(
          and(
            eq(workspaceInvitations.workspaceId, workspaceId),
            eq(workspaceInvitations.email, email),
            isNull(workspaceInvitations.acceptedAt),
            isNull(workspaceInvitations.revokedAt),
            gt(workspaceInvitations.expiresAt, sql`clock_timestamp()`),
          ),
        )
        .returning({ id: workspaceInvitations.id });

      await tx.insert(workspaceInvitations).values({
        workspaceId,
        email,
        role,
        tokenHash,
        invitedByUserId: session.user.id,
        expiresAt,
      });

      return { replacedCount: revokedInvitations.length };
    });

    let emailSent = false;

    try {
      await sendEmail({
        to: email,
        subject: `You've been invited to ${membership.workspace.name} on SceneProof`,
        text: [
          `${session.user.name} invited you to join "${membership.workspace.name}" on SceneProof as a ${role}.`,
          "",
          "Open this link to accept your invitation:",
          invitationUrl.toString(),
          "",
          `This invitation expires on ${expiresAt.toUTCString()}.`,
          "If you weren't expecting this invitation, you can safely ignore this email.",
        ].join("\n"),
      });
      emailSent = true;
    } catch (emailError) {
      console.error("Failed to send workspace invitation email:", emailError);
    }

    revalidatePath("/team");

    return {
      error: null,
      invitationUrl: invitationUrl.toString(),
      expiresAt: expiresAt.toISOString(),
      emailSent,
      replacedExisting: replacedCount > 0,
    };
  } catch (error) {
    console.error("Failed to create workspace invitation:", error);

    return {
      error: "Could not create the invitation. Please try again.",
    };
  }
}

const manageInvitationSchema = z.object({
  workspaceId: z.uuid(),
  invitationId: z.uuid(),
});

export type RevokeWorkspaceInvitationResult =
  { success: true } | { success: false; error: string };

export async function revokeWorkspaceInvitation(
  input: unknown,
): Promise<RevokeWorkspaceInvitationResult> {
  const session = await requireSession();
  const validation = manageInvitationSchema.safeParse(input);

  if (!validation.success) {
    return { success: false, error: "Invalid invitation." };
  }

  const { workspaceId, invitationId } = validation.data;

  try {
    const membership = await db.query.workspaceMembers.findFirst({
      where: and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.userId, session.user.id),
      ),
    });

    if (
      !membership ||
      (membership.role !== "owner" && membership.role !== "admin")
    ) {
      return {
        success: false,
        error: "Only workspace owners and admins can revoke invitations.",
      };
    }

    const [revoked] = await db
      .update(workspaceInvitations)
      .set({
        revokedAt: sql`clock_timestamp()`,
      })
      .where(
        and(
          eq(workspaceInvitations.id, invitationId),
          eq(workspaceInvitations.workspaceId, workspaceId),
          isNull(workspaceInvitations.acceptedAt),
          isNull(workspaceInvitations.revokedAt),
        ),
      )
      .returning({ id: workspaceInvitations.id });

    if (!revoked) {
      return {
        success: false,
        error: "Invitation not found or already closed.",
      };
    }

    revalidatePath("/team");
    return { success: true };
  } catch (error) {
    console.error("Failed to revoke workspace invitation:", error);
    return {
      success: false,
      error: "Could not revoke the invitation. Please try again.",
    };
  }
}

export type ResendWorkspaceInvitationResult =
  | {
      success: true;
      emailSent: boolean;
      invitationUrl: string;
    }
  | { success: false; error: string };

export async function resendWorkspaceInvitation(
  input: unknown,
): Promise<ResendWorkspaceInvitationResult> {
  const session = await requireSession();
  const validation = manageInvitationSchema.safeParse(input);

  if (!validation.success) {
    return { success: false, error: "Invalid invitation." };
  }

  const { workspaceId, invitationId } = validation.data;

  try {
    const membership = await db.query.workspaceMembers.findFirst({
      where: and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.userId, session.user.id),
      ),
      with: {
        workspace: {
          columns: {
            name: true,
          },
        },
      },
    });

    if (
      !membership ||
      (membership.role !== "owner" && membership.role !== "admin")
    ) {
      return {
        success: false,
        error: "Only workspace owners and admins can resend invitations.",
      };
    }

    const { token, tokenHash, expiresAt } = createInvitationToken();
    const invitationUrl = new URL("/invite", env.BETTER_AUTH_URL);
    invitationUrl.searchParams.set("token", token);

    const rotated = await db.transaction(async (tx) => {
      const [existing] = await tx
        .update(workspaceInvitations)
        .set({
          revokedAt: sql`clock_timestamp()`,
        })
        .where(
          and(
            eq(workspaceInvitations.id, invitationId),
            eq(workspaceInvitations.workspaceId, workspaceId),
            isNull(workspaceInvitations.acceptedAt),
            isNull(workspaceInvitations.revokedAt),
            gt(workspaceInvitations.expiresAt, sql`clock_timestamp()`),
          ),
        )
        .returning({
          email: workspaceInvitations.email,
          role: workspaceInvitations.role,
        });

      if (!existing) {
        return null;
      }

      await tx.insert(workspaceInvitations).values({
        workspaceId,
        email: existing.email,
        role: existing.role,
        tokenHash,
        invitedByUserId: session.user.id,
        expiresAt,
      });

      return existing;
    });

    if (!rotated) {
      return {
        success: false,
        error: "Invitation is no longer active.",
      };
    }

    let emailSent = false;

    try {
      await sendEmail({
        to: rotated.email,
        subject: `Reminder: You've been invited to ${membership.workspace.name} on SceneProof`,
        text: [
          `${session.user.name} resent your invitation to join "${membership.workspace.name}" on SceneProof as a ${rotated.role}.`,
          "",
          "Open this link to accept your invitation:",
          invitationUrl.toString(),
          "",
          `This new link replaces your previous invitation and expires on ${expiresAt.toUTCString()}.`,
        ].join("\n"),
      });
      emailSent = true;
    } catch (emailError) {
      console.error("Failed to resend workspace invitation email:", emailError);
    }

    revalidatePath("/team");

    return {
      success: true,
      emailSent,
      invitationUrl: invitationUrl.toString(),
    };
  } catch (error) {
    console.error("Failed to resend workspace invitation:", error);
    return {
      success: false,
      error: "Could not resend the invitation. Please try again.",
    };
  }
}
