import "server-only";

import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";

import { getCurrentWorkspaceMembership } from "@/data/workspaces";
import { db } from "@/db";
import { user } from "@/db/auth-schema";
import { annotations, modelVersions, projects } from "@/db/schema";
import type { ModelAnnotation } from "@/types/annotations";

export async function getAnnotationsForModelVersion(
  modelVersionId: string,
): Promise<ModelAnnotation[]> {
  const validId = z.uuid().safeParse(modelVersionId);

  if (!validId.success) {
    return [];
  }

  const membership = await getCurrentWorkspaceMembership();

  if (!membership) {
    return [];
  }

  const rows = await db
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

  return rows.map((row) => ({
    id: row.id,
    body: row.body,
    meshName: row.meshName,
    gltfNodeIndex: row.gltfNodeIndex,
    position: {
      x: row.positionX,
      y: row.positionY,
      z: row.positionZ,
    },
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    author: row.authorName
      ? {
          name: row.authorName,
          image: row.authorImage,
        }
      : null,
  }));
}
