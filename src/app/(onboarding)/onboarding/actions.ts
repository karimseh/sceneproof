"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { db } from "@/db";
import { workspaceMembers, workspaces } from "@/db/schema";
import { getCurrentWorkspaceMembership } from "@/data/workspaces";
import { requireSession } from "@/lib/auth-session";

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

function createSlug(name: string) {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

  return `${base || "workspace"}-${randomUUID().slice(0, 8)}`;
}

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
          slug: createSlug(result.data.name),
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
