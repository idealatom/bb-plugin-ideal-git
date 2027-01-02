import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  definePluginApp,
  useSdk,
  experimental_useEnvironment,
  experimental_useAppPanel,
  type ExperimentalThreadHeaderRowProps,
} from "@get-bb/plugin-sdk/app";
import { watchChat } from "./chat";
import { FolderButton, isProjectFolder, mountFolder } from "./folder";
import { CommitTab } from "./diff";
import { CommitInfo } from "./info";
import { useCommits } from "./git";
import { openCommit, tab } from "./navigation";
import "./app.css";

function WorkingFolder({ id, projectId }: { id: string; projectId: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const sdk = useSdk();
  const [slot] = useState(() => {
    const node = document.createElement("span");
    node.style.display = "contents";
    return node;
  });
  const { environment } = experimental_useEnvironment(id);
  const path = environment?.path;
  const hostId = environment?.hostId;
  useEffect(() => {
    const pane = ref.current?.closest("[data-split-pane-id]");
    if (!pane || !path || !hostId) return;
    const controller = new AbortController();
    const { signal } = controller;
    let remove: (() => void) | undefined;
    sdk.projects.get({ projectId, signal }).then(({ sources }) => {
      if (signal.aborted || isProjectFolder(sources, hostId, path)) return;
      remove = mountFolder(pane, slot);
    }).catch((error) => {
      if (!signal.aborted) console.error("Ideal Git: cannot read project folders", error);
    });
    return () => {
      controller.abort();
      remove?.();
    };
  }, [sdk, projectId, hostId, path, slot]);
  return <>
    <span hidden ref={ref} />
    {path && createPortal(<FolderButton path={path} />, slot)}
  </>;
}

function ChatLinks({ threadId, projectId, environment }: ExperimentalThreadHeaderRowProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const panel = experimental_useAppPanel();
  const environmentId = environment?.id;
  const commits = useCommits(environmentId);
  const navigate = useEffectEvent((sha: string) => {
    if (environmentId) return openCommit(panel, threadId, environmentId, commits, sha);
  });
  useEffect(() => {
    const pane = ref.current?.closest("[data-split-pane-id]");
    if (!pane || !environmentId) return;
    let cancel: (() => void) | undefined;
    const stop = watchChat(pane, (sha) => {
      cancel?.();
      cancel = navigate(sha);
    });
    return () => {
      cancel?.();
      stop();
    };
  }, [threadId, environmentId]);
  return (
    <>
      <span hidden ref={ref} data-gp-chat="" />
      {environmentId && <WorkingFolder key={environmentId} id={environmentId} projectId={projectId} />}
    </>
  );
}

export default definePluginApp((app) => {
  // Chat highlights and the built-in Git tab live outside our plugin root.
  app.contentScripts.register({
    id: "hash-style",
    mount() {
      const style = document.createElement("style");
      style.textContent = `
        ::highlight(gp-commit) { text-decoration: underline; }
        /* Both Git tabs use light-dark() inside the diff renderer's shadow root. */
        :is([data-bb-plugin="bb--git"], .gp-diff) diffs-container {
          color-scheme: inherit;
        }
      `;
      document.head.append(style);
      return () => style.remove();
    },
  });
  app.slots.experimental_threadInfoSection({
    id: "commit-metadata",
    group: "git",
    component: CommitInfo,
  });
  app.slots.experimental_threadHeaderRow({ id: "commit-links", component: ChatLinks });
  app.slots.experimental_tab({
    ...tab,
    title: "Commit diff",
    icon: "GitBranch",
    layout: "flush",
    component: CommitTab,
  });
});
