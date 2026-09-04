"use client";

import { useActionState, useEffect, useRef } from "react";

import {
  createProject,
  type CreateProjectState,
} from "@/app/(dashboard)/dashboard/actions";

const initialState: CreateProjectState = {};

export function CreateProjectDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const [state, formAction, isPending] = useActionState(
    createProject,
    initialState,
  );

  useEffect(() => {
    if (!state.createdProjectId) {
      return;
    }
    formRef.current?.reset();
    dialogRef.current?.close();
  }, [state.createdProjectId]);

  return (
    <>
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        className="rounded-lg bg-violet-500 px-4 py-2 text-sm font-medium hover:bg-violet-400"
      >
        New project
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="create-project-title"
        className="fixed inset-0 m-auto w-full max-w-lg rounded-2xl border border-white/10 bg-zinc-900 p-0 text-zinc-50 backdrop:bg-black/75"
      >
        <form ref={formRef} action={formAction} className="p-6">
          <h2 id="create-project-title" className="text-xl font-semibold">
            Create project
          </h2>

          <p className="mt-2 text-sm text-zinc-400">
            Create a space for a new 3D model review.
          </p>

          <div className="mt-6">
            <label htmlFor="project-name" className="text-sm font-medium">
              Name
            </label>

            <input
              id="project-name"
              name="name"
              required
              minLength={2}
              maxLength={100}
              autoFocus
              className="mt-2 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 outline-none focus:border-violet-400"
            />

            {state.errors?.name?.map((error) => (
              <p key={error} className="mt-2 text-sm text-red-400">
                {error}
              </p>
            ))}
          </div>

          <div className="mt-5">
            <label
              htmlFor="project-description"
              className="text-sm font-medium"
            >
              Description
            </label>

            <textarea
              id="project-description"
              name="description"
              rows={4}
              maxLength={500}
              className="mt-2 w-full resize-none rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 outline-none focus:border-violet-400"
            />

            {state.errors?.description?.map((error) => (
              <p key={error} className="mt-2 text-sm text-red-400">
                {error}
              </p>
            ))}
          </div>

          {state.message && (
            <p role="alert" className="mt-4 text-sm text-red-400">
              {state.message}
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
              {isPending ? "Creating..." : "Create project"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
