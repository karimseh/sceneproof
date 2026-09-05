"use client";

import { useRouter } from "next/navigation";
import { type SubmitEvent, useState, useTransition } from "react";

import { createAnnotation } from "@/app/(dashboard)/projects/[projectId]/annotation-actions";
import type { AnnotationDraft } from "@/types/annotations";

type CreateAnnotationFormProps = {
  modelVersionId: string;
  draft: AnnotationDraft;
  onCancel: () => void;
  onCreated: () => void;
};

export function CreateAnnotationForm({
  modelVersionId,
  draft,
  onCancel,
  onCreated,
}: CreateAnnotationFormProps) {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const form = event.currentTarget;
    const formData = new FormData(form);
    const body = formData.get("body");

    setErrorMessage(null);

    if (typeof body !== "string" || body.trim().length === 0) {
      setErrorMessage("Annotation cannot be empty.");
      return;
    }

    startTransition(async () => {
      try {
        const result = await createAnnotation({
          modelVersionId,
          body,
          meshName: draft.meshName,
          gltfNodeIndex: draft.gltfNodeIndex,
          position: draft.position,
        });

        if (!result.success) {
          setErrorMessage(result.error);
          return;
        }

        form.reset();
        onCreated();
        router.refresh();
      } catch (error) {
        console.error("Could not create annotation:", error);
        setErrorMessage("Could not create annotation.");
      }
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="w-80 max-w-full rounded-xl border border-yellow-400/30 bg-black/80 p-4 text-white shadow-xl backdrop-blur"
    >
      <p className="text-xs font-medium uppercase tracking-wide text-yellow-400">
        New annotation
      </p>

      <p className="mt-1 truncate text-sm text-zinc-300">
        {draft.meshName || "Unnamed mesh"}
      </p>

      <label htmlFor="annotation-body" className="sr-only">
        Annotation
      </label>

      <textarea
        id="annotation-body"
        name="body"
        required
        maxLength={2_000}
        autoFocus
        placeholder="Describe the issue or feedback..."
        disabled={isPending}
        className="mt-3 min-h-24 w-full resize-y rounded-lg border border-white/10 bg-white/5 p-3 text-sm outline-none placeholder:text-zinc-500 focus:border-yellow-400/60"
      />

      {errorMessage && (
        <p role="alert" className="mt-2 text-xs text-red-400">
          {errorMessage}
        </p>
      )}

      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={isPending}
          className="rounded-lg px-3 py-2 text-sm text-zinc-400 hover:bg-white/10 hover:text-white disabled:opacity-50"
        >
          Cancel
        </button>

        <button
          type="submit"
          disabled={isPending}
          className="rounded-lg bg-yellow-400 px-3 py-2 text-sm font-medium text-black hover:bg-yellow-300 disabled:opacity-50"
        >
          {isPending ? "Saving..." : "Add annotation"}
        </button>
      </div>
    </form>
  );
}
