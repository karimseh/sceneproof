import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentSession } from "@/lib/auth-session";

export default async function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await getCurrentSession();
  if (session) {
    redirect("/dashboard");
  }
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
