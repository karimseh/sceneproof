"use client";

import Link from "next/link";
import { type SubmitEvent, useState } from "react";

import { authClient } from "@/lib/auth-client";

type ResetPasswordFormProps = {
  token: string | null;
  initialError?: string | null;
};

export function ResetPasswordForm({
  token,
  initialError = null,
}: ResetPasswordFormProps) {
  const [isPending, setIsPending] = useState(false);
  const [succeeded, setSucceeded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    initialError === "INVALID_TOKEN"
      ? "This password reset link is invalid or has expired."
      : null,
  );

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!token) {
      setErrorMessage("This password reset link is invalid or has expired.");
      return;
    }

    const formData = new FormData(event.currentTarget);
    const newPassword = String(formData.get("newPassword") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");

    if (newPassword !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    setErrorMessage(null);
    setIsPending(true);

    try {
      const result = await authClient.resetPassword({
        newPassword,
        token,
      });

      if (result.error) {
        setErrorMessage(
          result.error.message ??
            "Could not reset password. Request a new link and try again.",
        );
        return;
      }

      setSucceeded(true);
    } catch {
      setErrorMessage("An unexpected error occurred. Please try again.");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-2xl border border-white/10 bg-zinc-900 p-8">
      <h1 className="text-3xl font-semibold">Choose a new password</h1>

      {succeeded ? (
        <div className="mt-6 space-y-5">
          <p
            role="status"
            className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm text-emerald-300"
          >
            Your password has been updated. You can now sign in with your new
            password.
          </p>

          <Link
            href="/sign-in"
            className="block w-full rounded-lg bg-violet-500 px-4 py-2.5 text-center font-medium hover:bg-violet-400"
          >
            Sign in
          </Link>
        </div>
      ) : !token || initialError === "INVALID_TOKEN" ? (
        <div className="mt-6 space-y-5">
          <p role="alert" className="text-sm text-red-400">
            This password reset link is invalid or has expired.
          </p>

          <Link
            href="/forgot-password"
            className="block text-sm text-violet-400 hover:text-violet-300"
          >
            Request a new reset link
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <div>
            <label htmlFor="new-password" className="text-sm font-medium">
              New password
            </label>

            <input
              id="new-password"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={128}
              autoFocus
              className="mt-2 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 outline-none focus:border-violet-400"
            />
          </div>

          <div>
            <label htmlFor="confirm-password" className="text-sm font-medium">
              Confirm new password
            </label>

            <input
              id="confirm-password"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={128}
              className="mt-2 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 outline-none focus:border-violet-400"
            />
          </div>

          {errorMessage && (
            <p role="alert" aria-live="polite" className="text-sm text-red-400">
              {errorMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={isPending}
            className="w-full rounded-lg bg-violet-500 px-4 py-2.5 font-medium hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPending ? "Updating password..." : "Update password"}
          </button>
        </form>
      )}
    </div>
  );
}
