import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { InviteMemberForm } from "@/components/workspaces/invite-member-form";
import { PendingInvitationsList } from "@/components/workspaces/pending-invitations-list";
import { TeamMembersList } from "@/components/workspaces/team-members-list";
import {
  getCurrentWorkspaceMembers,
  getCurrentWorkspaceMembership,
  getCurrentWorkspacePendingInvitations,
} from "@/data/workspaces";

export const metadata: Metadata = {
  title: "Team",
};

export default async function TeamPage() {
  const [membership, members, pendingInvitations] = await Promise.all([
    getCurrentWorkspaceMembership(),
    getCurrentWorkspaceMembers(),
    getCurrentWorkspacePendingInvitations(),
  ]);

  if (!membership) {
    redirect("/onboarding");
  }

  const canManageTeam =
    membership.role === "owner" || membership.role === "admin";

  return (
    <div className="mx-auto w-full min-w-0 max-w-3xl space-y-8">
      <header>
        <p className="text-sm text-zinc-400">{membership.workspace.name}</p>

        <h1 className="mt-2 text-3xl font-semibold">Team</h1>

        <p className="mt-3 text-sm text-zinc-400">
          Manage members, roles, and pending invitations for your workspace.
        </p>
      </header>

      <section className="rounded-2xl border border-white/10 bg-zinc-900 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-medium">Members</h2>

          <span className="text-xs text-zinc-400">
            {members.length} {members.length === 1 ? "member" : "members"}
          </span>
        </div>

        <div className="mt-5">
          <TeamMembersList
            key={membership.workspaceId}
            workspaceId={membership.workspaceId}
            currentUserId={membership.userId}
            currentUserRole={membership.role}
            members={members}
          />
        </div>
      </section>

      {canManageTeam && (
        <section className="rounded-2xl border border-white/10 bg-zinc-900 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-medium">Pending invitations</h2>

            <span className="text-xs text-zinc-400">
              {pendingInvitations.length} pending
            </span>
          </div>

          <div className="mt-5">
            <PendingInvitationsList
              key={membership.workspaceId}
              workspaceId={membership.workspaceId}
              invitations={pendingInvitations}
            />
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-white/10 bg-zinc-900 p-5 sm:p-6">
        <h2 className="text-lg font-medium">Invite a teammate</h2>

        {canManageTeam ? (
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
