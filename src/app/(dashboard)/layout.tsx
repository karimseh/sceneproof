import Link from "next/link";

import { SignOutButton } from "@/components/auth/sign-out-button";
import { requireSession } from "@/lib/auth-session";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await requireSession();
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50 md:grid md:grid-cols-[240px_1fr]">
      <aside className="flex flex-col border-b border-white/10 p-6 md:border-r md:border-b-0">
        <Link href="/" className="text-lg font-semibold">
          SceneProof
        </Link>

        <nav className="mt-8">
          <Link
            href="/dashboard"
            className="block rounded-lg bg-white/10 px-3 py-2 text-sm"
          >
            Projects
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
