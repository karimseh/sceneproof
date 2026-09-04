import "server-only";

import { and, desc, eq } from "drizzle-orm";
import { cache } from "react";
import { z } from "zod";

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

export const getProjectForCurrentWorkspace = cache(
  async (projectId: string) => {
    const validProjectId = z.uuid().safeParse(projectId);

    if (!validProjectId.success) {
      return null;
    }

    const membership = await getCurrentWorkspaceMembership();

    if (!membership) {
      return null;
    }

    return db.query.projects.findFirst({
      where: and(
        eq(projects.id, validProjectId.data),
        eq(projects.workspaceId, membership.workspaceId),
      ),
    });
  },
);
