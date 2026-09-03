import Link from "next/link";

export default function MarketingLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="flex min-h-screen flex-col bg-zinc-950 text-zinc-50">
      <header className="border-b border-white/10">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Link href="/" className="text-lg font-semibold">
            SceneProof
          </Link>
          <nav className="flex items-center gap-6 text-sm text-zinc-300">
            <Link href="/pricing" className="hover:text-white">
              Pricing
            </Link>
            <Link
              href="/dashboard"
              className="rounded-lg bg-white px-4 py-2 font-medium text-zinc-950"
            >
              Dashboard
            </Link>
          </nav>
        </div>
      </header>
      <main className="flex-1">{children}</main>

      <footer className="border-t border-white/10 px-6 py-6 text-center text-sm text-zinc-500">
        SceneProof — collaborative 3D review
      </footer>
    </div>
  );
}
