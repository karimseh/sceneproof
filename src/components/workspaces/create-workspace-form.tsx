"use client";

import { useActionState } from "react";
import {
  createWorkspace,
  type CreateWorkspaceState,
} from "@/app/(onboarding)/onboarding/actions";

const initialState: CreateWorkspaceState = {};

export function CreateWorkspaceForm() {
  const [state, formAction, isPending] = useActionState(
    createWorkspace,
    initialState,
  );

  return (
    <form action={formAction} className="mt-8 space-y-5">
      <div>
        <label htmlFor="name" className="text-sm font-medium">
          Workspace name
        </label>

        <input
          id="name"
          name="name"
          type="text"
          required
          minLength={2}
          maxLength={80}
          autoFocus
          placeholder="Acme Studio"
          className="mt-2 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 outline-none focus:border-violet-400"
        />

        {state.errors?.name?.map((error) => (
          <p key={error} className="mt-2 text-sm text-red-400">
            {error}
          </p>
        ))}
      </div>

      {state.message && (
        <p role="alert" className="text-sm text-red-400">
          {state.message}
        </p>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded-lg bg-violet-500 px-4 py-2.5 font-medium hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? "Creating workspace..." : "Create workspace"}
      </button>
    </form>
  );
}
