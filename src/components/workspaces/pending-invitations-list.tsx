"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  resendWorkspaceInvitation,
  revokeWorkspaceInvitation,
} from "@/app/(dashboard)/invitation-actions";
import type { PendingInvitationRecord } from "@/data/workspaces";

type PendingInvitationsListProps = {
  workspaceId: string;
  invitations: PendingInvitationRecord[];
};

type ResendFeedback = {
  email: string;
  emailSent: boolean;
  invitationUrl: string;
};

export function PendingInvitationsList({
  workspaceId,
  invitations,
}: PendingInvitationsListProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resendFeedback, setResendFeedback] = useState<ResendFeedback | null>(
    null,
  );

  function handleRevoke(invitationId: string) {
    setErrorMessage(null);
    setResendFeedback(null);
    setBusyId(invitationId);

    startTransition(async () => {
      try {
        const result = await revokeWorkspaceInvitation({
          workspaceId,
          invitationId,
        });

        if (!result.success) {
          setErrorMessage(result.error);
          return;
        }

        router.refresh();
      } catch {
        setErrorMessage("Could not revoke the invitation.");
      } finally {
        setBusyId(null);
      }
    });
  }

  function handleResend(invitation: PendingInvitationRecord) {
    setErrorMessage(null);
    setResendFeedback(null);
    setBusyId(invitation.id);

    startTransition(async () => {
      try {
        const result = await resendWorkspaceInvitation({
          workspaceId,
          invitationId: invitation.id,
        });

        if (!result.success) {
          setErrorMessage(result.error);
          return;
        }

        setResendFeedback({
          email: invitation.email,
          emailSent: result.emailSent,
          invitationUrl: result.invitationUrl,
        });
        router.refresh();
      } catch {
        setErrorMessage("Could not resend the invitation.");
      } finally {
        setBusyId(null);
      }
    });
  }

  if (invitations.length === 0) {
    return (
      <p className="text-sm text-zinc-400">
        There are no pending invitations for this workspace.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {errorMessage && (
        <p role="alert" className="text-sm text-red-400">
          {errorMessage}
        </p>
      )}

      {resendFeedback && (
        <div
          className={`space-y-2 rounded-xl border p-4 text-xs ${
            resendFeedback.emailSent
              ? "border-emerald-500/20 bg-emerald-500/5 text-emerald-300"
              : "border-amber-500/20 bg-amber-500/5 text-amber-300"
          }`}
        >
          <p role="status" className="font-medium">
            {resendFeedback.emailSent
              ? `Fresh invitation emailed to ${resendFeedback.email}.`
              : `Invitation rotated for ${resendFeedback.email}, but email delivery failed. Share this link manually:`}
          </p>

          <input
            type="text"
            readOnly
            aria-label="Resent invitation link"
            value={resendFeedback.invitationUrl}
            onFocus={(event) => event.currentTarget.select()}
            className="w-full min-w-0 rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 outline-none"
          />
        </div>
      )}

      <ul className="divide-y divide-white/10">
        {invitations.map((invitation) => {
          const isRowBusy = isPending && busyId === invitation.id;

          return (
            <li
              key={invitation.id}
              className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-medium">
                    {invitation.email}
                  </p>

                  <span className="rounded-full bg-white/5 px-2 py-0.5 text-xs capitalize text-zinc-300">
                    {invitation.role}
                  </span>
                </div>

                <p className="mt-1 text-xs text-zinc-500">
                  Expires{" "}
                  <time dateTime={invitation.expiresAt}>
                    {new Date(invitation.expiresAt).toLocaleDateString(
                      "en-US",
                      { dateStyle: "medium" },
                    )}
                  </time>
                  {invitation.invitedByName
                    ? ` · Invited by ${invitation.invitedByName}`
                    : ""}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleResend(invitation)}
                  className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isRowBusy ? "Working..." : "Resend"}
                </button>

                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleRevoke(invitation.id)}
                  className="rounded-lg border border-red-500/20 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Revoke
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
