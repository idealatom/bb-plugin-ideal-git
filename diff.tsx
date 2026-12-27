import { useState, useSyncExternalStore, type ReactNode } from "react";
import {
  experimental_Diff as Diff,
  experimental_useRpcKeyedQuery,
  type ExperimentalThreadActionTabProps,
} from "@get-bb/plugin-sdk/app";
import { git, shaPattern, useFiles, type FileEntry } from "./git";
import { selectionKey } from "./navigation";

type Revision = { environmentId: string; sha: string };
type Patch = { patch: string; truncated: boolean };

function FileDiff({ path, patch }: { path: string; patch: Patch }) {
  if (patch.truncated) return <p>Patch exceeds the Git preview limit.</p>;
  return <Diff path={path} patch={patch.patch} view="unified" />;
}

function ReadPatch({ environmentId, sha, file }: Revision & { file: FileEntry }) {
  // bb--git gitPatchKey includes the exact revision returned by files.
  const key = JSON.stringify([
    environmentId,
    { type: "commit", sha },
    false,
    file.path,
    file.revision,
  ]);
  const { data, error } = experimental_useRpcKeyedQuery({
    contract: git,
    pluginId: "bb--git",
    method: "patches",
    keys: [key],
  });
  const result = data?.[key];
  if (error || (result && result.outcome !== "available")) return <p>Could not load this patch.</p>;
  if (!result) return <p>Loading patch…</p>;
  return <FileDiff path={file.path} patch={result.patch} />;
}

function FileSection({
  file,
  expanded,
  children,
}: {
  file: FileEntry;
  expanded: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(expanded);
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span>{file.path}</span>
        <span className="gp-added">+{file.additions}</span>
        <span className="gp-removed">−{file.deletions}</span>
      </summary>
      {open && children}
    </details>
  );
}

function CommitDiff({ environmentId, sha }: Revision) {
  const { data, error } = useFiles(environmentId, sha);
  if (error)
    return (
      <p>
        Cannot open {sha} in this checkout. {error.message}
      </p>
    );
  if (!data) return <p>Loading commit…</p>;
  if (data.outcome !== "available")
    return <p>{data.outcome === "unavailable" ? data.failure.message : data.message}</p>;
  return (
    <>
      <div className="gp-summary">
        <code>{sha}</code>
        {data.shortstat || "No changed files"}
      </div>
      {data.truncated && <p>Git returned a partial file list.</p>}
      {data.files.map((file) => {
        const initial = data.initialPatches.find((p) => p.path === file.path);
        return (
          <FileSection key={file.path} file={file} expanded={data.files.length <= 10}>
            {file.binary ? (
              <p>Binary file</p>
            ) : initial ? (
              <FileDiff path={file.path} patch={initial} />
            ) : (
              <ReadPatch file={file} environmentId={environmentId} sha={sha} />
            )}
          </FileSection>
        );
      })}
    </>
  );
}

export function CommitTab({ environment, threadId, params }: ExperimentalThreadActionTabProps) {
  const key = selectionKey(threadId, environment?.id ?? "");
  const selected = useSyncExternalStore(
    (notify) => {
      window.addEventListener(key, notify);
      return () => window.removeEventListener(key, notify);
    },
    () => sessionStorage.getItem(key),
  );
  // Tabs opened by earlier versions carry a pinned SHA in their params.
  const sha = params ?? selected;
  const valid = typeof sha === "string" && shaPattern.test(sha);
  return (
    <div key={valid ? key + sha : key} className="gp-diff">
      {environment && valid ? (
        <CommitDiff environmentId={environment.id} sha={sha} />
      ) : (
        <p>Click a commit hash in a Git thread to open its diff.</p>
      )}
    </div>
  );
}
