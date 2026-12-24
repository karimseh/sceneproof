"use client";

import { useActionState, useRef } from "react";

import {
  createAdditionalWorkspace,
  type CreateAdditionalWorkspaceState,
} from "@/app/(dashboard)/workspace-actions";

const initialState: CreateAdditionalWorkspaceState = {
  error: null,
};

export function CreateWorkspaceDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [state, formAction, isPending] = useActionState(
    createAdditionalWorkspace,
    initialState,
  );

  return (
    <>
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        className="mt-2 w-full rounded-lg border border-dashed border-white/15 px-3 py-2 text-xs font-medium text-zinc-400 transition hover:border-white/30 hover:bg-white/5 hover:text-white"
      >
        + New workspace
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="create-workspace-dialog-title"
        className="fixed inset-0 m-auto w-full max-w-md rounded-2xl border border-white/10 bg-zinc-900 p-0 text-zinc-50 backdrop:bg-black/75"
      >
        <form action={formAction} className="p-6">
          <h2
            id="create-workspace-dialog-title"
            className="text-xl font-semibold"
          >
            Create workspace
          </h2>

          <p className="mt-2 text-sm text-zinc-400">
            Create a separate workspace for another client, studio, or team.
          </p>

          <div className="mt-6">
            <label htmlFor="new-workspace-name" className="text-sm font-medium">
              Workspace name
            </label>

            <input
              id="new-workspace-name"
              name="name"
              type="text"
              required
              minLength={2}
              maxLength={80}
              autoFocus
              placeholder="Client Studio"
              className="mt-2 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 outline-none focus:border-violet-400"
            />
          </div>

          {state.error && (
            <p role="alert" className="mt-4 text-sm text-red-400">
              {state.error}
            </p>
          )}

          <div className="mt-6 flex justify-end gap-3">
            <button
              type="button"
              disabled={isPending}
              onClick={() => dialogRef.current?.close()}
              className="rounded-lg border border-white/10 px-4 py-2 text-sm hover:bg-white/5"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isPending}
              className="rounded-lg bg-violet-500 px-4 py-2 text-sm font-medium hover:bg-violet-400 disabled:opacity-60"
            >
              {isPending ? "Creating..." : "Create workspace"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
