import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getProjectForCurrentWorkspace } from "@/data/projects";
import { getCurrentWorkspaceMembership } from "@/data/workspaces";
import { ModelUpload } from "@/components/models/model-upload";

type ProjectPageProps = {
  params: Promise<{
    projectId: string;
  }>;
};

export async function generateMetadata({
  params,
}: ProjectPageProps): Promise<Metadata> {
  const { projectId } = await params;
  const project = await getProjectForCurrentWorkspace(projectId);

  return {
    title: project?.name || "Project not found",
  };
}

export default async function ProjectPage({ params }: ProjectPageProps) {
  const { projectId } = await params;
  const [project, membership] = await Promise.all([
    getProjectForCurrentWorkspace(projectId),
    getCurrentWorkspaceMembership(),
  ]);

  if (!project) {
    notFound();
  }

  return (
    <>
      <Link
        href="/dashboard"
        className="text-sm text-zinc-400 hover:text-white"
      >
        ← Back to projects
      </Link>

      <header className="mt-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-semibold">{project.name}</h1>

          <span className="rounded-full bg-white/5 px-2.5 py-1 text-xs capitalize text-zinc-400">
            {project.status.replace("_", " ")}
          </span>
        </div>

        <p className="mt-3 max-w-2xl text-sm leading-6 text-zinc-400">
          {project.description || "No project description."}
        </p>
      </header>

      <div className="mt-10 grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="flex aspect-video items-center justify-center rounded-2xl border border-white/10 bg-black">
          <div className="text-center">
            <p className="font-medium">3D viewer</p>
            <p className="mt-2 text-sm text-zinc-500">
              The uploaded model will appear here.
            </p>

            {membership?.role !== "viewer" && (
              <ModelUpload projectId={project.id} />
            )}
          </div>
        </section>

        <aside className="rounded-2xl border border-white/10 bg-zinc-900 p-5">
          <h2 className="font-medium">Review activity</h2>

          <p className="mt-3 text-sm leading-6 text-zinc-400">
            Comments, annotations, and approval history will appear here.
          </p>
        </aside>
      </div>
    </>
  );
}
