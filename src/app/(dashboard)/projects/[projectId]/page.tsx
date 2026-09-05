import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getProjectForCurrentWorkspace } from "@/data/projects";
import { getCurrentWorkspaceMembership } from "@/data/workspaces";
import { ProjectReview } from "@/components/reviews/project-review";
import {
  getReadyModelForCurrentWorkspace,
  getReadyModelVersionsForCurrentWorkspace,
} from "@/data/models";
import { getAnnotationsForModelVersion } from "@/data/annotations";
import { ModelVersionSelect } from "@/components/models/model-version-select";

type ProjectPageProps = {
  params: Promise<{
    projectId: string;
  }>;
  searchParams: Promise<{
    version?: string | string[];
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

export default async function ProjectPage({
  params,
  searchParams,
}: ProjectPageProps) {
  const [{ projectId }, query] = await Promise.all([params, searchParams]);
  const requestedVersionId = query.version;
  if (Array.isArray(requestedVersionId)) {
    notFound();
  }

  const [project, membership, selectedModel, versions] = await Promise.all([
    getProjectForCurrentWorkspace(projectId),
    getCurrentWorkspaceMembership(),
    getReadyModelForCurrentWorkspace(projectId, requestedVersionId),
    getReadyModelVersionsForCurrentWorkspace(projectId),
  ]);

  if (!project) {
    notFound();
  }
  if (requestedVersionId !== undefined && !selectedModel) {
    notFound();
  }

  const modelAnnotations = selectedModel
    ? await getAnnotationsForModelVersion(selectedModel.id)
    : [];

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
      <ModelVersionSelect versions={versions} />
      <ProjectReview
        key={selectedModel?.id ?? project.id}
        projectId={project.id}
        model={
          selectedModel
            ? {
                id: selectedModel.id,
                downloadUrl: selectedModel.downloadUrl,
                originalFilename: selectedModel.originalFilename,
                version: selectedModel.version,
              }
            : null
        }
        annotations={modelAnnotations}
        canAnnotate={Boolean(membership && membership.role !== "viewer")}
      />
    </>
  );
}
