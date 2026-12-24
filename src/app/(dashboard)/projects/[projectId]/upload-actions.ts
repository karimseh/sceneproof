"use server";

import { randomUUID } from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { and, eq, lt, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";

import { db } from "@/db";
import { getCurrentWorkspaceMembership } from "@/data/workspaces";
import { getProjectForCurrentWorkspace } from "@/data/projects";
import { modelVersions, projects } from "@/db/schema";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { GLB_HEADER_READ_BYTES, validateGlbHeader } from "@/lib/glb-validation";
import { storageBucket, storageClient } from "@/lib/storage";
import {
  MAX_MODEL_FILE_SIZE_BYTES,
  MODEL_CONTENT_TYPE,
} from "@/config/model-upload";

const STALE_PENDING_UPLOAD_MS = 15 * 60 * 1000; // 15 minutes (3x presigned PUT TTL)

async function cleanupStalePendingUploadsForProject(projectId: string) {
  try {
    const staleBefore = new Date(Date.now() - STALE_PENDING_UPLOAD_MS);

    const staleRows = await db
      .select({
        id: modelVersions.id,
        storageKey: modelVersions.storageKey,
      })
      .from(modelVersions)
      .where(
        and(
          eq(modelVersions.projectId, projectId),
          eq(modelVersions.status, "pending_upload"),
          lt(modelVersions.createdAt, staleBefore),
        ),
      );

    for (const row of staleRows) {
      try {
        await storageClient.send(
          new DeleteObjectCommand({
            Bucket: storageBucket,
            Key: row.storageKey,
          }),
        );
      } catch (deleteError) {
        console.error(
          "Failed to delete stale upload object from storage:",
          deleteError,
        );
      }

      await db
        .update(modelVersions)
        .set({
          status: "failed",
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(modelVersions.id, row.id),
            eq(modelVersions.status, "pending_upload"),
          ),
        );
    }
  } catch (error) {
    console.error("Failed to clean up stale pending uploads:", error);
  }
}

const prepareUploadsSchema = z.object({
  projectId: z.uuid(),
  filename: z
    .string()
    .trim()
    .min(1, "Filename must contain at least 1 character.")
    .max(255, "Filename cannot exceed 255 characters.")
    .refine(
      (filename) => filename.toLowerCase().endsWith(".glb"),
      "Only .glb files are allowed.",
    ),
  fileSizeBytes: z
    .number()
    .int()
    .min(GLB_HEADER_READ_BYTES, "File is too small to be a valid .glb model.")
    .max(
      MAX_MODEL_FILE_SIZE_BYTES,
      `File size cannot exceed ${MAX_MODEL_FILE_SIZE_BYTES / (1024 * 1024)} MB.`,
    ),
});

export type PrepareModelUploadResult =
  | {
      success: true;
      modelVersionId: string;
      version: number;
      uploadUrl: string;
      contentType: typeof MODEL_CONTENT_TYPE;
    }
  | {
      success: false;
      error: string;
    }; //either success or error

export async function prepareModelUpload(
  input: unknown,
): Promise<PrepareModelUploadResult> {
  const validation = prepareUploadsSchema.safeParse(input);

  if (!validation.success) {
    return {
      success: false,
      error: validation.error.issues[0]?.message || "Invalid input.",
    };
  }

  const membership = await getCurrentWorkspaceMembership();
  if (!membership || membership.role === "viewer") {
    return {
      success: false,
      error: "You do not have permission to upload a model.",
    };
  }

  const project = await getProjectForCurrentWorkspace(
    validation.data.projectId,
  );

  if (!project) {
    return {
      success: false,
      error: "Project not found.",
    };
  }

  const modelVersionId = randomUUID();
  const storageKey =
    `workspaces/${membership.workspaceId}/` +
    `projects/${project.id}/models/${modelVersionId}.glb`;

  let version: number;

  try {
    version = await db.transaction(
      async (transaction) => {
        const [latestVersion] = await transaction
          .select({
            value: max(modelVersions.version),
          })
          .from(modelVersions)
          .where(eq(modelVersions.projectId, project.id));

        const nextVersion = (latestVersion?.value ?? 0) + 1;

        await transaction.insert(modelVersions).values({
          id: modelVersionId,
          projectId: project.id,
          version: nextVersion,
          originalFilename: validation.data.filename,
          storageKey,
          contentType: MODEL_CONTENT_TYPE,
          fileSizeBytes: validation.data.fileSizeBytes,
          uploadedByUserId: membership.userId,
          status: "pending_upload",
        });

        return nextVersion;
      },
      {
        isolationLevel: "serializable",
      },
    );
  } catch (error) {
    console.error("Error creating model version:", error);
    return {
      success: false,
      error: "Failed to create model version.",
    };
  }

  try {
    const uploadUrl = await getSignedUrl(
      storageClient,
      new PutObjectCommand({
        Bucket: storageBucket,
        Key: storageKey,
        ContentType: MODEL_CONTENT_TYPE,
      }),
      {
        expiresIn: 300,
        signableHeaders: new Set(["content-type"]),
      },
    );

    after(async () => {
      await cleanupStalePendingUploadsForProject(project.id);
    });

    return {
      success: true,
      modelVersionId,
      version,
      uploadUrl,
      contentType: MODEL_CONTENT_TYPE,
    };
  } catch (error) {
    await db.delete(modelVersions).where(eq(modelVersions.id, modelVersionId));
    console.error("Error generating signed URL:", error);

    return {
      success: false,
      error: "Failed to generate upload URL.",
    };
  }
}

export type CompleteModelUploadResult =
  { success: true } | { success: false; error: string };

export async function completeModelUpload(
  modelVersionId: string,
): Promise<CompleteModelUploadResult> {
  const validId = z.uuid().safeParse(modelVersionId);

  if (!validId.success) {
    return {
      success: false,
      error: "Invalid model version ID.",
    };
  }

  const membership = await getCurrentWorkspaceMembership();

  if (!membership || membership.role === "viewer") {
    return {
      success: false,
      error: "You do not have permission to complete the upload.",
    };
  }

  const [modelVersion] = await db
    .select({
      id: modelVersions.id,
      projectId: modelVersions.projectId,
      storageKey: modelVersions.storageKey,
      contentType: modelVersions.contentType,
      fileSizeBytes: modelVersions.fileSizeBytes,
      status: modelVersions.status,
    })
    .from(modelVersions)
    .innerJoin(projects, eq(modelVersions.projectId, projects.id))
    .where(
      and(
        eq(modelVersions.id, validId.data),
        eq(projects.workspaceId, membership.workspaceId),
      ),
    )
    .limit(1);

  if (!modelVersion) {
    return {
      success: false,
      error: "Model version not found.",
    };
  }
  if (modelVersion.status === "ready") {
    return {
      success: true,
    };
  }

  if (modelVersion.status !== "pending_upload") {
    return {
      success: false,
      error: "Model version is not in a pending upload state.",
    };
  }

  try {
    const uploadedObject = await storageClient.send(
      new HeadObjectCommand({
        Bucket: storageBucket,
        Key: modelVersion.storageKey,
      }),
    );

    const hasValidSize =
      uploadedObject.ContentLength === modelVersion.fileSizeBytes;

    const hasValidContentType =
      uploadedObject.ContentType === modelVersion.contentType;

    let invalidUploadError: string | null = null;

    if (!hasValidSize || !hasValidContentType) {
      invalidUploadError =
        "Uploaded file does not match the expected size or content type.";
    } else {
      const headerObject = await storageClient.send(
        new GetObjectCommand({
          Bucket: storageBucket,
          Key: modelVersion.storageKey,
          Range: `bytes=0-${GLB_HEADER_READ_BYTES - 1}`,
        }),
      );

      const headerBytes = headerObject.Body
        ? await headerObject.Body.transformToByteArray()
        : new Uint8Array();

      const headerValidation = validateGlbHeader(
        headerBytes,
        modelVersion.fileSizeBytes,
      );

      if (!headerValidation.valid) {
        invalidUploadError = headerValidation.reason;
      }
    }

    if (invalidUploadError) {
      await storageClient.send(
        new DeleteObjectCommand({
          Bucket: storageBucket,
          Key: modelVersion.storageKey,
        }),
      );

      await db
        .update(modelVersions)
        .set({
          status: "failed",
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(modelVersions.id, modelVersion.id),
            eq(modelVersions.status, "pending_upload"),
          ),
        );

      return {
        success: false,
        error: invalidUploadError,
      };
    }

    await db
      .update(modelVersions)
      .set({
        status: "ready",
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(modelVersions.id, modelVersion.id),
          eq(modelVersions.status, "pending_upload"),
        ),
      );

    revalidatePath(`/projects/${modelVersion.projectId}`);

    return {
      success: true,
    };
  } catch (error) {
    console.error("Error completing model upload:", error);

    return {
      success: false,
      error: "Failed to complete model upload.",
    };
  }
}

export type AbortModelUploadResult =
  { success: true } | { success: false; error: string };

export async function abortModelUpload(
  modelVersionId: string,
): Promise<AbortModelUploadResult> {
  const validId = z.uuid().safeParse(modelVersionId);

  if (!validId.success) {
    return {
      success: false,
      error: "Invalid model version ID.",
    };
  }

  const membership = await getCurrentWorkspaceMembership();

  if (!membership || membership.role === "viewer") {
    return {
      success: false,
      error: "You do not have permission to abort this upload.",
    };
  }

  try {
    const [modelVersion] = await db
      .select({
        id: modelVersions.id,
        storageKey: modelVersions.storageKey,
        status: modelVersions.status,
      })
      .from(modelVersions)
      .innerJoin(projects, eq(modelVersions.projectId, projects.id))
      .where(
        and(
          eq(modelVersions.id, validId.data),
          eq(projects.workspaceId, membership.workspaceId),
        ),
      )
      .limit(1);

    if (!modelVersion || modelVersion.status !== "pending_upload") {
      return { success: true };
    }

    try {
      await storageClient.send(
        new DeleteObjectCommand({
          Bucket: storageBucket,
          Key: modelVersion.storageKey,
        }),
      );
    } catch (deleteError) {
      console.error(
        "Failed to delete aborted upload object from storage:",
        deleteError,
      );
    }

    await db
      .update(modelVersions)
      .set({
        status: "failed",
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(modelVersions.id, modelVersion.id),
          eq(modelVersions.status, "pending_upload"),
        ),
      );

    return { success: true };
  } catch (error) {
    console.error("Error aborting model upload:", error);

    return {
      success: false,
      error: "Failed to clean up aborted upload.",
    };
  }
}
