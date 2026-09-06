"use server";

import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { user } from "@/db/auth-schema";
import { workspaceInvitations, workspaceMembers } from "@/db/schema";
import { requireSession } from "@/lib/auth-session";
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

    await db.insert(workspaceInvitations).values({
      workspaceId,
      email,
      role,
      tokenHash,
      invitedByUserId: session.user.id,
      expiresAt,
    });

    return {
      error: null,
      invitationUrl: invitationUrl.toString(),
      expiresAt: expiresAt.toISOString(),
    };
  } catch (error) {
    console.error("Failed to create workspace invitation:", error);

    return {
      error: "Could not create the invitation. Please try again.",
    };
  }
}
