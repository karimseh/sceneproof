"use client";

import { useRouter } from "next/navigation";
import { type SubmitEvent, useState, useTransition } from "react";

import {
  createAnnotationComment,
  deleteAnnotation,
  deleteAnnotationComment,
  updateAnnotationBody,
  updateAnnotationStatus,
} from "@/app/(dashboard)/projects/[projectId]/annotation-actions";
import { deleteModelVersion } from "@/app/(dashboard)/projects/[projectId]/model-actions";
import { ModelUpload } from "@/components/models/model-upload";
import { ModelViewer } from "@/components/models/model-viewer";
import type { WorkspaceRole } from "@/data/workspaces";
import type { ModelAnnotation } from "@/types/annotations";

type ReviewModel = {
  id: string;
  downloadUrl: string;
  originalFilename: string;
  version: number;
};

type ProjectReviewProps = {
  projectId: string;
  model: ReviewModel | null;
  annotations: readonly ModelAnnotation[];
  currentUserId: string;
  role: WorkspaceRole;
};

type AnnotationFilter = "all" | "open" | "resolved";

export function ProjectReview({
  projectId,
  model,
  annotations,
  currentUserId,
  role,
}: ProjectReviewProps) {
  const router = useRouter();
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<
    string | null
  >(null);
  const [focusRequest, setFocusRequest] = useState<{
    annotationId: string;
    nonce: number;
  } | null>(null);
  const [filter, setFilter] = useState<AnnotationFilter>("all");

  const [isMutating, startMutation] = useTransition();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [editingAnnotationId, setEditingAnnotationId] = useState<string | null>(
    null,
  );
  const [editDraftBody, setEditDraftBody] = useState("");
  const [confirmDeleteModel, setConfirmDeleteModel] = useState(false);

  const canUploadModel = role !== "viewer";
  const canResolve = role !== "viewer";
  const canModerate = role === "owner" || role === "admin";
  const canDeleteModelVersion = role === "owner" || role === "admin";

  const openCount = annotations.filter((item) => item.status === "open").length;
  const resolvedCount = annotations.length - openCount;

  const filteredAnnotations = annotations
    .map((annotation, index) => ({ annotation, number: index + 1 }))
    .filter(({ annotation }) =>
      filter === "all" ? true : annotation.status === filter,
    );

  function canModifyItem(authorUserId: string | null) {
    return canModerate || authorUserId === currentUserId;
  }

  function handleSelectFromList(annotationId: string) {
    setActionError(null);

    if (selectedAnnotationId === annotationId) {
      setSelectedAnnotationId(null);
      setEditingAnnotationId(null);
      return;
    }

    setSelectedAnnotationId(annotationId);
    setEditingAnnotationId(null);
    setFocusRequest((current) => ({
      annotationId,
      nonce: (current?.nonce ?? 0) + 1,
    }));
  }

  function handleStatusChange(annotation: ModelAnnotation) {
    const nextStatus = annotation.status === "open" ? "resolved" : "open";

    setActionError(null);
    setBusyKey(`status:${annotation.id}`);

    startMutation(async () => {
      try {
        const result = await updateAnnotationStatus({
          annotationId: annotation.id,
          status: nextStatus,
        });

        if (!result.success) {
          setActionError(result.error);
          return;
        }

        router.refresh();
      } catch {
        setActionError("Could not update annotation.");
      } finally {
        setBusyKey(null);
      }
    });
  }

  function handleSaveEdit(
    event: SubmitEvent<HTMLFormElement>,
    annotationId: string,
  ) {
    event.preventDefault();
    setActionError(null);
    setBusyKey(`edit:${annotationId}`);

    startMutation(async () => {
      try {
        const result = await updateAnnotationBody({
          annotationId,
          body: editDraftBody,
        });

        if (!result.success) {
          setActionError(result.error);
          return;
        }

        setEditingAnnotationId(null);
        router.refresh();
      } catch {
        setActionError("Could not save annotation changes.");
      } finally {
        setBusyKey(null);
      }
    });
  }

  function handleDeleteAnnotation(annotationId: string) {
    setActionError(null);
    setBusyKey(`delete:${annotationId}`);

    startMutation(async () => {
      try {
        const result = await deleteAnnotation({ annotationId });

        if (!result.success) {
          setActionError(result.error);
          return;
        }

        if (selectedAnnotationId === annotationId) {
          setSelectedAnnotationId(null);
        }
        setEditingAnnotationId(null);
        router.refresh();
      } catch {
        setActionError("Could not delete annotation.");
      } finally {
        setBusyKey(null);
      }
    });
  }

  function handleCreateReply(
    event: SubmitEvent<HTMLFormElement>,
    annotationId: string,
  ) {
    event.preventDefault();

    const form = event.currentTarget;
    const formData = new FormData(form);
    const body = String(formData.get("replyBody") ?? "").trim();

    if (!body) {
      return;
    }

    setActionError(null);
    setBusyKey(`reply:${annotationId}`);

    startMutation(async () => {
      try {
        const result = await createAnnotationComment({
          annotationId,
          body,
        });

        if (!result.success) {
          setActionError(result.error);
          return;
        }

        form.reset();
        router.refresh();
      } catch {
        setActionError("Could not post reply.");
      } finally {
        setBusyKey(null);
      }
    });
  }

  function handleDeleteReply(commentId: string) {
    setActionError(null);
    setBusyKey(`delete-reply:${commentId}`);

    startMutation(async () => {
      try {
        const result = await deleteAnnotationComment({ commentId });

        if (!result.success) {
          setActionError(result.error);
          return;
        }

        router.refresh();
      } catch {
        setActionError("Could not delete reply.");
      } finally {
        setBusyKey(null);
      }
    });
  }

  function handleDeleteModelVersion() {
    if (!model) {
      return;
    }

    setActionError(null);
    setBusyKey(`delete-model:${model.id}`);

    startMutation(async () => {
      try {
        const result = await deleteModelVersion({
          projectId,
          modelVersionId: model.id,
        });

        if (!result.success) {
          setActionError(result.error);
          return;
        }

        setConfirmDeleteModel(false);
        router.replace(`/projects/${projectId}`);
        router.refresh();
      } catch {
        setActionError("Could not delete model version.");
      } finally {
        setBusyKey(null);
      }
    });
  }

  return (
    <div className="mt-10 grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <section className="aspect-video min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-black">
        {model ? (
          <ModelViewer
            key={model.id}
            modelVersionId={model.id}
            modelUrl={model.downloadUrl}
            modelName={model.originalFilename}
            annotations={annotations}
            canAnnotate
            selectedAnnotationId={selectedAnnotationId}
            focusRequest={focusRequest}
            onAnnotationSelect={setSelectedAnnotationId}
          />
        ) : (
          <div className="flex h-full items-center justify-center p-8 text-center">
            <div>
              <p className="font-medium">No model uploaded</p>

              <p className="mt-2 text-sm text-zinc-500">
                Upload a GLB model to start reviewing it.
              </p>
            </div>
          </div>
        )}
      </section>

      <aside className="min-w-0 rounded-2xl border border-white/10 bg-zinc-900 p-5 xl:sticky xl:top-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-medium">Review activity</h2>

          {annotations.length > 0 && (
            <span className="text-xs text-zinc-400">{openCount} open</span>
          )}
        </div>

        {annotations.length > 0 && (
          <div
            role="tablist"
            aria-label="Filter annotations"
            className="mt-3 grid grid-cols-3 gap-1 rounded-lg border border-white/10 bg-black/30 p-1 text-xs"
          >
            {(
              [
                { id: "all", label: `All (${annotations.length})` },
                { id: "open", label: `Open (${openCount})` },
                { id: "resolved", label: `Resolved (${resolvedCount})` },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-md px-2 py-1.5 font-medium transition ${
                    active
                      ? "bg-white/15 text-white"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}

        {actionError && (
          <p role="alert" className="mt-3 text-sm text-red-400">
            {actionError}
          </p>
        )}

        <div
          className="mt-4 max-h-80 overflow-y-auto overscroll-contain pr-2 [scrollbar-gutter:stable] sm:max-h-96 xl:max-h-[52vh]"
          aria-label="Annotations"
        >
          {annotations.length === 0 ? (
            <p className="text-sm leading-6 text-zinc-400">
              {model
                ? "Click a point on the model to create the first annotation."
                : "Upload a model to start reviewing."}
            </p>
          ) : filteredAnnotations.length === 0 ? (
            <p className="text-sm leading-6 text-zinc-400">
              No {filter} annotations for this version.
            </p>
          ) : (
            <ol className="space-y-3">
              {filteredAnnotations.map(({ annotation, number }) => {
                const isSelected = annotation.id === selectedAnnotationId;
                const isEditing = editingAnnotationId === annotation.id;
                const canModifyAnnotation = canModifyItem(
                  annotation.authorUserId,
                );

                return (
                  <li
                    key={annotation.id}
                    className={`rounded-xl border p-4 transition ${
                      isSelected
                        ? "border-yellow-400/60 bg-yellow-400/10"
                        : "border-white/10 bg-black/20"
                    }`}
                  >
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleSelectFromList(annotation.id)}
                      className="block w-full text-left"
                    >
                      <span className="flex items-center justify-between gap-3">
                        <span className="text-xs font-medium uppercase tracking-wide text-yellow-400">
                          Annotation {number}
                        </span>

                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-xs capitalize ${
                            annotation.status === "resolved"
                              ? "bg-emerald-400/10 text-emerald-400"
                              : "bg-yellow-400/10 text-yellow-400"
                          }`}
                        >
                          {annotation.status}
                        </span>
                      </span>

                      {!isEditing && (
                        <span className="mt-3 block break-words text-sm leading-6 text-zinc-200">
                          {annotation.body}
                        </span>
                      )}

                      <span className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                        <span className="break-words">
                          {annotation.author?.name ?? "Unknown user"}
                          {annotation.meshName && ` · ${annotation.meshName}`}
                        </span>

                        {annotation.replies.length > 0 && (
                          <span className="text-zinc-400">
                            {annotation.replies.length}{" "}
                            {annotation.replies.length === 1
                              ? "reply"
                              : "replies"}
                          </span>
                        )}
                      </span>
                    </button>

                    {isSelected && (
                      <div className="mt-3 space-y-3 border-t border-white/10 pt-3">
                        {isEditing ? (
                          <form
                            onSubmit={(event) =>
                              handleSaveEdit(event, annotation.id)
                            }
                            className="space-y-2"
                          >
                            <label
                              htmlFor={`edit-annotation-${annotation.id}`}
                              className="sr-only"
                            >
                              Edit annotation
                            </label>

                            <textarea
                              id={`edit-annotation-${annotation.id}`}
                              value={editDraftBody}
                              onChange={(event) =>
                                setEditDraftBody(event.currentTarget.value)
                              }
                              required
                              maxLength={2_000}
                              rows={3}
                              disabled={isMutating}
                              className="w-full resize-y rounded-lg border border-white/15 bg-zinc-950 p-2.5 text-sm text-zinc-100 outline-none focus:border-yellow-400/60"
                            />

                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() => setEditingAnnotationId(null)}
                                className="rounded-md px-2.5 py-1 text-xs text-zinc-400 hover:text-white"
                              >
                                Cancel
                              </button>

                              <button
                                type="submit"
                                disabled={isMutating}
                                className="rounded-md bg-yellow-400 px-2.5 py-1 text-xs font-medium text-black hover:bg-yellow-300 disabled:opacity-50"
                              >
                                {busyKey === `edit:${annotation.id}`
                                  ? "Saving..."
                                  : "Save"}
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div className="flex flex-wrap items-center gap-3 text-xs">
                            {canResolve && (
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() => handleStatusChange(annotation)}
                                className="font-medium text-zinc-200 hover:text-white disabled:opacity-50"
                              >
                                {busyKey === `status:${annotation.id}`
                                  ? "Updating..."
                                  : annotation.status === "open"
                                    ? "Mark resolved"
                                    : "Reopen"}
                              </button>
                            )}

                            {canModifyAnnotation && (
                              <>
                                <button
                                  type="button"
                                  disabled={isMutating}
                                  onClick={() => {
                                    setEditingAnnotationId(annotation.id);
                                    setEditDraftBody(annotation.body);
                                  }}
                                  className="text-zinc-400 hover:text-white disabled:opacity-50"
                                >
                                  Edit
                                </button>

                                <button
                                  type="button"
                                  disabled={isMutating}
                                  onClick={() =>
                                    handleDeleteAnnotation(annotation.id)
                                  }
                                  className="text-red-400 hover:text-red-300 disabled:opacity-50"
                                >
                                  {busyKey === `delete:${annotation.id}`
                                    ? "Deleting..."
                                    : "Delete"}
                                </button>
                              </>
                            )}
                          </div>
                        )}

                        {annotation.replies.length > 0 && (
                          <ul className="space-y-2 border-l border-white/10 pl-3">
                            {annotation.replies.map((reply) => (
                              <li
                                key={reply.id}
                                className="rounded-lg bg-black/30 p-2.5 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-medium text-zinc-300">
                                    {reply.author?.name ?? "Unknown user"}
                                  </span>

                                  {canModifyItem(reply.authorUserId) && (
                                    <button
                                      type="button"
                                      disabled={isMutating}
                                      onClick={() =>
                                        handleDeleteReply(reply.id)
                                      }
                                      className="text-red-400/80 hover:text-red-300 disabled:opacity-50"
                                    >
                                      {busyKey === `delete-reply:${reply.id}`
                                        ? "..."
                                        : "Delete"}
                                    </button>
                                  )}
                                </div>

                                <p className="mt-1 break-words leading-5 text-zinc-200">
                                  {reply.body}
                                </p>
                              </li>
                            ))}
                          </ul>
                        )}

                        <form
                          onSubmit={(event) =>
                            handleCreateReply(event, annotation.id)
                          }
                          className="flex gap-2"
                        >
                          <label
                            htmlFor={`reply-${annotation.id}`}
                            className="sr-only"
                          >
                            Reply to annotation
                          </label>

                          <input
                            id={`reply-${annotation.id}`}
                            name="replyBody"
                            type="text"
                            required
                            maxLength={2_000}
                            disabled={isMutating}
                            placeholder="Write a reply..."
                            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-zinc-950 px-3 py-1.5 text-xs text-white outline-none placeholder:text-zinc-500 focus:border-violet-400"
                          />

                          <button
                            type="submit"
                            disabled={isMutating}
                            className="shrink-0 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/20 disabled:opacity-50"
                          >
                            {busyKey === `reply:${annotation.id}`
                              ? "..."
                              : "Reply"}
                          </button>
                        </form>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {model && (
          <div className="mt-6 rounded-xl border border-white/10 bg-black/20 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                  Current model
                </p>

                <p className="mt-2 truncate text-sm font-medium">
                  {model.originalFilename}
                </p>

                <p className="mt-1 text-xs text-zinc-500">
                  Version {model.version}
                </p>
              </div>

              {canDeleteModelVersion && !confirmDeleteModel && (
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() => setConfirmDeleteModel(true)}
                  className="shrink-0 text-xs text-red-400 hover:text-red-300 disabled:opacity-50"
                >
                  Delete
                </button>
              )}
            </div>

            {canDeleteModelVersion && confirmDeleteModel && (
              <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
                <p className="text-xs text-zinc-400">
                  Delete v{model.version} and its annotations permanently?
                </p>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={handleDeleteModelVersion}
                    className="rounded-md bg-red-500 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-400 disabled:opacity-50"
                  >
                    {busyKey === `delete-model:${model.id}`
                      ? "Deleting..."
                      : "Confirm delete"}
                  </button>

                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => setConfirmDeleteModel(false)}
                    className="rounded-md border border-white/10 px-2.5 py-1 text-xs text-zinc-300 hover:bg-white/5"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {canUploadModel && <ModelUpload projectId={projectId} />}
      </aside>
    </div>
  );
}
