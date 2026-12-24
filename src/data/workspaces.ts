import "server-only";

import { and, asc, desc, eq, gt, isNull } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/db";
import { user } from "@/db/auth-schema";
import { workspaceInvitations, workspaceMembers } from "@/db/schema";
import { requireSession } from "@/lib/auth-session";
import { cookies } from "next/headers";

export const ACTIVE_WORKSPACE_COOKIE = "sceneproof.active-workspace";

export type WorkspaceRole = "owner" | "admin" | "member" | "viewer";

const ROLE_ORDER: Record<WorkspaceRole, number> = {
  owner: 0,
  admin: 1,
  member: 2,
  viewer: 3,
};

export const getWorkspaceMembershipForCurrentUser = cache(async () => {
  const session = await requireSession();

  return db.query.workspaceMembers.findMany({
    where: eq(workspaceMembers.userId, session.user.id),
    with: {
      workspace: true,
    },
    orderBy: (members, { asc }) => [
      asc(members.createdAt),
      asc(members.workspaceId),
    ],
  });
});

export const getCurrentWorkspaceMembership = cache(async () => {
  const memberships = await getWorkspaceMembershipForCurrentUser();
  const cookieStore = await cookies();

  const activeWorkspaceId = cookieStore.get(ACTIVE_WORKSPACE_COOKIE)?.value;

  const activeMembership = memberships.find(
    (membership) => membership.workspaceId === activeWorkspaceId,
  );
  return activeMembership ?? memberships[0];
});

export type WorkspaceMemberRecord = {
  userId: string;
  name: string;
  email: string;
  role: WorkspaceRole;
  joinedAt: string;
};

export const getCurrentWorkspaceMembers = cache(
  async (): Promise<WorkspaceMemberRecord[]> => {
    const membership = await getCurrentWorkspaceMembership();

    if (!membership) {
      return [];
    }

    const rows = await db
      .select({
        userId: workspaceMembers.userId,
        role: workspaceMembers.role,
        createdAt: workspaceMembers.createdAt,
        name: user.name,
        email: user.email,
      })
      .from(workspaceMembers)
      .innerJoin(user, eq(workspaceMembers.userId, user.id))
      .where(eq(workspaceMembers.workspaceId, membership.workspaceId))
      .orderBy(asc(workspaceMembers.createdAt));

    return rows
      .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role])
      .map((row) => ({
        userId: row.userId,
        name: row.name,
        email: row.email,
        role: row.role,
        joinedAt: row.createdAt.toISOString(),
      }));
  },
);

export type PendingInvitationRecord = {
  id: string;
  email: string;
  role: "member" | "viewer";
  expiresAt: string;
  createdAt: string;
  invitedByName: string | null;
};

export const getCurrentWorkspacePendingInvitations = cache(
  async (): Promise<PendingInvitationRecord[]> => {
    const membership = await getCurrentWorkspaceMembership();

    if (
      !membership ||
      (membership.role !== "owner" && membership.role !== "admin")
    ) {
      return [];
    }

    const rows = await db
      .select({
        id: workspaceInvitations.id,
        email: workspaceInvitations.email,
        role: workspaceInvitations.role,
        expiresAt: workspaceInvitations.expiresAt,
        createdAt: workspaceInvitations.createdAt,
        invitedByName: user.name,
      })
      .from(workspaceInvitations)
      .leftJoin(user, eq(workspaceInvitations.invitedByUserId, user.id))
      .where(
        and(
          eq(workspaceInvitations.workspaceId, membership.workspaceId),
          isNull(workspaceInvitations.acceptedAt),
          isNull(workspaceInvitations.revokedAt),
          gt(workspaceInvitations.expiresAt, new Date()),
        ),
      )
      .orderBy(desc(workspaceInvitations.createdAt));

    return rows.map((row) => ({
      id: row.id,
      email: row.email,
      role: row.role,
      expiresAt: row.expiresAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
      invitedByName: row.invitedByName,
    }));
  },
);
