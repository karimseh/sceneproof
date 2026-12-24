import Link from "next/link";

import { ResendVerificationButton } from "@/components/auth/resend-verification-button";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { CreateWorkspaceDialog } from "@/components/workspaces/create-workspace-dialog";
import { WorkspaceSwitcher } from "@/components/workspaces/workspace-switcher";
import { requireSession } from "@/lib/auth-session";
import {
  getCurrentWorkspaceMembership,
  getWorkspaceMembershipForCurrentUser,
} from "@/data/workspaces";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [session, memberships, membership] = await Promise.all([
    requireSession(),
    getWorkspaceMembershipForCurrentUser(),
    getCurrentWorkspaceMembership(),
  ]);
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50 md:grid md:grid-cols-[240px_1fr]">
      <aside className="flex flex-col border-b border-white/10 p-6 md:border-r md:border-b-0">
        <Link href="/" className="text-lg font-semibold">
          SceneProof
        </Link>
        {membership && (
          <>
            <WorkspaceSwitcher
              key={membership.workspaceId}
              activeWorkspaceId={membership.workspaceId}
              workspaces={memberships.map(({ workspace }) => ({
                id: workspace.id,
                name: workspace.name,
              }))}
            />
            <CreateWorkspaceDialog />
          </>
        )}
        <nav className="mt-8 space-y-1" aria-label="Dashboard navigation">
          <Link
            href="/dashboard"
            className="block rounded-lg px-3 py-2 text-sm transition hover:bg-white/10"
          >
            Projects
          </Link>

          <Link
            href="/team"
            className="block rounded-lg px-3 py-2 text-sm transition hover:bg-white/10"
          >
            Team
          </Link>

          <Link
            href="/settings"
            className="block rounded-lg px-3 py-2 text-sm transition hover:bg-white/10"
          >
            Settings
          </Link>
        </nav>

        <div className="mt-8 border-t border-white/10 pt-5 md:mt-auto">
          <p className="truncate text-sm font-medium">{session.user.name}</p>

          <p className="mt-1 truncate text-xs text-zinc-500">
            {session.user.email}
          </p>

          <SignOutButton />
        </div>
      </aside>

      <main className="p-6 md:p-10">
        {!session.user.emailVerified && (
          <div className="mb-6 flex flex-col gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-200 sm:flex-row sm:items-center sm:justify-between">
            <p>
              Verify your email address (<strong>{session.user.email}</strong>)
              to accept workspace invitations and secure your account.
            </p>

            <ResendVerificationButton
              email={session.user.email}
              callbackURL="/dashboard"
              compact
            />
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
