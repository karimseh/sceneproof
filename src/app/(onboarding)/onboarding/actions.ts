"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { db } from "@/db";
import { workspaceMembers, workspaces } from "@/db/schema";
import { getCurrentWorkspaceMembership } from "@/data/workspaces";
import { requireSession } from "@/lib/auth-session";
import { createWorkspaceSlug } from "@/lib/workspace-slug";

const createWorkspaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Workspace name must contain at least 2 characters.")
    .max(80, "Workspace name cannot exceed 80 characters."),
});

export type CreateWorkspaceState = {
  errors?: {
    name?: string[];
  };
  message?: string;
};

export async function createWorkspace(
  _previousState: CreateWorkspaceState,
  formData: FormData,
): Promise<CreateWorkspaceState> {
  const session = await requireSession();

  const result = createWorkspaceSchema.safeParse({
    name: formData.get("name"),
  });

  if (!result.success) {
    return {
      errors: result.error.flatten().fieldErrors,
    };
  }
  const existingMembership = await getCurrentWorkspaceMembership();

  if (existingMembership) {
    redirect("/dashboard");
  }
  try {
    await db.transaction(async (transaction) => {
      const [workspace] = await transaction
        .insert(workspaces)
        .values({
          name: result.data.name,
          slug: createWorkspaceSlug(result.data.name),
        })
        .returning({
          id: workspaces.id,
        });

      if (!workspace) {
        throw new Error("Workspace insert returned no record");
      }

      await transaction.insert(workspaceMembers).values({
        workspaceId: workspace.id,
        userId: session.user.id,
        role: "owner",
      });
    });
  } catch (error) {
    console.error("Failed to create workspace", error);

    return {
      message: "We couldn't create your workspace. Please try again.",
    };
  }

  revalidatePath("/dashboard");
  redirect("/dashboard");
}
