import { db } from "@/db";
import { workspaceInvitations, workspaces } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth-session";
import { hashInvitationToken } from "@/lib/invitation-token";
import { and, eq, gt, isNull } from "drizzle-orm";
import "server-only";
import z from "zod";

const invitationTokensSchema = z
  .string()
  .length(64)
  .regex(/^[a-f0-9]{64}$/);

type InvitationPreview =
  | { status: "invalid" }
  | { status: "sign_in" }
  | { status: "verify_email"; email: string }
  | {
      status: "ready";
      invitation: {
        workspaceName: string;
        role: "member" | "viewer";
        expiresAt: Date;
      };
    };

export async function getInvitationPreview(
  token: unknown,
): Promise<InvitationPreview> {
  const validation = invitationTokensSchema.safeParse(token);

  if (!validation.success) {
    return { status: "invalid" };
  }

  const session = await getCurrentSession();
  if (!session) {
    return { status: "sign_in" };
  }

  const email = session.user.email.trim().toLowerCase();
  const tokenHash = hashInvitationToken(validation.data);

  const [invitation] = await db
    .select({
      workspaceName: workspaces.name,
      role: workspaceInvitations.role,
      expiresAt: workspaceInvitations.expiresAt,
    })
    .from(workspaceInvitations)
    .innerJoin(workspaces, eq(workspaceInvitations.workspaceId, workspaces.id))
    .where(
      and(
        eq(workspaceInvitations.tokenHash, tokenHash),
        eq(workspaceInvitations.email, email),
        isNull(workspaceInvitations.acceptedAt),
        isNull(workspaceInvitations.revokedAt),
        gt(workspaceInvitations.expiresAt, new Date()),
      ),
    )
    .limit(1);

  if (!invitation) {
    return { status: "invalid" };
  }

  if (!session.user.emailVerified) {
    return { status: "verify_email", email: session.user.email };
  }

  return {
    status: "ready",
    invitation,
  };
}
