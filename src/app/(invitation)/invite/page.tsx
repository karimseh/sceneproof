import type { Metadata } from "next";
import Link from "next/link";

import { ResendVerificationButton } from "@/components/auth/resend-verification-button";
import { getInvitationPreview } from "@/data/invitations";
import { AcceptInvitationForm } from "@/components/workspaces/accept-invitation-form";

export const metadata: Metadata = {
  title: "Workspace invitation",
  robots: {
    index: false,
    follow: false,
  },
  referrer: "no-referrer",
};

type InvitePageProps = {
  searchParams: Promise<{
    token?: string | string[];
  }>;
};

export default async function InvitePage({ searchParams }: InvitePageProps) {
  const { token } = await searchParams;
  const preview = await getInvitationPreview(token);
  const invitePath =
    typeof token === "string"
      ? `/invite?token=${encodeURIComponent(token)}`
      : null;
  const nextQuery = invitePath ? `?next=${encodeURIComponent(invitePath)}` : "";

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-6 py-12 text-zinc-50">
      <section className="w-full max-w-md rounded-2xl border border-white/10 bg-zinc-900 p-6 sm:p-8">
        <p className="text-sm font-medium text-violet-400">SceneProof</p>

        <h1 className="mt-3 text-2xl font-semibold">Workspace invitation</h1>

        {preview.status === "invalid" && (
          <p className="mt-4 text-sm text-zinc-400">
            This invitation is unavailable for this account. It may be invalid,
            expired, revoked, already accepted, or addressed to another email.
          </p>
        )}

        {preview.status === "sign_in" && (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-zinc-400">
              Sign in or create an account using the email address that received
              this invitation.
            </p>

            <div className="flex flex-wrap gap-4">
              <Link
                href={`/sign-in${nextQuery}`}
                prefetch={false}
                className="text-sm text-violet-400 hover:text-violet-300"
              >
                Sign in
              </Link>

              <Link
                href={`/sign-up${nextQuery}`}
                prefetch={false}
                className="text-sm text-violet-400 hover:text-violet-300"
              >
                Create account
              </Link>
            </div>

            <p className="text-xs text-zinc-500">
              You’ll return straight to this invitation once you sign in.
            </p>
          </div>
        )}

        {preview.status === "verify_email" && (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-amber-300">
              This invitation matches your account. Verify your email address
              before joining the workspace.
            </p>

            <ResendVerificationButton
              email={preview.email}
              callbackURL={invitePath ?? "/dashboard"}
            />
          </div>
        )}

        {preview.status === "ready" && (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-zinc-300">
              You have been invited to join{" "}
              <strong>{preview.invitation.workspaceName}</strong>.
            </p>

            <p className="text-sm text-zinc-400">
              Role:{" "}
              <span className="capitalize">{preview.invitation.role}</span>
            </p>

            <p className="text-xs text-zinc-500">
              Expires:{" "}
              <time dateTime={preview.invitation.expiresAt.toISOString()}>
                {preview.invitation.expiresAt.toUTCString()}
              </time>
            </p>

            {typeof token === "string" && (
              <AcceptInvitationForm key={token} token={token} />
            )}
          </div>
        )}
      </section>
    </main>
  );
}
