"use client";

import {
  completeModelUpload,
  prepareModelUpload,
} from "@/app/(dashboard)/projects/[projectId]/upload-actions";
import { MAX_MODEL_FILE_SIZE_BYTES } from "@/config/model-upload";
import { useRouter } from "next/navigation";
import { type SubmitEvent, useState } from "react";

type ModelUploadProps = {
  projectId: string;
};

type UploadPhase =
  "idle" | "preparing" | "uploading" | "verifying" | "complete";

type DirectUploadOptions = {
  file: File;
  uploadUrl: string;
  contentType: string;
  onProgress: (percentage: number) => void;
};

function uploadDirectlyToStorage({
  file,
  uploadUrl,
  contentType,
  onProgress,
}: DirectUploadOptions) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", uploadUrl);
    request.setRequestHeader("Content-Type", contentType);

    request.upload.addEventListener("progress", (event) => {
      if (!event.lengthComputable) {
        return;
      }
      onProgress(Math.round((event.loaded / event.total) * 100));
    });

    request.addEventListener("load", () => {
      if (request.status >= 200 && request.status < 300) {
        resolve();
        return;
      }
      reject(new Error(`Upload failed with status ${request.status}`));
    });

    request.addEventListener("error", () => {
      reject(new Error("Upload failed due to a network error."));
    });
    request.send(file);
  });
}
export function ModelUpload({ projectId }: ModelUploadProps) {
  const router = useRouter();
  const [phase, setPhase] = useState<UploadPhase>("idle");
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isBusy =
    phase === "preparing" || phase === "uploading" || phase === "verifying";

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const form = event.currentTarget;
    const formData = new FormData(form);
    const file = formData.get("model");

    setErrorMessage(null);
    setProgress(0);

    if (!(file instanceof File) || file.size === 0) {
      setErrorMessage("Please select a valid model file to upload.");
      return;
    }

    if (!file.name.toLocaleLowerCase().endsWith(".glb")) {
      setErrorMessage("Only .glb files are supported for upload.");
      return;
    }
    if (file.size > MAX_MODEL_FILE_SIZE_BYTES) {
      setErrorMessage(
        `File size cannot exceed ${MAX_MODEL_FILE_SIZE_BYTES / (1024 * 1024)} MB.`,
      );
      return;
    }
    try {
      setPhase("preparing");
      const preparedUpload = await prepareModelUpload({
        projectId,
        filename: file.name,
        fileSizeBytes: file.size,
      });

      if (!preparedUpload.success) {
        setErrorMessage(preparedUpload.error);
        setPhase("idle");
        return;
      }

      setPhase("uploading");
      await uploadDirectlyToStorage({
        file,
        uploadUrl: preparedUpload.uploadUrl,
        contentType: preparedUpload.contentType,
        onProgress: setProgress,
      });

      setPhase("verifying");

      const completedUpload = await completeModelUpload(
        preparedUpload.modelVersionId,
      );

      if (!completedUpload.success) {
        setErrorMessage(completedUpload.error);
        setPhase("idle");
        return;
      }

      setPhase("complete");
      form.reset();
      router.refresh();
    } catch (error) {
      console.error("Error during model upload:", error);
      setErrorMessage(
        "An unexpected error occurred during the upload process.",
      );
      setPhase("idle");
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-6 w-full max-w-sm rounded-xl border border-white/10 bg-zinc-900 p-5 text-left"
    >
      <label htmlFor="model-file" className="text-sm font-medium">
        Upload GLB model
      </label>

      <input
        id="model-file"
        name="model"
        type="file"
        accept=".glb,model/gltf-binary"
        required
        disabled={isBusy}
        className="mt-3 block w-full text-sm text-zinc-400 file:mr-4 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-sm file:text-white hover:file:bg-white/15"
      />

      <p className="mt-2 text-xs text-zinc-500">Maximum size: 50 MB</p>

      {phase === "uploading" && (
        <div className="mt-4">
          <div className="h-2 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-violet-500 transition-[width]"
              style={{ width: `${progress}%` }}
            />
          </div>

          <p className="mt-2 text-xs text-zinc-400">Uploading {progress}%</p>
        </div>
      )}

      {phase === "preparing" && (
        <p className="mt-4 text-sm text-zinc-400">Preparing upload...</p>
      )}

      {phase === "verifying" && (
        <p className="mt-4 text-sm text-zinc-400">Verifying upload...</p>
      )}

      {phase === "complete" && (
        <p role="status" className="mt-4 text-sm text-emerald-400">
          Model uploaded successfully.
        </p>
      )}

      {errorMessage && (
        <p role="alert" className="mt-4 text-sm text-red-400">
          {errorMessage}
        </p>
      )}

      <button
        type="submit"
        disabled={isBusy}
        className="mt-5 w-full rounded-lg bg-violet-500 px-4 py-2 text-sm font-medium hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isBusy ? "Uploading..." : "Upload model"}
      </button>
    </form>
  );
}
