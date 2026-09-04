import "server-only";

import { desc, eq } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/db";
import { projects } from "@/db/schema";
import { getCurrentWorkspaceMembership } from "@/data/workspaces";

export const getCurrentWorkspaceProjects = cache(async () => {
  const membership = await getCurrentWorkspaceMembership();

  if (!membership) {
    return null;
  }

  const projectRows = await db.query.projects.findMany({
    where: eq(projects.workspaceId, membership.workspaceId),
    orderBy: [desc(projects.createdAt)],
  });

  return {
    membership,
    projects: projectRows,
  };
});
