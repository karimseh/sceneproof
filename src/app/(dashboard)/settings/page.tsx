import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { WorkspaceSettingsForms } from "@/components/workspaces/workspace-settings-forms";
import { getCurrentWorkspaceMembership } from "@/data/workspaces";

export const metadata: Metadata = {
  title: "Settings",
};

export default async function SettingsPage() {
  const membership = await getCurrentWorkspaceMembership();

  if (!membership) {
    redirect("/onboarding");
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-2xl space-y-8">
      <header>
        <p className="text-sm text-zinc-400">{membership.workspace.name}</p>

        <h1 className="mt-2 text-3xl font-semibold">Workspace settings</h1>

        <p className="mt-3 text-sm text-zinc-400">
          Update your workspace details or manage permanent workspace actions.
        </p>
      </header>

      <WorkspaceSettingsForms
        key={membership.workspaceId}
        workspaceId={membership.workspaceId}
        workspaceName={membership.workspace.name}
        isOwner={membership.role === "owner"}
      />
    </div>
  );
}
