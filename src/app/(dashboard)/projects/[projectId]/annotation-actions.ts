"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentWorkspaceMembership } from "@/data/workspaces";
import { db } from "@/db";
import {
  annotationComments,
  annotations,
  modelVersions,
  projects,
} from "@/db/schema";

const coordinateSchema = z.number().finite();

const bodySchema = z
  .string()
  .trim()
  .min(1, "Comment cannot be empty.")
  .max(2_000, "Comment cannot exceed 2,000 characters.");

const createAnnotationSchema = z.object({
  modelVersionId: z.uuid(),

  body: z
    .string()
    .trim()
    .min(1, "Annotation cannot be empty.")
    .max(2_000, "Annotation cannot exceed 2,000 characters."),

  meshName: z.string().trim().max(255).nullable(),

  gltfNodeIndex: z.number().int().nonnegative().nullable(),

  position: z.object({
    x: coordinateSchema,
    y: coordinateSchema,
    z: coordinateSchema,
  }),
});

const updateAnnotationStatusSchema = z.object({
  annotationId: z.uuid(),
  status: z.enum(["open", "resolved"]),
});

const updateAnnotationBodySchema = z.object({
  annotationId: z.uuid(),
  body: z
    .string()
    .trim()
    .min(1, "Annotation cannot be empty.")
    .max(2_000, "Annotation cannot exceed 2,000 characters."),
});

const deleteAnnotationSchema = z.object({
  annotationId: z.uuid(),
});

const createCommentSchema = z.object({
  annotationId: z.uuid(),
  body: bodySchema,
});

const deleteCommentSchema = z.object({
  commentId: z.uuid(),
});

export type CreateAnnotationResult =
  | {
      success: true;
      annotationId: string;
    }
  | {
      success: false;
      error: string;
    };

export type AnnotationActionResult =
  { success: true } | { success: false; error: string };

export type UpdateAnnotationStatusResult = AnnotationActionResult;

export async function createAnnotation(
  input: unknown,
): Promise<CreateAnnotationResult> {
  const validation = createAnnotationSchema.safeParse(input);

  if (!validation.success) {
    return {
      success: false,
      error: validation.error.issues[0]?.message || "Invalid annotation.",
    };
  }

  const membership = await getCurrentWorkspaceMembership();

  if (!membership) {
    return {
      success: false,
      error: "You do not have permission to create annotations.",
    };
  }

  const [modelVersion] = await db
    .select({
      id: modelVersions.id,
      projectId: modelVersions.projectId,
      status: modelVersions.status,
    })
    .from(modelVersions)
    .innerJoin(projects, eq(modelVersions.projectId, projects.id))
    .where(
      and(
        eq(modelVersions.id, validation.data.modelVersionId),
        eq(projects.workspaceId, membership.workspaceId),
      ),
    )
    .limit(1);

  if (!modelVersion || modelVersion.status !== "ready") {
    return {
      success: false,
      error: "Model version not found.",
    };
  }

  try {
    const [annotation] = await db
      .insert(annotations)
      .values({
        modelVersionId: modelVersion.id,
        authorUserId: membership.userId,
        body: validation.data.body,
        meshName: validation.data.meshName,
        gltfNodeIndex: validation.data.gltfNodeIndex,
        positionX: validation.data.position.x,
        positionY: validation.data.position.y,
        positionZ: validation.data.position.z,
      })
      .returning({
        id: annotations.id,
      });

    if (!annotation) {
      throw new Error("Annotation insert returned no record.");
    }

    revalidatePath(`/projects/${modelVersion.projectId}`);

    return {
      success: true,
      annotationId: annotation.id,
    };
  } catch (error) {
    console.error("Error creating annotation:", error);

    return {
      success: false,
      error: "Failed to create annotation.",
    };
  }
}

export async function updateAnnotationStatus(
  input: unknown,
): Promise<UpdateAnnotationStatusResult> {
  const validation = updateAnnotationStatusSchema.safeParse(input);

  if (!validation.success) {
    return {
      success: false,
      error: "Invalid annotation status.",
    };
  }

  const membership = await getCurrentWorkspaceMembership();

  if (!membership || membership.role === "viewer") {
    return {
      success: false,
      error: "You do not have permission to resolve or reopen annotations.",
    };
  }

  try {
    const [annotation] = await db
      .select({
        id: annotations.id,
        projectId: modelVersions.projectId,
      })
      .from(annotations)
      .innerJoin(
        modelVersions,
        eq(annotations.modelVersionId, modelVersions.id),
      )
      .innerJoin(projects, eq(modelVersions.projectId, projects.id))
      .where(
        and(
          eq(annotations.id, validation.data.annotationId),
          eq(projects.workspaceId, membership.workspaceId),
        ),
      )
      .limit(1);

    if (!annotation) {
      return {
        success: false,
        error: "Annotation not found.",
      };
    }

    await db
      .update(annotations)
      .set({
        status: validation.data.status,
        updatedAt: new Date(),
      })
      .where(eq(annotations.id, annotation.id));

    revalidatePath(`/projects/${annotation.projectId}`);

    return { success: true };
  } catch (error) {
    console.error("Error updating annotation status:", error);

    return {
      success: false,
      error: "Failed to update annotation.",
    };
  }
}

export async function updateAnnotationBody(
  input: unknown,
): Promise<AnnotationActionResult> {
  const validation = updateAnnotationBodySchema.safeParse(input);

  if (!validation.success) {
    return {
      success: false,
      error: validation.error.issues[0]?.message || "Invalid annotation.",
    };
  }

  const membership = await getCurrentWorkspaceMembership();

  if (!membership) {
    return {
      success: false,
      error: "You do not have permission to edit annotations.",
    };
  }

  try {
    const [annotation] = await db
      .select({
        id: annotations.id,
        authorUserId: annotations.authorUserId,
        projectId: modelVersions.projectId,
      })
      .from(annotations)
      .innerJoin(
        modelVersions,
        eq(annotations.modelVersionId, modelVersions.id),
      )
      .innerJoin(projects, eq(modelVersions.projectId, projects.id))
      .where(
        and(
          eq(annotations.id, validation.data.annotationId),
          eq(projects.workspaceId, membership.workspaceId),
        ),
      )
      .limit(1);

    if (!annotation) {
      return { success: false, error: "Annotation not found." };
    }

    const canModify =
      annotation.authorUserId === membership.userId ||
      membership.role === "owner" ||
      membership.role === "admin";

    if (!canModify) {
      return {
        success: false,
        error: "You can only edit your own annotations.",
      };
    }

    await db
      .update(annotations)
      .set({
        body: validation.data.body,
        updatedAt: new Date(),
      })
      .where(eq(annotations.id, annotation.id));

    revalidatePath(`/projects/${annotation.projectId}`);
    return { success: true };
  } catch (error) {
    console.error("Error updating annotation:", error);
    return { success: false, error: "Failed to update annotation." };
  }
}

export async function deleteAnnotation(
  input: unknown,
): Promise<AnnotationActionResult> {
  const validation = deleteAnnotationSchema.safeParse(input);

  if (!validation.success) {
    return { success: false, error: "Invalid annotation." };
  }

  const membership = await getCurrentWorkspaceMembership();

  if (!membership) {
    return {
      success: false,
      error: "You do not have permission to delete annotations.",
    };
  }

  try {
    const [annotation] = await db
      .select({
        id: annotations.id,
        authorUserId: annotations.authorUserId,
        projectId: modelVersions.projectId,
      })
      .from(annotations)
      .innerJoin(
        modelVersions,
        eq(annotations.modelVersionId, modelVersions.id),
      )
      .innerJoin(projects, eq(modelVersions.projectId, projects.id))
      .where(
        and(
          eq(annotations.id, validation.data.annotationId),
          eq(projects.workspaceId, membership.workspaceId),
        ),
      )
      .limit(1);

    if (!annotation) {
      return { success: false, error: "Annotation not found." };
    }

    const canDelete =
      annotation.authorUserId === membership.userId ||
      membership.role === "owner" ||
      membership.role === "admin";

    if (!canDelete) {
      return {
        success: false,
        error: "You can only delete your own annotations.",
      };
    }

    await db.delete(annotations).where(eq(annotations.id, annotation.id));

    revalidatePath(`/projects/${annotation.projectId}`);
    return { success: true };
  } catch (error) {
    console.error("Error deleting annotation:", error);
    return { success: false, error: "Failed to delete annotation." };
  }
}

export async function createAnnotationComment(
  input: unknown,
): Promise<AnnotationActionResult> {
  const validation = createCommentSchema.safeParse(input);

  if (!validation.success) {
    return {
      success: false,
      error: validation.error.issues[0]?.message || "Invalid reply.",
    };
  }

  const membership = await getCurrentWorkspaceMembership();

  if (!membership) {
    return {
      success: false,
      error: "You do not have permission to post replies.",
    };
  }

  try {
    const [annotation] = await db
      .select({
        id: annotations.id,
        projectId: modelVersions.projectId,
      })
      .from(annotations)
      .innerJoin(
        modelVersions,
        eq(annotations.modelVersionId, modelVersions.id),
      )
      .innerJoin(projects, eq(modelVersions.projectId, projects.id))
      .where(
        and(
          eq(annotations.id, validation.data.annotationId),
          eq(projects.workspaceId, membership.workspaceId),
        ),
      )
      .limit(1);

    if (!annotation) {
      return { success: false, error: "Annotation not found." };
    }

    await db.insert(annotationComments).values({
      annotationId: annotation.id,
      authorUserId: membership.userId,
      body: validation.data.body,
    });

    revalidatePath(`/projects/${annotation.projectId}`);
    return { success: true };
  } catch (error) {
    console.error("Error creating annotation reply:", error);
    return { success: false, error: "Failed to post reply." };
  }
}

export async function deleteAnnotationComment(
  input: unknown,
): Promise<AnnotationActionResult> {
  const validation = deleteCommentSchema.safeParse(input);

  if (!validation.success) {
    return { success: false, error: "Invalid reply." };
  }

  const membership = await getCurrentWorkspaceMembership();

  if (!membership) {
    return {
      success: false,
      error: "You do not have permission to delete replies.",
    };
  }

  try {
    const [comment] = await db
      .select({
        id: annotationComments.id,
        authorUserId: annotationComments.authorUserId,
        projectId: modelVersions.projectId,
      })
      .from(annotationComments)
      .innerJoin(
        annotations,
        eq(annotationComments.annotationId, annotations.id),
      )
      .innerJoin(
        modelVersions,
        eq(annotations.modelVersionId, modelVersions.id),
      )
      .innerJoin(projects, eq(modelVersions.projectId, projects.id))
      .where(
        and(
          eq(annotationComments.id, validation.data.commentId),
          eq(projects.workspaceId, membership.workspaceId),
        ),
      )
      .limit(1);

    if (!comment) {
      return { success: false, error: "Reply not found." };
    }

    const canDelete =
      comment.authorUserId === membership.userId ||
      membership.role === "owner" ||
      membership.role === "admin";

    if (!canDelete) {
      return {
        success: false,
        error: "You can only delete your own replies.",
      };
    }

    await db
      .delete(annotationComments)
      .where(eq(annotationComments.id, comment.id));

    revalidatePath(`/projects/${comment.projectId}`);
    return { success: true };
  } catch (error) {
    console.error("Error deleting annotation reply:", error);
    return { success: false, error: "Failed to delete reply." };
  }
}
