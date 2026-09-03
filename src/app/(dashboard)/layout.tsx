import Link from "next/link";

export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50 md:grid md:grid-cols-[240px_1fr]">
      <aside className="border-b border-white/10 p-6 md:border-r md:border-b-0">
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
      </aside>

      <main className="p-6 md:p-10">{children}</main>
    </div>
  );
}
