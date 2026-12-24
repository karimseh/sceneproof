import "server-only";
import z from "zod";
import { getCurrentWorkspaceMembership } from "./workspaces";
import { db } from "@/db";
import { modelVersions, projects } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { storageBucket, storageClient } from "@/lib/storage";
import { GetObjectCommand } from "@aws-sdk/client-s3";

const DOWNLOAD_URL_LIFETIME_SECONDS = 15 * 60; // 15 minutes

export async function getReadyModelForCurrentWorkspace(
  projectId: string,
  modelVersionId?: string,
) {
  const validation = z
    .object({
      projectId: z.uuid(),
      modelVersionId: z.uuid().optional(),
    })
    .safeParse({ projectId, modelVersionId });

  if (!validation.success) {
    return null;
  }

  const membership = await getCurrentWorkspaceMembership();

  if (!membership) {
    return null;
  }

  const [modelVersion] = await db
    .select({
      id: modelVersions.id,
      version: modelVersions.version,
      originalFilename: modelVersions.originalFilename,
      fileSizeBytes: modelVersions.fileSizeBytes,
      storageKey: modelVersions.storageKey,
    })
    .from(modelVersions)
    .innerJoin(projects, eq(modelVersions.projectId, projects.id))
    .where(
      and(
        eq(modelVersions.projectId, validation.data.projectId),
        eq(projects.workspaceId, membership.workspaceId),
        eq(modelVersions.status, "ready"),
        validation.data.modelVersionId !== undefined
          ? eq(modelVersions.id, validation.data.modelVersionId)
          : undefined,
      ),
    )
    .orderBy(desc(modelVersions.version))
    .limit(1);

  if (!modelVersion) {
    return null;
  }

  const downloadUrl = await getSignedUrl(
    storageClient,
    new GetObjectCommand({
      Bucket: storageBucket,
      Key: modelVersion.storageKey,
    }),
    { expiresIn: DOWNLOAD_URL_LIFETIME_SECONDS },
  );

  return {
    id: modelVersion.id,
    version: modelVersion.version,
    originalFilename: modelVersion.originalFilename,
    fileSizeBytes: modelVersion.fileSizeBytes,
    downloadUrl,
  };
}

export async function getReadyModelVersionsForCurrentWorkspace(
  projectId: string,
) {
  const validProjectId = z.uuid().safeParse(projectId);
  if (!validProjectId.success) {
    return [];
  }
  const membership = await getCurrentWorkspaceMembership();

  if (!membership) {
    return [];
  }

  const versions = await db
    .select({
      id: modelVersions.id,
      version: modelVersions.version,
      originalFilename: modelVersions.originalFilename,
      fileSizeBytes: modelVersions.fileSizeBytes,
      createdAt: modelVersions.createdAt,
    })
    .from(modelVersions)
    .innerJoin(projects, eq(modelVersions.projectId, projects.id))
    .where(
      and(
        eq(modelVersions.projectId, validProjectId.data),
        eq(projects.workspaceId, membership.workspaceId),
        eq(modelVersions.status, "ready"),
      ),
    )
    .orderBy(desc(modelVersions.version));

  return versions.map((version) => ({
    ...version,
    createdAt: version.createdAt.toISOString(),
  }));
}

export async function getLatestReadyModelForCurrentWorkspace(
  projectId: string,
) {
  return getReadyModelForCurrentWorkspace(projectId);
}

export async function getReadyModelDownloadUrlForCurrentWorkspace(
  modelVersionId: string,
): Promise<string | null> {
  const validId = z.uuid().safeParse(modelVersionId);

  if (!validId.success) {
    return null;
  }

  const membership = await getCurrentWorkspaceMembership();

  if (!membership) {
    return null;
  }

  const [modelVersion] = await db
    .select({
      storageKey: modelVersions.storageKey,
    })
    .from(modelVersions)
    .innerJoin(projects, eq(modelVersions.projectId, projects.id))
    .where(
      and(
        eq(modelVersions.id, validId.data),
        eq(projects.workspaceId, membership.workspaceId),
        eq(modelVersions.status, "ready"),
      ),
    )
    .limit(1);

  if (!modelVersion) {
    return null;
  }

  return getSignedUrl(
    storageClient,
    new GetObjectCommand({
      Bucket: storageBucket,
      Key: modelVersion.storageKey,
    }),
    { expiresIn: DOWNLOAD_URL_LIFETIME_SECONDS },
  );
}
