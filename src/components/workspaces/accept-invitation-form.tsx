"use client";

import {
  AcceptInvitationState,
  acceptWorkspaceInvitation,
} from "@/app/(invitation)/invite/actions";
import { useActionState } from "react";

const initialState: AcceptInvitationState = {
  error: null,
};
type AcceptInvitationFormProps = {
  token: string;
};

export function AcceptInvitationForm({ token }: AcceptInvitationFormProps) {
  const [state, formAction, isPending] = useActionState(
    acceptWorkspaceInvitation,
    initialState,
  );
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="token" value={token} />

      <button
        type="submit"
        disabled={isPending}
        className="min-h-11 w-full rounded-lg bg-violet-500 px-4 py-2.5 text-sm font-medium text-white hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? "Joining workspace..." : "Accept invitation"}
      </button>

      {state.error && (
        <p role="alert" className="text-sm text-red-400">
          {state.error}
        </p>
      )}
    </form>
  );
}
