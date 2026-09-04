import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CreateWorkspaceForm } from "@/components/workspaces/create-workspace-form";
import { getCurrentWorkspaceMembership } from "@/data/workspaces";

export const metadata: Metadata = {
  title: "Create workspace",
};

export default async function OnboardingPage() {
  const membership = await getCurrentWorkspaceMembership();

  if (membership) {
    redirect("/dashboard");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-6 text-zinc-50">
      <section className="w-full max-w-md rounded-2xl border border-white/10 bg-zinc-900 p-8">
        <p className="text-sm font-medium uppercase tracking-widest text-violet-400">
          Welcome to SceneProof
        </p>

        <h1 className="mt-3 text-3xl font-semibold">Create your workspace</h1>

        <p className="mt-3 text-sm leading-6 text-zinc-400">
          Your workspace contains your team, projects, models, and reviews.
        </p>

        <CreateWorkspaceForm />
      </section>
    </main>
  );
}
