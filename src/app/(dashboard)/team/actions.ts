"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { workspaceMembers } from "@/db/schema";
import { requireSession } from "@/lib/auth-session";

const updateMemberRoleSchema = z.object({
  workspaceId: z.uuid(),
  targetUserId: z.string().min(1),
  role: z.enum(["owner", "admin", "member", "viewer"]),
});

const removeMemberSchema = z.object({
  workspaceId: z.uuid(),
  targetUserId: z.string().min(1),
});

export type TeamActionResult =
  { success: true } | { success: false; error: string };

export async function updateWorkspaceMemberRole(
  input: unknown,
): Promise<TeamActionResult> {
  const session = await requireSession();
  const validation = updateMemberRoleSchema.safeParse(input);

  if (!validation.success) {
    return { success: false, error: "Invalid member role update." };
  }

  const { workspaceId, targetUserId, role: nextRole } = validation.data;

  if (targetUserId === session.user.id) {
    return {
      success: false,
      error: "You cannot change your own workspace role.",
    };
  }

  try {
    const result = await db.transaction(
      async (tx): Promise<TeamActionResult> => {
        const [actor] = await tx
          .select({ role: workspaceMembers.role })
          .from(workspaceMembers)
          .where(
            and(
              eq(workspaceMembers.workspaceId, workspaceId),
              eq(workspaceMembers.userId, session.user.id),
            ),
          )
          .limit(1);

        if (!actor || (actor.role !== "owner" && actor.role !== "admin")) {
          return {
            success: false,
            error: "Only workspace owners and admins can change roles.",
          };
        }

        const [target] = await tx
          .select({ role: workspaceMembers.role })
          .from(workspaceMembers)
          .where(
            and(
              eq(workspaceMembers.workspaceId, workspaceId),
              eq(workspaceMembers.userId, targetUserId),
            ),
          )
          .for("update");

        if (!target) {
          return { success: false, error: "Member not found." };
        }

        if (target.role === nextRole) {
          return { success: true };
        }

        if (
          actor.role === "admin" &&
          (target.role === "owner" ||
            target.role === "admin" ||
            nextRole === "owner" ||
            nextRole === "admin")
        ) {
          return {
            success: false,
            error: "Only workspace owners can manage owner or admin roles.",
          };
        }

        if (target.role === "owner" && nextRole !== "owner") {
          const owners = await tx
            .select({ userId: workspaceMembers.userId })
            .from(workspaceMembers)
            .where(
              and(
                eq(workspaceMembers.workspaceId, workspaceId),
                eq(workspaceMembers.role, "owner"),
              ),
            )
            .for("update");

          if (owners.length <= 1) {
            return {
              success: false,
              error: "A workspace must have at least one owner.",
            };
          }
        }

        await tx
          .update(workspaceMembers)
          .set({ role: nextRole })
          .where(
            and(
              eq(workspaceMembers.workspaceId, workspaceId),
              eq(workspaceMembers.userId, targetUserId),
            ),
          );

        return { success: true };
      },
    );

    if (result.success) {
      revalidatePath("/team");
      revalidatePath("/dashboard");
    }

    return result;
  } catch (error) {
    console.error("Failed to update workspace member role:", error);
    return {
      success: false,
      error: "Could not update member role. Please try again.",
    };
  }
}

export async function removeWorkspaceMember(
  input: unknown,
): Promise<TeamActionResult> {
  const session = await requireSession();
  const validation = removeMemberSchema.safeParse(input);

  if (!validation.success) {
    return { success: false, error: "Invalid member selection." };
  }

  const { workspaceId, targetUserId } = validation.data;

  if (targetUserId === session.user.id) {
    return {
      success: false,
      error: "You cannot remove yourself from the workspace here.",
    };
  }

  try {
    const result = await db.transaction(
      async (tx): Promise<TeamActionResult> => {
        const [actor] = await tx
          .select({ role: workspaceMembers.role })
          .from(workspaceMembers)
          .where(
            and(
              eq(workspaceMembers.workspaceId, workspaceId),
              eq(workspaceMembers.userId, session.user.id),
            ),
          )
          .limit(1);

        if (!actor || (actor.role !== "owner" && actor.role !== "admin")) {
          return {
            success: false,
            error: "Only workspace owners and admins can remove members.",
          };
        }

        const [target] = await tx
          .select({ role: workspaceMembers.role })
          .from(workspaceMembers)
          .where(
            and(
              eq(workspaceMembers.workspaceId, workspaceId),
              eq(workspaceMembers.userId, targetUserId),
            ),
          )
          .for("update");

        if (!target) {
          return { success: false, error: "Member not found." };
        }

        if (
          actor.role === "admin" &&
          (target.role === "owner" || target.role === "admin")
        ) {
          return {
            success: false,
            error: "Only workspace owners can remove owners or admins.",
          };
        }

        if (target.role === "owner") {
          const owners = await tx
            .select({ userId: workspaceMembers.userId })
            .from(workspaceMembers)
            .where(
              and(
                eq(workspaceMembers.workspaceId, workspaceId),
                eq(workspaceMembers.role, "owner"),
              ),
            )
            .for("update");

          if (owners.length <= 1) {
            return {
              success: false,
              error: "Cannot remove the last owner of a workspace.",
            };
          }
        }

        await tx
          .delete(workspaceMembers)
          .where(
            and(
              eq(workspaceMembers.workspaceId, workspaceId),
              eq(workspaceMembers.userId, targetUserId),
            ),
          );

        return { success: true };
      },
    );

    if (result.success) {
      revalidatePath("/team");
    }

    return result;
  } catch (error) {
    console.error("Failed to remove workspace member:", error);
    return {
      success: false,
      error: "Could not remove member. Please try again.",
    };
  }
}
