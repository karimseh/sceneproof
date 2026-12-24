"use client";

import { useActionState } from "react";

import {
  deleteWorkspace,
  renameWorkspace,
  type DeleteWorkspaceState,
  type RenameWorkspaceState,
} from "@/app/(dashboard)/workspace-actions";

const initialRenameState: RenameWorkspaceState = {
  error: null,
};

const initialDeleteState: DeleteWorkspaceState = {
  error: null,
};

type WorkspaceSettingsFormsProps = {
  workspaceId: string;
  workspaceName: string;
  isOwner: boolean;
};

export function WorkspaceSettingsForms({
  workspaceId,
  workspaceName,
  isOwner,
}: WorkspaceSettingsFormsProps) {
  const [renameState, renameAction, isRenaming] = useActionState(
    renameWorkspace,
    initialRenameState,
  );
  const [deleteState, deleteAction, isDeleting] = useActionState(
    deleteWorkspace,
    initialDeleteState,
  );

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-white/10 bg-zinc-900 p-5 sm:p-6">
        <h2 className="text-lg font-medium">General</h2>

        <form action={renameAction} className="mt-5 space-y-4">
          <input type="hidden" name="workspaceId" value={workspaceId} />

          <div>
            <label
              htmlFor="settings-workspace-name"
              className="text-sm font-medium"
            >
              Workspace name
            </label>

            <input
              id="settings-workspace-name"
              name="name"
              type="text"
              defaultValue={workspaceName}
              required
              minLength={2}
              maxLength={80}
              disabled={!isOwner || isRenaming}
              className="mt-2 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 outline-none focus:border-violet-400 disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>

          {!isOwner && (
            <p className="text-xs text-zinc-400">
              Only workspace owners can rename this workspace.
            </p>
          )}

          {renameState.error && (
            <p role="alert" className="text-sm text-red-400">
              {renameState.error}
            </p>
          )}

          {renameState.success && !isRenaming && (
            <p role="status" className="text-sm text-emerald-400">
              Workspace name updated.
            </p>
          )}

          {isOwner && (
            <button
              type="submit"
              disabled={isRenaming}
              className="rounded-lg bg-violet-500 px-4 py-2 text-sm font-medium hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isRenaming ? "Saving..." : "Save changes"}
            </button>
          )}
        </form>
      </section>

      {isOwner && (
        <section className="rounded-2xl border border-red-500/20 bg-red-500/5 p-5 sm:p-6">
          <h2 className="text-lg font-medium text-red-300">Danger zone</h2>

          <p className="mt-2 text-sm text-zinc-400">
            Deleting <strong>{workspaceName}</strong> permanently removes all
            projects, 3D model versions, annotations, and team invitations. This
            action cannot be undone.
          </p>

          <form action={deleteAction} className="mt-5 space-y-4">
            <input type="hidden" name="workspaceId" value={workspaceId} />

            <div>
              <label
                htmlFor="confirm-workspace-name"
                className="text-sm font-medium text-zinc-300"
              >
                Type <strong>{workspaceName}</strong> to confirm
              </label>

              <input
                id="confirm-workspace-name"
                name="confirmationName"
                type="text"
                required
                autoComplete="off"
                disabled={isDeleting}
                placeholder={workspaceName}
                className="mt-2 w-full rounded-lg border border-red-500/20 bg-zinc-950 px-3 py-2 outline-none focus:border-red-400 disabled:opacity-60"
              />
            </div>

            {deleteState.error && (
              <p role="alert" className="text-sm text-red-400">
                {deleteState.error}
              </p>
            )}

            <button
              type="submit"
              disabled={isDeleting}
              className="rounded-lg bg-red-500/90 px-4 py-2 text-sm font-medium text-white hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isDeleting ? "Deleting workspace..." : "Delete workspace"}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
