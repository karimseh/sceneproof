import Link from "next/link";

import { SignOutButton } from "@/components/auth/sign-out-button";
import { requireSession } from "@/lib/auth-session";
import { WorkspaceSwitcher } from "@/components/workspaces/workspace-switcher";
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
          <WorkspaceSwitcher
            key={membership.workspaceId}
            activeWorkspaceId={membership.workspaceId}
            workspaces={memberships.map(({ workspace }) => ({
              id: workspace.id,
              name: workspace.name,
            }))}
          />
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
        </nav>

        <div className="mt-8 border-t border-white/10 pt-5 md:mt-auto">
          <p className="truncate text-sm font-medium">{session.user.name}</p>

          <p className="mt-1 truncate text-xs text-zinc-500">
            {session.user.email}
          </p>

          <SignOutButton />
        </div>
      </aside>

      <main className="p-6 md:p-10">{children}</main>
    </div>
  );
}
