import { useEffect, useEffectEvent, useRef } from "react";
import {
  definePluginApp,
  experimental_Icon as Icon,
  experimental_useEnvironment,
  experimental_useAppPanel,
  type ExperimentalThreadHeaderRowProps,
} from "@get-bb/plugin-sdk/app";
import { watchChat } from "./chat";
import { CommitTab } from "./diff";
import { CommitInfo } from "./info";
import { useCommits } from "./git";
import { openCommit, tab } from "./navigation";
import "./app.css";

function WorkingFolder({ id }: { id: string }) {
  const { environment } = experimental_useEnvironment(id);
  const path = environment?.path;
  if (!path) return null;
  const name = path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;
  return (
    <div className="gp-folder" title={path}>
      <Icon name="Folder" aria-hidden="true" />
      <span dir="auto">{name}</span>
    </div>
  );
}

function ChatLinks({ threadId, environment }: ExperimentalThreadHeaderRowProps) {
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
      {environmentId && <WorkingFolder key={environmentId} id={environmentId} />}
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
