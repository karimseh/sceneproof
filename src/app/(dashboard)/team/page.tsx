import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { InviteMemberForm } from "@/components/workspaces/invite-member-form";
import { getCurrentWorkspaceMembership } from "@/data/workspaces";

export const metadata: Metadata = {
  title: "Team",
};

export default async function TeamPage() {
  const membership = await getCurrentWorkspaceMembership();

  if (!membership) {
    redirect("/onboarding");
  }

  const canInvite = membership.role === "owner" || membership.role === "admin";

  return (
    <div className="mx-auto w-full min-w-0 max-w-2xl">
      <header>
        <p className="text-sm text-zinc-400">{membership.workspace.name}</p>

        <h1 className="mt-2 text-3xl font-semibold">Team</h1>

        <p className="mt-3 text-sm text-zinc-400">
          Manage access to your workspace.
        </p>
      </header>

      <section className="mt-8 rounded-2xl border border-white/10 bg-zinc-900 p-5 sm:p-6">
        <h2 className="text-lg font-medium">Invite a teammate</h2>

        {canInvite ? (
          <div className="mt-5">
            <InviteMemberForm
              key={membership.workspaceId}
              workspaceId={membership.workspaceId}
            />
          </div>
        ) : (
          <p className="mt-3 text-sm text-zinc-400">
            Only workspace owners and admins can invite people.
          </p>
        )}
      </section>
    </div>
  );
}
