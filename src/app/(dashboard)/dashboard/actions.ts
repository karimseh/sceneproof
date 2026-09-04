"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { db } from "@/db";
import { projects } from "@/db/schema";
import { getCurrentWorkspaceMembership } from "@/data/workspaces";

const createProjectSchema = z.object({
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

export type CreateProjectState = {
  errors?: {
    name?: string[];
    description?: string[];
  };
  message?: string;
  createdProjectId?: string;
};

export async function createProject(
  _previousState: CreateProjectState,
  formData: FormData,
): Promise<CreateProjectState> {
  const membership = await getCurrentWorkspaceMembership();

  if (!membership) {
    redirect("/onboarding");
  }

  if (membership.role === "viewer") {
    return {
      message: "You do not have permission to create a project.",
    };
  }

  const result = createProjectSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description"),
  });

  if (!result.success) {
    return {
      errors: result.error.flatten().fieldErrors,
    };
  }

  try {
    const [project] = await db
      .insert(projects)
      .values({
        workspaceId: membership.workspaceId,
        name: result.data.name,
        description: result.data.description,
      })
      .returning({
        id: projects.id,
      });

    if (!project) {
      throw new Error("Failed to create project.");
    }

    revalidatePath("/dashboard");

    return {
      createdProjectId: project.id,
    };
  } catch (error) {
    console.error("Error creating project:", error);
    return {
      message: "An unexpected error occurred while creating the project.",
    };
  }
}
