"use client";

import {
  createWorkspaceInvitation,
  CreateWorkspaceInvitationState,
} from "@/app/(dashboard)/invitation-actions";
import { useActionState } from "react";

const initialState: CreateWorkspaceInvitationState = {
  error: null,
};

type InviteMemberFormProps = {
  workspaceId: string;
};

export function InviteMemberForm({ workspaceId }: InviteMemberFormProps) {
  const [state, formAction, isPending] = useActionState(
    createWorkspaceInvitation,
    initialState,
  );

  return (
    <div className="space-y-6">
      <form action={formAction} aria-busy={isPending}>
        <input type="hidden" name="workspaceId" value={workspaceId} />

        <fieldset disabled={isPending} className="min-w-0 space-y-5">
          <legend className="sr-only">Invitation details</legend>

          <div>
            <label htmlFor="invite-email" className="text-sm font-medium">
              Email address
            </label>

            <input
              id="invite-email"
              name="email"
              type="email"
              required
              maxLength={254}
              placeholder="teammate@example.com"
              className="mt-2 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 outline-none focus:border-violet-400 disabled:opacity-60"
            />
          </div>

          <div>
            <label htmlFor="invite-role" className="text-sm font-medium">
              Workspace role
            </label>

            <select
              id="invite-role"
              name="role"
              defaultValue="member"
              className="mt-2 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 outline-none focus:border-violet-400 disabled:opacity-60"
            >
              <option value="member">Member</option>
              <option value="viewer">Viewer</option>
            </select>
          </div>

          <button
            type="submit"
            className="w-full rounded-lg bg-violet-500 px-4 py-2.5 font-medium hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            {isPending ? "Creating invitation..." : "Create invitation"}
          </button>
        </fieldset>

        {!isPending && state.error && (
          <p role="alert" className="mt-4 text-sm text-red-400">
            {state.error}
          </p>
        )}
      </form>

      {!isPending && state.invitationUrl && (
        <section
          className={`min-w-0 space-y-3 rounded-xl border p-4 ${
            state.emailSent
              ? "border-emerald-500/20 bg-emerald-500/5"
              : "border-amber-500/20 bg-amber-500/5"
          }`}
        >
          <p
            role="status"
            className={`text-sm font-medium ${
              state.emailSent ? "text-emerald-300" : "text-amber-300"
            }`}
          >
            {state.emailSent
              ? "Invitation email sent."
              : "Invitation created, but we couldn't send the email. Share the link below manually."}
          </p>

          {state.replacedExisting && (
            <p className="text-xs text-zinc-400">
              A previous pending invitation for this email was revoked and
              replaced.
            </p>
          )}

          <div>
            <label htmlFor="invitation-link" className="text-sm">
              Invitation link
            </label>

            <input
              id="invitation-link"
              type="text"
              readOnly
              value={state.invitationUrl}
              onFocus={(event) => event.currentTarget.select()}
              aria-describedby="invitation-link-help"
              className="mt-2 w-full min-w-0 rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-violet-400"
            />
          </div>

          <p id="invitation-link-help" className="text-xs text-zinc-400">
            Select and copy this link if you want to share it directly. Treat it
            as a secret.
          </p>

          {state.expiresAt && (
            <p className="text-xs text-zinc-400">
              Expires:{" "}
              <time dateTime={state.expiresAt}>
                {new Date(state.expiresAt).toUTCString()}
              </time>
            </p>
          )}
        </section>
      )}
    </div>
  );
}
