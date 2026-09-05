"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { updateAnnotationStatus } from "@/app/(dashboard)/projects/[projectId]/annotation-actions";
import { ModelUpload } from "@/components/models/model-upload";
import { ModelViewer } from "@/components/models/model-viewer";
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
  canAnnotate: boolean;
};

export function ProjectReview({
  projectId,
  model,
  annotations,
  canAnnotate,
}: ProjectReviewProps) {
  const router = useRouter();
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<
    string | null
  >(null);
  const [isUpdatingStatus, startStatusTransition] = useTransition();
  const [updatingAnnotationId, setUpdatingAnnotationId] = useState<
    string | null
  >(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  function handleStatusChange(annotation: ModelAnnotation) {
    const nextStatus = annotation.status === "open" ? "resolved" : "open";

    setStatusError(null);
    setUpdatingAnnotationId(annotation.id);

    startStatusTransition(async () => {
      try {
        const result = await updateAnnotationStatus({
          annotationId: annotation.id,
          status: nextStatus,
        });

        if (!result.success) {
          setStatusError(result.error);
          return;
        }

        router.refresh();
      } catch (error) {
        console.error("Could not update annotation:", error);
        setStatusError("Could not update annotation.");
      } finally {
        setUpdatingAnnotationId(null);
      }
    });
  }

  return (
    <div className="mt-10 grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <section className="aspect-video min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-black">
        {model ? (
          <ModelViewer
            key={model.id}
            modelVersionId={model.id}
            modelUrl={model.downloadUrl}
            modelName={model.originalFilename}
            annotations={annotations}
            canAnnotate={canAnnotate}
            selectedAnnotationId={selectedAnnotationId}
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
        <h2 className="font-medium">Review activity</h2>

        {statusError && (
          <p role="alert" className="mt-3 text-sm text-red-400">
            {statusError}
          </p>
        )}

        <div
          className="mt-4 max-h-72 overflow-y-auto overscroll-contain pr-2 [scrollbar-gutter:stable] sm:max-h-96 xl:max-h-[50vh]"
          aria-label="Annotations"
        >
          {annotations.length === 0 ? (
            <p className="text-sm leading-6 text-zinc-400">
              {model
                ? "Click a point on the model to create the first annotation."
                : "Upload a model to start reviewing."}
            </p>
          ) : (
            <ol className="space-y-3">
              {annotations.map((annotation, index) => {
                const isSelected = annotation.id === selectedAnnotationId;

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
                      onClick={() => {
                        setSelectedAnnotationId((currentId) =>
                          currentId === annotation.id ? null : annotation.id,
                        );
                      }}
                      className="block w-full text-left"
                    >
                      <span className="flex items-center justify-between gap-3">
                        <span className="text-xs font-medium uppercase tracking-wide text-yellow-400">
                          Annotation {index + 1}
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

                      <span className="mt-3 block break-words text-sm leading-6 text-zinc-200">
                        {annotation.body}
                      </span>

                      <span className="mt-3 block break-words text-xs text-zinc-500">
                        {annotation.author?.name ?? "Unknown user"}

                        {annotation.meshName && ` · ${annotation.meshName}`}
                      </span>
                    </button>

                    {canAnnotate && isSelected && (
                      <div className="mt-3 border-t border-white/10 pt-3">
                        <button
                          type="button"
                          disabled={isUpdatingStatus}
                          onClick={() => handleStatusChange(annotation)}
                          className="text-xs font-medium text-zinc-300 hover:text-white disabled:cursor-wait disabled:opacity-50"
                        >
                          {updatingAnnotationId === annotation.id
                            ? "Updating..."
                            : annotation.status === "open"
                              ? "Mark as resolved"
                              : "Reopen annotation"}
                        </button>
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
        )}

        {canAnnotate && <ModelUpload projectId={projectId} />}
      </aside>
    </div>
  );
}
