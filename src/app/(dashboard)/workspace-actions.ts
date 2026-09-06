"use server";

import { ACTIVE_WORKSPACE_COOKIE } from "@/data/workspaces";
import { db } from "@/db";
import { workspaceMembers } from "@/db/schema";
import { requireSession } from "@/lib/auth-session";
import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect, RedirectType } from "next/navigation";
import z from "zod";

export type SwitchWorkspaceState = {
  error: string | null;
};

export async function switchWorkspace(
  _previousState: SwitchWorkspaceState,
  formdData: FormData,
): Promise<SwitchWorkspaceState> {
  const session = await requireSession();
  const validation = z.uuid().safeParse(formdData.get("workspaceId"));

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
