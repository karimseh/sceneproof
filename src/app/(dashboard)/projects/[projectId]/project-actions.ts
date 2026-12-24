"use server";

import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";

import { getCurrentWorkspaceMembership } from "@/data/workspaces";
import { db } from "@/db";
import { modelVersions, projects } from "@/db/schema";
import { storageBucket, storageClient } from "@/lib/storage";

export type ProjectStatus = "draft" | "in_review" | "approved" | "rejected";

const updateProjectStatusSchema = z.object({
  projectId: z.uuid(),
  status: z.enum(["draft", "in_review", "approved", "rejected"]),
});

const updateProjectSchema = z.object({
  projectId: z.uuid(),
  name: z
    .string()
    .trim()
    .min(2, "Project name must contain at least 2 characters.")
    .max(100, "Project name cannot exceed 100 characters."),
  description: z
    .string()
    .trim()
    .max(500, "Project description cannot exceed 500 characters.")
    .transform((value) => value || null),
});

export type UpdateProjectStatusResult =
  { success: true } | { success: false; error: string };

export async function updateProjectStatus(
  input: unknown,
): Promise<UpdateProjectStatusResult> {
  const validation = updateProjectStatusSchema.safeParse(input);

  if (!validation.success) {
    return { success: false, error: "Invalid project status." };
  }

  const membership = await getCurrentWorkspaceMembership();

  if (!membership) {
    return { success: false, error: "Workspace membership not found." };
  }

  const { projectId, status } = validation.data;
  const isViewer = membership.role === "viewer";

  if (isViewer && status !== "approved" && status !== "rejected") {
    return {
      success: false,
      error:
        "Viewers can only approve or request changes on projects in review.",
    };
  }

  try {
    const [updated] = await db
      .update(projects)
      .set({
        status,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(projects.id, projectId),
          eq(projects.workspaceId, membership.workspaceId),
          isViewer ? eq(projects.status, "in_review") : undefined,
        ),
      )
      .returning({ id: projects.id });

    if (!updated) {
      return {
        success: false,
        error: isViewer
          ? "This project is not currently open for review."
          : "Project not found.",
      };
    }

    revalidatePath(`/projects/${projectId}`);
    revalidatePath("/dashboard");

    return { success: true };
  } catch (error) {
    console.error("Failed to update project status:", error);
    return {
      success: false,
      error: "Could not update project status. Please try again.",
    };
  }
}

export type UpdateProjectState = {
  errors?: {
    name?: string[];
    description?: string[];
  };
  message?: string;
  updatedAt?: number;
};

export async function updateProject(
  _previousState: UpdateProjectState,
  formData: FormData,
): Promise<UpdateProjectState> {
  const membership = await getCurrentWorkspaceMembership();

  if (!membership || membership.role === "viewer") {
    return {
      message: "You do not have permission to edit this project.",
    };
  }

  const result = updateProjectSchema.safeParse({
    projectId: formData.get("projectId"),
    name: formData.get("name"),
    description: formData.get("description"),
  });

  if (!result.success) {
    const fieldErrors = result.error.flatten().fieldErrors;
    return {
      errors: {
        name: fieldErrors.name,
        description: fieldErrors.description,
      },
    };
  }

  try {
    const [updated] = await db
      .update(projects)
      .set({
        name: result.data.name,
        description: result.data.description,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(projects.id, result.data.projectId),
          eq(projects.workspaceId, membership.workspaceId),
        ),
      )
      .returning({ id: projects.id });

    if (!updated) {
      return { message: "Project not found." };
    }

    revalidatePath(`/projects/${result.data.projectId}`);
    revalidatePath("/dashboard");

    return { updatedAt: Date.now() };
  } catch (error) {
    console.error("Failed to update project:", error);
    return {
      message: "Could not update the project. Please try again.",
    };
  }
}

export type DeleteProjectResult =
  { success: true } | { success: false; error: string };

export async function deleteProject(
  projectId: string,
): Promise<DeleteProjectResult> {
  const validId = z.uuid().safeParse(projectId);

  if (!validId.success) {
    return { success: false, error: "Invalid project ID." };
  }

  const membership = await getCurrentWorkspaceMembership();

  if (
    !membership ||
    (membership.role !== "owner" && membership.role !== "admin")
  ) {
    return {
      success: false,
      error: "Only workspace owners and admins can delete projects.",
    };
  }

  try {
    const [project] = await db
      .select({ id: projects.id })
      .from(projects)
      .where(
        and(
          eq(projects.id, validId.data),
          eq(projects.workspaceId, membership.workspaceId),
        ),
      )
      .limit(1);

    if (!project) {
      return { success: false, error: "Project not found." };
    }

    const storageKeys = await db
      .select({ storageKey: modelVersions.storageKey })
      .from(modelVersions)
      .where(eq(modelVersions.projectId, project.id));

    await db
      .delete(projects)
      .where(
        and(
          eq(projects.id, project.id),
          eq(projects.workspaceId, membership.workspaceId),
        ),
      );

    if (storageKeys.length > 0) {
      after(async () => {
        await Promise.allSettled(
          storageKeys.map(({ storageKey }) =>
            storageClient.send(
              new DeleteObjectCommand({
                Bucket: storageBucket,
                Key: storageKey,
              }),
            ),
          ),
        );
      });
    }
  } catch (error) {
    console.error("Failed to delete project:", error);
    return {
      success: false,
      error: "Could not delete the project. Please try again.",
    };
  }

  revalidatePath("/dashboard");
  redirect("/dashboard", RedirectType.replace);
}
