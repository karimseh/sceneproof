"use client";

import Link from "next/link";
import { type SubmitEvent, useState } from "react";

import { authClient } from "@/lib/auth-client";

export function ForgotPasswordForm() {
  const [isPending, setIsPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "").trim();

    setErrorMessage(null);
    setIsPending(true);

    try {
      const result = await authClient.requestPasswordReset({
        email,
        redirectTo: "/reset-password",
      });

      if (result.error) {
        setErrorMessage(
          result.error.message ??
            "Could not process your request. Please try again.",
        );
        return;
      }

      setSubmitted(true);
    } catch {
      setErrorMessage("An unexpected error occurred. Please try again.");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-2xl border border-white/10 bg-zinc-900 p-8">
      <h1 className="text-3xl font-semibold">Reset your password</h1>

      <p className="mt-2 text-sm text-zinc-400">
        Enter the email address for your account and we’ll send a reset link.
      </p>

      {submitted ? (
        <div className="mt-8 space-y-5">
          <p
            role="status"
            className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm text-emerald-300"
          >
            If an account exists for that email address, we’ve sent a password
            reset link. It expires in one hour.
          </p>

          <Link
            href="/sign-in"
            className="block text-center text-sm text-violet-400 hover:text-violet-300"
          >
            Return to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <div>
            <label htmlFor="reset-email" className="text-sm font-medium">
              Email
            </label>

            <input
              id="reset-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              autoFocus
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
            {isPending ? "Sending..." : "Send reset link"}
          </button>

          <p className="text-center text-sm text-zinc-400">
            Remembered your password?{" "}
            <Link
              href="/sign-in"
              className="text-violet-400 hover:text-violet-300"
            >
              Sign in
            </Link>
          </p>
        </form>
      )}
    </div>
  );
}
