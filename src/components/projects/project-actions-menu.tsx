"use client";

import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";

import {
  deleteProject,
  updateProject,
  type UpdateProjectState,
} from "@/app/(dashboard)/projects/[projectId]/project-actions";
import type { WorkspaceRole } from "@/data/workspaces";

type ProjectActionsMenuProps = {
  projectId: string;
  projectName: string;
  projectDescription: string | null;
  role: WorkspaceRole;
};

const initialEditState: UpdateProjectState = {};

export function ProjectActionsMenu({
  projectId,
  projectName,
  projectDescription,
  role,
}: ProjectActionsMenuProps) {
  const editDialogRef = useRef<HTMLDialogElement>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const [editState, editAction, isEditing] = useActionState(
    updateProject,
    initialEditState,
  );
  const [isDeleting, startDeleteTransition] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const canEdit = role !== "viewer";
  const canDelete = role === "owner" || role === "admin";

  useEffect(() => {
    if (!editState.updatedAt) {
      return;
    }
    editDialogRef.current?.close();
  }, [editState.updatedAt]);

  if (!canEdit && !canDelete) {
    return null;
  }

  function handleDelete() {
    setDeleteError(null);

    startDeleteTransition(async () => {
      try {
        const result = await deleteProject(projectId);
        if (result && !result.success) {
          setDeleteError(result.error);
        }
      } catch {
        setDeleteError("Could not delete project.");
      }
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {canEdit && (
        <>
          <button
            type="button"
            onClick={() => editDialogRef.current?.showModal()}
            className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/10 hover:text-white"
          >
            Edit project
          </button>

          <dialog
            ref={editDialogRef}
            aria-labelledby="edit-project-title"
            className="fixed inset-0 m-auto w-full max-w-lg rounded-2xl border border-white/10 bg-zinc-900 p-0 text-zinc-50 backdrop:bg-black/75"
          >
            <form action={editAction} className="p-6">
              <input type="hidden" name="projectId" value={projectId} />

              <h2 id="edit-project-title" className="text-xl font-semibold">
                Edit project
              </h2>

              <div className="mt-6">
                <label
                  htmlFor="edit-project-name"
                  className="text-sm font-medium"
                >
                  Name
                </label>

                <input
                  id="edit-project-name"
                  name="name"
                  defaultValue={projectName}
                  required
                  minLength={2}
                  maxLength={100}
                  className="mt-2 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 outline-none focus:border-violet-400"
                />

                {editState.errors?.name?.map((error) => (
                  <p key={error} className="mt-2 text-sm text-red-400">
                    {error}
                  </p>
                ))}
              </div>

              <div className="mt-5">
                <label
                  htmlFor="edit-project-description"
                  className="text-sm font-medium"
                >
                  Description
                </label>

                <textarea
                  id="edit-project-description"
                  name="description"
                  defaultValue={projectDescription ?? ""}
                  rows={4}
                  maxLength={500}
                  className="mt-2 w-full resize-none rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 outline-none focus:border-violet-400"
                />

                {editState.errors?.description?.map((error) => (
                  <p key={error} className="mt-2 text-sm text-red-400">
                    {error}
                  </p>
                ))}
              </div>

              {editState.message && (
                <p role="alert" className="mt-4 text-sm text-red-400">
                  {editState.message}
                </p>
              )}

              <div className="mt-6 flex justify-end gap-3">
                <button
                  type="button"
                  disabled={isEditing}
                  onClick={() => editDialogRef.current?.close()}
                  className="rounded-lg border border-white/10 px-4 py-2 text-sm hover:bg-white/5"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isEditing}
                  className="rounded-lg bg-violet-500 px-4 py-2 text-sm font-medium hover:bg-violet-400 disabled:opacity-60"
                >
                  {isEditing ? "Saving..." : "Save changes"}
                </button>
              </div>
            </form>
          </dialog>
        </>
      )}

      {canDelete && (
        <>
          <button
            type="button"
            onClick={() => {
              setDeleteError(null);
              deleteDialogRef.current?.showModal();
            }}
            className="rounded-lg border border-red-500/20 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/10"
          >
            Delete project
          </button>

          <dialog
            ref={deleteDialogRef}
            aria-labelledby="delete-project-title"
            className="fixed inset-0 m-auto w-full max-w-md rounded-2xl border border-red-500/20 bg-zinc-900 p-6 text-zinc-50 backdrop:bg-black/75"
          >
            <h2
              id="delete-project-title"
              className="text-xl font-semibold text-red-300"
            >
              Delete project?
            </h2>

            <p className="mt-3 text-sm leading-6 text-zinc-400">
              This will permanently delete <strong>{projectName}</strong>, all
              uploaded 3D model versions, and all annotations. This cannot be
              undone.
            </p>

            {deleteError && (
              <p role="alert" className="mt-4 text-sm text-red-400">
                {deleteError}
              </p>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => deleteDialogRef.current?.close()}
                className="rounded-lg border border-white/10 px-4 py-2 text-sm hover:bg-white/5"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDelete}
                className="rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-white hover:bg-red-400 disabled:opacity-60"
              >
                {isDeleting ? "Deleting..." : "Delete project"}
              </button>
            </div>
          </dialog>
        </>
      )}
    </div>
  );
}
