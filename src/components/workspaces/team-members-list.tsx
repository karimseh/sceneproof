"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  removeWorkspaceMember,
  updateWorkspaceMemberRole,
} from "@/app/(dashboard)/team/actions";
import type { WorkspaceMemberRecord, WorkspaceRole } from "@/data/workspaces";

type TeamMembersListProps = {
  workspaceId: string;
  currentUserId: string;
  currentUserRole: WorkspaceRole;
  members: WorkspaceMemberRecord[];
};

const OWNER_ASSIGNABLE_ROLES: WorkspaceRole[] = [
  "owner",
  "admin",
  "member",
  "viewer",
];
const ADMIN_ASSIGNABLE_ROLES: WorkspaceRole[] = ["member", "viewer"];

export function TeamMembersList({
  workspaceId,
  currentUserId,
  currentUserRole,
  members,
}: TeamMembersListProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function canManageMember(member: WorkspaceMemberRecord) {
    if (member.userId === currentUserId) {
      return false;
    }

    if (currentUserRole === "owner") {
      return true;
    }

    if (currentUserRole === "admin") {
      return member.role === "member" || member.role === "viewer";
    }

    return false;
  }

  function handleRoleChange(targetUserId: string, role: WorkspaceRole) {
    setErrorMessage(null);
    setBusyUserId(targetUserId);

    startTransition(async () => {
      try {
        const result = await updateWorkspaceMemberRole({
          workspaceId,
          targetUserId,
          role,
        });

        if (!result.success) {
          setErrorMessage(result.error);
          return;
        }

        router.refresh();
      } catch {
        setErrorMessage("Could not update member role.");
      } finally {
        setBusyUserId(null);
      }
    });
  }

  function handleRemove(member: WorkspaceMemberRecord) {
    setErrorMessage(null);
    setBusyUserId(member.userId);

    startTransition(async () => {
      try {
        const result = await removeWorkspaceMember({
          workspaceId,
          targetUserId: member.userId,
        });

        if (!result.success) {
          setErrorMessage(result.error);
          return;
        }

        router.refresh();
      } catch {
        setErrorMessage("Could not remove member.");
      } finally {
        setBusyUserId(null);
      }
    });
  }

  const assignableRoles =
    currentUserRole === "owner"
      ? OWNER_ASSIGNABLE_ROLES
      : ADMIN_ASSIGNABLE_ROLES;

  return (
    <div className="space-y-4">
      {errorMessage && (
        <p role="alert" className="text-sm text-red-400">
          {errorMessage}
        </p>
      )}

      <ul className="divide-y divide-white/10">
        {members.map((member) => {
          const isCurrentUser = member.userId === currentUserId;
          const isManageable = canManageMember(member);
          const isMemberBusy = isPending && busyUserId === member.userId;

          return (
            <li
              key={member.userId}
              className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium">{member.name}</p>

                  {isCurrentUser && (
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs text-zinc-300">
                      You
                    </span>
                  )}
                </div>

                <p className="truncate text-xs text-zinc-400">{member.email}</p>
              </div>

              <div className="flex items-center gap-3">
                {isManageable ? (
                  <>
                    <label
                      className="sr-only"
                      htmlFor={`role-${member.userId}`}
                    >
                      Role for {member.name}
                    </label>

                    <select
                      id={`role-${member.userId}`}
                      value={member.role}
                      disabled={isPending}
                      onChange={(event) =>
                        handleRoleChange(
                          member.userId,
                          event.currentTarget.value as WorkspaceRole,
                        )
                      }
                      className="rounded-lg border border-white/10 bg-zinc-950 px-3 py-1.5 text-xs capitalize text-white outline-none focus:border-violet-400 disabled:opacity-60"
                    >
                      {assignableRoles.map((roleOption) => (
                        <option key={roleOption} value={roleOption}>
                          {roleOption}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleRemove(member)}
                      className="rounded-lg border border-red-500/20 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isMemberBusy ? "Saving..." : "Remove"}
                    </button>
                  </>
                ) : (
                  <span className="rounded-full bg-violet-500/15 px-2.5 py-1 text-xs capitalize text-violet-300">
                    {member.role}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
