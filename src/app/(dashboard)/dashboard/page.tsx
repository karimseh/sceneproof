import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default function DashboardPage() {
  return (
    <>
      <header>
        <p className="text-sm text-zinc-500">Workspace</p>
        <h1 className="mt-1 text-3xl font-semibold">Projects</h1>
      </header>

      <section className="mt-10 rounded-2xl border border-dashed border-white/15 px-6 py-20 text-center">
        <h2 className="text-lg font-medium">No projects yet</h2>
        <p className="mt-2 text-sm text-zinc-400">
          Your first 3D review project will appear here.
        </p>
      </section>
    </>
  );
}
