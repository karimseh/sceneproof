import "server-only";

import { eq } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/db";
import { workspaceMembers } from "@/db/schema";
import { requireSession } from "@/lib/auth-session";

export const getCurrentWorkspaceMembership = cache(async () => {
  const session = await requireSession();

  return db.query.workspaceMembers.findFirst({
    where: eq(workspaceMembers.userId, session.user.id),
    with: {
      workspace: true,
    },
    orderBy: (members, { asc }) => [asc(members.createdAt)],
  });
});
