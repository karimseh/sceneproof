"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type SubmitEvent, useState } from "react";

import { authClient } from "@/lib/auth-client";

type AuthFormProps = {
  mode: "sign-in" | "sign-up";
  nextPath?: string;
};

export function AuthForm({ mode, nextPath = "/dashboard" }: AuthFormProps) {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const isSignUp = mode === "sign-up";
  const alternateHref =
    nextPath !== "/dashboard"
      ? `${isSignUp ? "/sign-in" : "/sign-up"}?next=${encodeURIComponent(nextPath)}`
      : isSignUp
        ? "/sign-in"
        : "/sign-up";

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    setErrorMessage(null);
    setIsPending(true);

    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    try {
      const result = isSignUp
        ? await authClient.signUp.email({
            name,
            email,
            password,
            callbackURL: nextPath,
          })
        : await authClient.signIn.email({
            email,
            password,
          });

      if (result.error) {
        setErrorMessage(
          result.error.message ??
            (isSignUp
              ? "Could not create account."
              : "Invalid email or password."),
        );
        return;
      }
      router.replace(nextPath);
      router.refresh();
    } catch {
      setErrorMessage("An unexpected error occurred. Please try again.");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-2xl border border-white/10 bg-zinc-900 p-8">
      <h1 className="text-3xl font-semibold">
        {isSignUp ? "Create your account" : "Welcome back"}
      </h1>

      <p className="mt-2 text-sm text-zinc-400">
        {isSignUp
          ? "Start reviewing 3D projects with your team."
          : "Sign in to continue to SceneProof."}
      </p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-5">
        {isSignUp && (
          <div>
            <label htmlFor="name" className="text-sm font-medium">
              Name
            </label>

            <input
              id="name"
              name="name"
              type="text"
              autoComplete="name"
              required
              minLength={2}
              className="mt-2 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 outline-none focus:border-violet-400"
            />
          </div>
        )}

        <div>
          <label htmlFor="email" className="text-sm font-medium">
            Email
          </label>

          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            className="mt-2 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 outline-none focus:border-violet-400"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="password" className="text-sm font-medium">
              Password
            </label>

            {!isSignUp && (
              <Link
                href="/forgot-password"
                className="text-xs text-violet-400 hover:text-violet-300"
              >
                Forgot password?
              </Link>
            )}
          </div>

          <input
            id="password"
            name="password"
            type="password"
            autoComplete={isSignUp ? "new-password" : "current-password"}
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
          {isPending
            ? "Please wait..."
            : isSignUp
              ? "Create account"
              : "Sign in"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-zinc-400">
        {isSignUp ? "Already have an account?" : "Need an account?"}{" "}
        <Link
          href={alternateHref}
          className="text-violet-400 hover:text-violet-300"
        >
          {isSignUp ? "Sign in" : "Create one"}
        </Link>
      </p>
    </div>
  );
}
