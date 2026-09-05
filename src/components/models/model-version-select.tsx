"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

type ModelVersionOption = {
  id: string;
  version: number;
  originalFilename: string;
};

type ModelVersionSelectProps = {
  versions: ModelVersionOption[];
};

export function ModelVersionSelect({ versions }: ModelVersionSelectProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const selectedVersionId = searchParams.get("version") ?? "";
  const latestVersion = versions[0];

  function handleVersionChange(versionId: string) {
    if (versionId === selectedVersionId) {
      return;
    }

    const params = new URLSearchParams(searchParams.toString());
    if (versionId === "") {
      params.delete("version");
    } else {
      params.set("version", versionId);
    }
    const queryString = params.toString();
    const href = queryString ? `${pathname}?${queryString}` : pathname;

    startTransition(() => {
      router.push(href, { scroll: false });
    });
  }

  if (!latestVersion) {
    return null;
  }

  return (
    <div className="mt-6 w-full sm:max-w-sm">
      <label
        htmlFor="model-version"
        className="block text-sm font-medium text-zinc-300"
      >
        Viewing version
      </label>
      <select
        id="model-version"
        value={selectedVersionId}
        onChange={(event) => handleVersionChange(event.currentTarget.value)}
        disabled={isPending}
        aria-describedby="version-navigation-status"
        className="mt-2 block w-full min-w-0 rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-sm text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-400 disabled:cursor-wait disabled:opacity-60"
      >
        <option value="">Latest version (v{latestVersion.version})</option>

        {versions.map((version) => (
          <option key={version.id} value={version.id}>
            v{version.version} — {version.originalFilename}
          </option>
        ))}
      </select>

      <p
        id="version-navigation-status"
        role="status"
        className="mt-1 min-h-5 text-xs text-zinc-400"
      >
        {isPending ? "Switching version..." : ""}
      </p>
    </div>
  );
}
