import "server-only";

import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";

import { getCurrentWorkspaceMembership } from "@/data/workspaces";
import { db } from "@/db";
import { user } from "@/db/auth-schema";
import { annotations, modelVersions, projects } from "@/db/schema";

export async function getAnnotationsForModelVersion(modelVersionId: string) {
  const validId = z.uuid().safeParse(modelVersionId);

  if (!validId.success) {
    return [];
  }

  const membership = await getCurrentWorkspaceMembership();

  if (!membership) {
    return [];
  }

  return db
    .select({
      id: annotations.id,
      body: annotations.body,
      meshName: annotations.meshName,
      gltfNodeIndex: annotations.gltfNodeIndex,
      positionX: annotations.positionX,
      positionY: annotations.positionY,
      positionZ: annotations.positionZ,
      status: annotations.status,
      createdAt: annotations.createdAt,
      authorName: user.name,
      authorImage: user.image,
    })
    .from(annotations)
    .innerJoin(modelVersions, eq(annotations.modelVersionId, modelVersions.id))
    .innerJoin(projects, eq(modelVersions.projectId, projects.id))
    .leftJoin(user, eq(annotations.authorUserId, user.id))
    .where(
      and(
        eq(modelVersions.id, validId.data),
        eq(projects.workspaceId, membership.workspaceId),
      ),
    )
    .orderBy(asc(annotations.createdAt));
}
