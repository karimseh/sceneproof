import "server-only";

import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { getCurrentWorkspaceMembership } from "@/data/workspaces";
import { db } from "@/db";
import { user } from "@/db/auth-schema";
import {
  annotationComments,
  annotations,
  modelVersions,
  projects,
} from "@/db/schema";
import type { AnnotationReply, ModelAnnotation } from "@/types/annotations";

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
      authorUserId: annotations.authorUserId,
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

  if (rows.length === 0) {
    return [];
  }

  const annotationIds = rows.map((row) => row.id);

  const commentRows = await db
    .select({
      id: annotationComments.id,
      annotationId: annotationComments.annotationId,
      body: annotationComments.body,
      authorUserId: annotationComments.authorUserId,
      createdAt: annotationComments.createdAt,
      authorName: user.name,
      authorImage: user.image,
    })
    .from(annotationComments)
    .leftJoin(user, eq(annotationComments.authorUserId, user.id))
    .where(inArray(annotationComments.annotationId, annotationIds))
    .orderBy(asc(annotationComments.createdAt));

  const repliesByAnnotationId = new Map<string, AnnotationReply[]>();

  for (const comment of commentRows) {
    const list = repliesByAnnotationId.get(comment.annotationId) ?? [];
    list.push({
      id: comment.id,
      body: comment.body,
      authorUserId: comment.authorUserId,
      createdAt: comment.createdAt.toISOString(),
      author: comment.authorName
        ? {
            name: comment.authorName,
            image: comment.authorImage,
          }
        : null,
    });
    repliesByAnnotationId.set(comment.annotationId, list);
  }

  return rows.map((row) => ({
    id: row.id,
    body: row.body,
    meshName: row.meshName,
    gltfNodeIndex: row.gltfNodeIndex,
    authorUserId: row.authorUserId,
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
    replies: repliesByAnnotationId.get(row.id) ?? [],
  }));
}
