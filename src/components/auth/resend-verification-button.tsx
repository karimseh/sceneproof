"use client";

import { useState } from "react";

import { authClient } from "@/lib/auth-client";

type ResendVerificationButtonProps = {
  email: string;
  callbackURL?: string;
  compact?: boolean;
};

export function ResendVerificationButton({
  email,
  callbackURL = "/dashboard",
  compact = false,
}: ResendVerificationButtonProps) {
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">(
    "idle",
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleResend() {
    setStatus("sending");
    setErrorMessage(null);

    try {
      const result = await authClient.sendVerificationEmail({
        email,
        callbackURL,
      });

      if (result.error) {
        setStatus("error");
        setErrorMessage(
          result.error.message ??
            "Could not send verification email. Please try again.",
        );
        return;
      }

      setStatus("sent");
    } catch {
      setStatus("error");
      setErrorMessage("Could not send verification email. Please try again.");
    }
  }

  return (
    <div
      className={compact ? "flex flex-wrap items-center gap-3" : "space-y-2"}
    >
      <button
        type="button"
        onClick={handleResend}
        disabled={status === "sending"}
        className={
          compact
            ? "rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-200 transition hover:bg-amber-400/20 disabled:cursor-not-allowed disabled:opacity-60"
            : "rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
        }
      >
        {status === "sending"
          ? "Sending..."
          : status === "sent"
            ? "Resend again"
            : "Resend verification email"}
      </button>

      {status === "sent" && (
        <p role="status" className="text-xs text-emerald-300">
          Verification email sent to {email}.
        </p>
      )}

      {status === "error" && errorMessage && (
        <p role="alert" className="text-xs text-red-400">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
