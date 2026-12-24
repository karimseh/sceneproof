"use server";

import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";

import { getReadyModelDownloadUrlForCurrentWorkspace } from "@/data/models";
import { getCurrentWorkspaceMembership } from "@/data/workspaces";
import { db } from "@/db";
import { modelVersions, projects } from "@/db/schema";
import { storageBucket, storageClient } from "@/lib/storage";

export type RefreshModelDownloadUrlResult =
  | {
      success: true;
      downloadUrl: string;
    }
  | {
      success: false;
      error: string;
    };

export async function refreshModelDownloadUrl(
  modelVersionId: string,
): Promise<RefreshModelDownloadUrlResult> {
  try {
    const downloadUrl =
      await getReadyModelDownloadUrlForCurrentWorkspace(modelVersionId);

    if (!downloadUrl) {
      return {
        success: false,
        error: "Model version not found.",
      };
    }

    return {
      success: true,
      downloadUrl,
    };
  } catch (error) {
    console.error("Failed to refresh model download URL:", error);

    return {
      success: false,
      error: "Could not refresh model download link.",
    };
  }
}

const deleteModelVersionSchema = z.object({
  projectId: z.uuid(),
  modelVersionId: z.uuid(),
});

export type DeleteModelVersionResult =
  { success: true } | { success: false; error: string };

export async function deleteModelVersion(
  input: unknown,
): Promise<DeleteModelVersionResult> {
  const validation = deleteModelVersionSchema.safeParse(input);

  if (!validation.success) {
    return { success: false, error: "Invalid model version." };
  }

  const membership = await getCurrentWorkspaceMembership();

  if (
    !membership ||
    (membership.role !== "owner" && membership.role !== "admin")
  ) {
    return {
      success: false,
      error: "Only workspace owners and admins can delete model versions.",
    };
  }

  const { projectId, modelVersionId } = validation.data;

  try {
    const [modelVersion] = await db
      .select({
        id: modelVersions.id,
        storageKey: modelVersions.storageKey,
      })
      .from(modelVersions)
      .innerJoin(projects, eq(modelVersions.projectId, projects.id))
      .where(
        and(
          eq(modelVersions.id, modelVersionId),
          eq(modelVersions.projectId, projectId),
          eq(projects.workspaceId, membership.workspaceId),
        ),
      )
      .limit(1);

    if (!modelVersion) {
      return { success: false, error: "Model version not found." };
    }

    await db.delete(modelVersions).where(eq(modelVersions.id, modelVersion.id));

    after(async () => {
      try {
        await storageClient.send(
          new DeleteObjectCommand({
            Bucket: storageBucket,
            Key: modelVersion.storageKey,
          }),
        );
      } catch (storageError) {
        console.error(
          "Failed to delete model version object from storage:",
          storageError,
        );
      }
    });

    revalidatePath(`/projects/${projectId}`);
    return { success: true };
  } catch (error) {
    console.error("Failed to delete model version:", error);
    return {
      success: false,
      error: "Could not delete the model version. Please try again.",
    };
  }
}
