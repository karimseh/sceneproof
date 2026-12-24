import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";

import { CreateProjectDialog } from "@/components/projects/create-project-dialog";
import { getCurrentWorkspaceProjects } from "@/data/projects";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default async function DashboardPage() {
  const data = await getCurrentWorkspaceProjects();

  if (!data) {
    redirect("/onboarding");
  }

  const { membership, projects } = data;
  const canCreateProject = membership.role !== "viewer";

  return (
    <>
      <header className="flex items-end justify-between gap-6">
        <div>
          <div className="flex items-center gap-3">
            <p className="text-sm text-zinc-400">{membership.workspace.name}</p>

            <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-xs capitalize text-violet-300">
              {membership.role}
            </span>
          </div>

          <h1 className="mt-2 text-3xl font-semibold">Projects</h1>
        </div>

        {canCreateProject && <CreateProjectDialog />}
      </header>

      {projects.length === 0 ? (
        <section className="mt-10 rounded-2xl border border-dashed border-white/15 px-6 py-20 text-center">
          <h2 className="text-lg font-medium">No projects yet</h2>

          <p className="mt-2 text-sm text-zinc-400">
            Create your first project to start reviewing a 3D model.
          </p>
        </section>
      ) : (
        <section className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => (
            <article key={project.id}>
              <Link
                href={`/projects/${project.id}`}
                className="block rounded-xl border border-white/10 bg-zinc-900 p-5 transition hover:border-violet-400/50 hover:bg-zinc-800"
              >
                <div className="flex items-start justify-between gap-4">
                  <h2 className="font-medium">{project.name}</h2>

                  <span className="rounded-full bg-white/5 px-2 py-1 text-xs capitalize text-zinc-400">
                    {project.status === "rejected"
                      ? "Changes requested"
                      : project.status.replace("_", " ")}
                  </span>
                </div>

                <p className="mt-3 line-clamp-2 text-sm text-zinc-400">
                  {project.description || "No description"}
                </p>

                <time
                  dateTime={project.createdAt.toISOString()}
                  className="mt-5 block text-xs text-zinc-500"
                >
                  Created{" "}
                  {project.createdAt.toLocaleDateString("en-US", {
                    dateStyle: "medium",
                  })}
                </time>
              </Link>
            </article>
          ))}
        </section>
      )}
    </>
  );
}
