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

export async function getLatestReadyModelForCurrentWorkspace(
  projectId: string,
) {
  const validProjectId = z.uuid().safeParse(projectId);

  if (!validProjectId.success) {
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
        eq(modelVersions.projectId, validProjectId.data),
        eq(projects.workspaceId, membership.workspaceId),
        eq(modelVersions.status, "ready"),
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
