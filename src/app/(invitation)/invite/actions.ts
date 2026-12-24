"use server";

import { ACTIVE_WORKSPACE_COOKIE } from "@/data/workspaces";
import { db } from "@/db";
import { user } from "@/db/auth-schema";
import { workspaceInvitations, workspaceMembers } from "@/db/schema";
import { requireSession } from "@/lib/auth-session";
import { hashInvitationToken } from "@/lib/invitation-token";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect, RedirectType } from "next/navigation";
import z from "zod";

export type AcceptInvitationState = {
  error: string | null;
};

type AcceptanceResult = { workspaceId: string } | { error: string };

export async function acceptWorkspaceInvitation(
  _previousState: AcceptInvitationState,
  formData: FormData,
): Promise<AcceptInvitationState> {
  const session = await requireSession();
  const validation = z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .safeParse(formData.get("token"));

  if (!validation.success) {
    return { error: "The invitation link is invalid." };
  }

  const tokenHash = hashInvitationToken(validation.data);
  const cookieStore = await cookies();

  let result: AcceptanceResult;
  try {
    result = await db.transaction(async (tx): Promise<AcceptanceResult> => {
      const [currentUser] = await tx
        .select({
          email: user.email,
          emailVerified: user.emailVerified,
        })
        .from(user)
        .where(eq(user.id, session.user.id))
        .for("share");

      if (!currentUser || !currentUser.emailVerified) {
        return {
          error: "Verify your email address before accepting the invitation",
        };
      }

      const email = currentUser.email.trim().toLowerCase();

      const [invitation] = await tx
        .update(workspaceInvitations)
        .set({
          acceptedAt: sql`clock_timestamp()`,
          acceptedByUserId: session.user.id,
        })
        .where(
          and(
            eq(workspaceInvitations.tokenHash, tokenHash),
            eq(workspaceInvitations.email, email),
            isNull(workspaceInvitations.acceptedAt),
            isNull(workspaceInvitations.revokedAt),
            gt(workspaceInvitations.expiresAt, sql`clock_timestamp()`),
          ),
        )
        .returning({
          workspaceId: workspaceInvitations.workspaceId,
          role: workspaceInvitations.role,
        });

      if (!invitation) {
        return {
          error:
            "This invitation is unavailable. It may have expired, been used or revoked, or belong to another email.",
        };
      }

      await tx
        .insert(workspaceMembers)
        .values({
          workspaceId: invitation.workspaceId,
          userId: session.user.id,
          role: invitation.role,
        })
        .onConflictDoNothing({
          target: [workspaceMembers.workspaceId, workspaceMembers.userId],
        });

      return { workspaceId: invitation.workspaceId };
    });
  } catch {
    console.error("Invitation acceptance transaction failed.");

    return {
      error: "Could not accept the invitation. Please try again.",
    };
  }

  if ("error" in result) {
    return { error: result.error };
  }

  cookieStore.set(ACTIVE_WORKSPACE_COOKIE, result.workspaceId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  redirect("/dashboard", RedirectType.replace);
}
