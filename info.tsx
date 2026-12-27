import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  experimental_copyToClipboard,
  type ExperimentalThreadInfoProps,
} from "@get-bb/plugin-sdk/app";
import { toast } from "sonner";
import { lineCounts, useCommits, useFiles, type Commit } from "./git";

type Row = { li: HTMLElement; time: HTMLTimeElement; commit: Commit };

// Match by Git's displayed SHA, never by subject or row index. The native list
// reverses the history and mounts the remaining rows only after "more".
export function findRows(root: Element, commits: Commit[]): Row[] {
  const bySha = new Map(commits.map((c) => [c.shortSha, c]));
  const rows: Row[] = [];
  for (const time of root.querySelectorAll<HTMLTimeElement>(
    ':scope > [data-bb-plugin="bb--git"] [data-info-section] li > time',
  )) {
    const commit = bySha.get(time.title.split(" · ", 1)[0]);
    const li = time.parentElement;
    if (commit && li) rows.push({ li, time, commit });
  }
  return rows;
}

const format = new Intl.NumberFormat("en-US");
function CommitRow({ row, environmentId }: { row: Row; environmentId: string }) {
  const { li, time, commit } = row;
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    // Expanding a long branch can mount hundreds of rows at once. Each
    // files read can include patches, so only request rows near the viewport.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "160px" },
    );
    observer.observe(li);
    return () => observer.disconnect();
  }, [li]);
  const { data, error } = useFiles(environmentId, commit.sha, visible);
  const counts = data?.outcome === "available" ? lineCounts(data.shortstat) : null;
  const added = counts?.added;
  const removed = counts?.removed;
  const failed = !!error || (!!data && !counts);

  useLayoutEffect(() => {
    const subject = li.querySelector<HTMLButtonElement>("button[title]");
    const list = li.parentElement;
    if (!subject || !list) return;
    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "gp-sha";
    subject.dataset.gpCommit = commit.sha;
    copy.textContent = commit.shortSha;
    copy.title = "Copy commit SHA · " + commit.sha;
    copy.setAttribute("aria-label", "Copy commit SHA " + commit.shortSha);
    copy.onclick = async () => {
      if (await experimental_copyToClipboard({ text: commit.sha }))
        toast.success("Commit SHA copied");
      else toast.error("Failed to copy commit SHA");
    };
    const plus = document.createElement("span");
    const minus = document.createElement("span");
    plus.className = "gp-added";
    minus.className = "gp-removed";
    list.classList.add("gp-commits");
    li.classList.add("gp-row");
    subject.before(copy);
    time.before(plus, minus);
    return () => {
      delete subject.dataset.gpCommit;
      copy.remove();
      plus.remove();
      minus.remove();
      li.classList.remove("gp-row");
      if (!list.querySelector(".gp-row")) list.classList.remove("gp-commits");
    };
  }, [li, time, commit.sha, commit.shortSha]);

  useLayoutEffect(() => {
    const plus = li.querySelector<HTMLElement>(".gp-added");
    const minus = li.querySelector<HTMLElement>(".gp-removed");
    if (!plus || !minus) return;
    plus.textContent = added === undefined ? "" : "+" + format.format(added);
    minus.textContent = removed === undefined ? (failed ? "!" : "…") : "−" + format.format(removed);
    minus.title = failed ? "Could not read line counts" : "";
  }, [li, time, added, removed, failed]);
  return null;
}

function CommitList({ threadId, environmentId }: { threadId: string; environmentId: string }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const commits = useCommits(environmentId);
  useEffect(() => {
    const root = anchor.current?.closest("[data-bb-plugin]")?.parentElement;
    if (!root || !commits?.length) {
      setRows([]);
      return;
    }
    const sync = () => {
      const next = findRows(root, commits);
      setRows((prev) =>
        prev.length === next.length &&
        next.every(
          ({ time, commit }, i) =>
            time === prev[i].time &&
            commit.sha === prev[i].commit.sha &&
            commit.shortSha === prev[i].commit.shortSha,
        )
          ? prev
          : next,
      );
    };
    const observer = new MutationObserver(sync);
    observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["title"],
    });
    sync();
    return () => observer.disconnect();
  }, [commits]);

  return (
    <>
      <span hidden ref={anchor} data-gp-info={threadId} />
      {rows.map((row) => (
        <CommitRow key={row.commit.sha} row={row} environmentId={environmentId} />
      ))}
    </>
  );
}

export function CommitInfo({ environment, threadId }: ExperimentalThreadInfoProps) {
  return environment ? (
    <CommitList key={environment.id} threadId={threadId} environmentId={environment.id} />
  ) : null;
}
