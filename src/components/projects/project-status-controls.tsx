"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  updateProjectStatus,
  type ProjectStatus,
} from "@/app/(dashboard)/projects/[projectId]/project-actions";
import type { WorkspaceRole } from "@/data/workspaces";

type ProjectStatusControlsProps = {
  projectId: string;
  status: ProjectStatus;
  role: WorkspaceRole;
};

const STATUS_LABELS: Record<ProjectStatus, string> = {
  draft: "Draft",
  in_review: "In review",
  approved: "Approved",
  rejected: "Changes requested",
};

const STATUS_BADGE_STYLES: Record<ProjectStatus, string> = {
  draft: "bg-white/10 text-zinc-300",
  in_review: "bg-amber-400/15 text-amber-300",
  approved: "bg-emerald-400/15 text-emerald-300",
  rejected: "bg-red-400/15 text-red-300",
};

export function ProjectStatusControls({
  projectId,
  status,
  role,
}: ProjectStatusControlsProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canManageStatus = role !== "viewer";
  const canSubmitClientDecision = role === "viewer" && status === "in_review";

  function handleTransition(nextStatus: ProjectStatus) {
    if (nextStatus === status) {
      return;
    }

    setErrorMessage(null);

    startTransition(async () => {
      try {
        const result = await updateProjectStatus({
          projectId,
          status: nextStatus,
        });

        if (!result.success) {
          setErrorMessage(result.error);
          return;
        }

        router.refresh();
      } catch {
        setErrorMessage("Could not update project status.");
      }
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_BADGE_STYLES[status]}`}
        >
          {STATUS_LABELS[status]}
        </span>

        {canManageStatus && (
          <>
            <label htmlFor="project-status-select" className="sr-only">
              Project status
            </label>

            <select
              id="project-status-select"
              value={status}
              disabled={isPending}
              onChange={(event) =>
                handleTransition(event.currentTarget.value as ProjectStatus)
              }
              className="rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-200 outline-none focus:border-violet-400 disabled:opacity-60"
            >
              <option value="draft">Draft</option>
              <option value="in_review">In review</option>
              <option value="approved">Approved</option>
              <option value="rejected">Changes requested</option>
            </select>

            {status === "draft" && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleTransition("in_review")}
                className="rounded-lg bg-violet-500 px-3 py-1 text-xs font-medium text-white transition hover:bg-violet-400 disabled:opacity-60"
              >
                {isPending ? "Updating..." : "Submit for review"}
              </button>
            )}
          </>
        )}

        {(canSubmitClientDecision ||
          (canManageStatus && status === "in_review")) && (
          <>
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleTransition("approved")}
              className="rounded-lg bg-emerald-500/20 px-3 py-1 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/30 disabled:opacity-60"
            >
              Approve
            </button>

            <button
              type="button"
              disabled={isPending}
              onClick={() => handleTransition("rejected")}
              className="rounded-lg bg-red-500/20 px-3 py-1 text-xs font-medium text-red-300 transition hover:bg-red-500/30 disabled:opacity-60"
            >
              Request changes
            </button>
          </>
        )}
      </div>

      {errorMessage && (
        <p role="alert" className="text-xs text-red-400">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
