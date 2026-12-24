"use server";

import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect, RedirectType } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";

import { ACTIVE_WORKSPACE_COOKIE } from "@/data/workspaces";
import { db } from "@/db";
import {
  modelVersions,
  projects,
  workspaceMembers,
  workspaces,
} from "@/db/schema";
import { requireSession } from "@/lib/auth-session";
import { storageBucket, storageClient } from "@/lib/storage";
import { createWorkspaceSlug } from "@/lib/workspace-slug";

const workspaceNameSchema = z
  .string()
  .trim()
  .min(2, "Workspace name must contain at least 2 characters.")
  .max(80, "Workspace name cannot exceed 80 characters.");

export type SwitchWorkspaceState = {
  error: string | null;
};

export async function switchWorkspace(
  _previousState: SwitchWorkspaceState,
  formData: FormData,
): Promise<SwitchWorkspaceState> {
  const session = await requireSession();
  const validation = z.uuid().safeParse(formData.get("workspaceId"));

  if (!validation.success) {
    return { error: "Please select a valid workspace." };
  }

  try {
    const membership = await db.query.workspaceMembers.findFirst({
      columns: {
        workspaceId: true,
      },
      where: and(
        eq(workspaceMembers.userId, session.user.id),
        eq(workspaceMembers.workspaceId, validation.data),
      ),
    });

    if (!membership) {
      return { error: "You are not a member of this workspace." };
    }

    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_WORKSPACE_COOKIE, membership.workspaceId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  } catch (error) {
    console.error("Error switching workspace:", error);
    return { error: "An unexpected error occurred. Please try again." };
  }

  redirect("/dashboard", RedirectType.replace);
}

export type CreateAdditionalWorkspaceState = {
  error: string | null;
};

export async function createAdditionalWorkspace(
  _previousState: CreateAdditionalWorkspaceState,
  formData: FormData,
): Promise<CreateAdditionalWorkspaceState> {
  const session = await requireSession();
  const validation = workspaceNameSchema.safeParse(formData.get("name"));

  if (!validation.success) {
    return {
      error:
        validation.error.issues[0]?.message ??
        "Please provide a valid workspace name.",
    };
  }

  let newWorkspaceId: string;

  try {
    newWorkspaceId = await db.transaction(async (tx) => {
      const [workspace] = await tx
        .insert(workspaces)
        .values({
          name: validation.data,
          slug: createWorkspaceSlug(validation.data),
        })
        .returning({ id: workspaces.id });

      if (!workspace) {
        throw new Error("Workspace insert returned no record");
      }

      await tx.insert(workspaceMembers).values({
        workspaceId: workspace.id,
        userId: session.user.id,
        role: "owner",
      });

      return workspace.id;
    });

    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_WORKSPACE_COOKIE, newWorkspaceId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  } catch (error) {
    console.error("Failed to create additional workspace:", error);
    return {
      error: "We couldn't create the workspace. Please try again.",
    };
  }

  revalidatePath("/dashboard");
  redirect("/dashboard", RedirectType.replace);
}

export type RenameWorkspaceState = {
  error: string | null;
  success?: boolean;
};

export async function renameWorkspace(
  _previousState: RenameWorkspaceState,
  formData: FormData,
): Promise<RenameWorkspaceState> {
  const session = await requireSession();
  const validation = z
    .object({
      workspaceId: z.uuid(),
      name: workspaceNameSchema,
    })
    .safeParse({
      workspaceId: formData.get("workspaceId"),
      name: formData.get("name"),
    });

  if (!validation.success) {
    return {
      error:
        validation.error.issues[0]?.message ??
        "Please provide a valid workspace name.",
    };
  }

  const { workspaceId, name } = validation.data;

  try {
    const membership = await db.query.workspaceMembers.findFirst({
      where: and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.userId, session.user.id),
      ),
    });

    if (!membership || membership.role !== "owner") {
      return {
        error: "Only workspace owners can rename a workspace.",
      };
    }

    await db
      .update(workspaces)
      .set({
        name,
        updatedAt: new Date(),
      })
      .where(eq(workspaces.id, workspaceId));

    revalidatePath("/dashboard");
    revalidatePath("/team");
    revalidatePath("/settings");

    return { error: null, success: true };
  } catch (error) {
    console.error("Failed to rename workspace:", error);
    return {
      error: "Could not rename the workspace. Please try again.",
    };
  }
}

export type DeleteWorkspaceState = {
  error: string | null;
};

export async function deleteWorkspace(
  _previousState: DeleteWorkspaceState,
  formData: FormData,
): Promise<DeleteWorkspaceState> {
  const session = await requireSession();
  const validation = z
    .object({
      workspaceId: z.uuid(),
      confirmationName: z.string().trim().min(1),
    })
    .safeParse({
      workspaceId: formData.get("workspaceId"),
      confirmationName: formData.get("confirmationName"),
    });

  if (!validation.success) {
    return {
      error: "Type the exact workspace name to confirm deletion.",
    };
  }

  const { workspaceId, confirmationName } = validation.data;

  try {
    const membership = await db.query.workspaceMembers.findFirst({
      where: and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.userId, session.user.id),
      ),
      with: {
        workspace: {
          columns: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!membership || membership.role !== "owner") {
      return {
        error: "Only workspace owners can delete a workspace.",
      };
    }

    if (confirmationName !== membership.workspace.name) {
      return {
        error: "Workspace name confirmation did not match.",
      };
    }

    const storageKeys = await db
      .select({ storageKey: modelVersions.storageKey })
      .from(modelVersions)
      .innerJoin(projects, eq(modelVersions.projectId, projects.id))
      .where(eq(projects.workspaceId, workspaceId));

    await db.delete(workspaces).where(eq(workspaces.id, workspaceId));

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

    const cookieStore = await cookies();
    cookieStore.delete(ACTIVE_WORKSPACE_COOKIE);
  } catch (error) {
    console.error("Failed to delete workspace:", error);
    return {
      error: "Could not delete the workspace. Please try again.",
    };
  }

  revalidatePath("/dashboard");
  redirect("/dashboard", RedirectType.replace);
}
