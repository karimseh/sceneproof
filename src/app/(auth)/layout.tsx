import Link from "next/link";

export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <main className="flex min-h-screen flex-col bg-zinc-950 px-6 text-zinc-50">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center">
        <Link href="/" className="text-lg font-semibold">
          SceneProof
        </Link>
      </header>

      <div className="flex flex-1 items-center justify-center py-12">
        {children}
      </div>
    </main>
  );
}
