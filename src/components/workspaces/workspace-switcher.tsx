"use client";

import { switchWorkspace } from "@/app/(dashboard)/workspace-actions";
import { useActionState } from "react";

type WorkspaceSwitcherProps = {
  activeWorkspaceId: string;
  workspaces: {
    id: string;
    name: string;
  }[];
};

export function WorkspaceSwitcher({
  activeWorkspaceId,
  workspaces,
}: WorkspaceSwitcherProps) {
  const [state, formAction, isPending] = useActionState(switchWorkspace, {
    error: null,
  });

  const isDisabled = isPending || workspaces.length < 2;

  return (
    <form action={formAction} className="mt-6 space-y-3">
      <label
        htmlFor="workspace-id"
        className="block text-xs font-medium uppercase tracking-wide text-zinc-400"
      >
        Workspace
      </label>

      <select
        id="workspace-id"
        name="workspaceId"
        defaultValue={activeWorkspaceId}
        disabled={isDisabled}
        className="block w-full min-w-0 rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-sm text-white focus-visible:outline-2 focus-visible:outline-violet-400 disabled:opacity-60"
      >
        {workspaces.map((workspace) => (
          <option key={workspace.id} value={workspace.id}>
            {workspace.name}
          </option>
        ))}
      </select>

      <button
        type="submit"
        disabled={isDisabled}
        className="min-h-11 w-full rounded-lg border border-white/10 px-3 py-2 text-sm text-zinc-300 hover:bg-white/5 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isPending ? "Switching..." : "Switch workspace"}
      </button>

      {state.error && (
        <p role="alert" className="text-xs text-red-400">
          {state.error}
        </p>
      )}
    </form>
  );
}
