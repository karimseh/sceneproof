"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { authClient } from "@/lib/auth-client";

export function SignOutButton() {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSignOut() {
    setIsPending(true);
    setErrorMessage(null);

    try {
      const result = await authClient.signOut();
      if (result.error) {
        setErrorMessage("Could not sign out. Please try again.");
        return;
      }
      router.replace("/sign-in");
      router.refresh();
    } catch {
      setErrorMessage("An unexpected error occurred. Please try again.");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleSignOut}
        disabled={isPending}
        className="mt-4 w-full rounded-lg border border-white/10 px-3 py-2 text-sm text-zinc-300 hover:bg-white/5 hover:text-white disabled:opacity-60"
      >
        {isPending ? "Signing out..." : "Sign out"}
      </button>

      {errorMessage && (
        <p role="alert" className="mt-2 text-xs text-red-400">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
