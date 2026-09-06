import "server-only";

import { eq } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/db";
import { workspaceMembers } from "@/db/schema";
import { requireSession } from "@/lib/auth-session";
import { cookies } from "next/headers";

export const ACTIVE_WORKSPACE_COOKIE = "sceneproof.active-workspace";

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
