"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentWorkspaceMembership } from "@/data/workspaces";
import { db } from "@/db";
import { annotations, modelVersions, projects } from "@/db/schema";

const coordinateSchema = z.number().finite();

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

export type CreateAnnotationResult =
  | {
      success: true;
      annotationId: string;
    }
  | {
      success: false;
      error: string;
    };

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

  if (!membership || membership.role === "viewer") {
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
