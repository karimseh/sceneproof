import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { ModelVersionSelect } from "@/components/models/model-version-select";
import { ProjectActionsMenu } from "@/components/projects/project-actions-menu";
import { ProjectStatusControls } from "@/components/projects/project-status-controls";
import { ProjectReview } from "@/components/reviews/project-review";
import { getAnnotationsForModelVersion } from "@/data/annotations";
import {
  getReadyModelForCurrentWorkspace,
  getReadyModelVersionsForCurrentWorkspace,
} from "@/data/models";
import { getProjectForCurrentWorkspace } from "@/data/projects";
import { getCurrentWorkspaceMembership } from "@/data/workspaces";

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

  if (!membership) {
    redirect("/onboarding");
  }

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

      <header className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold">{project.name}</h1>

          <div className="mt-3">
            <ProjectStatusControls
              projectId={project.id}
              status={project.status}
              role={membership.role}
            />
          </div>

          <p className="mt-3 max-w-2xl text-sm leading-6 text-zinc-400">
            {project.description || "No project description."}
          </p>
        </div>

        <ProjectActionsMenu
          key={`${project.id}-${project.updatedAt.toISOString()}`}
          projectId={project.id}
          projectName={project.name}
          projectDescription={project.description}
          role={membership.role}
        />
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
        currentUserId={membership.userId}
        role={membership.role}
      />
    </>
  );
}
