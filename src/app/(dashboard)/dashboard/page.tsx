import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getCurrentWorkspaceMembership } from "@/data/workspaces";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default async function DashboardPage() {
  const membership = await getCurrentWorkspaceMembership();

  if (!membership) {
    redirect("/onboarding");
  }

  return (
    <>
      <header>
        <div className="flex items-center gap-3">
          <p className="text-sm text-zinc-400">{membership.workspace.name}</p>

          <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-xs capitalize text-violet-300">
            {membership.role}
          </span>
        </div>

        <h1 className="mt-2 text-3xl font-semibold">Projects</h1>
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
