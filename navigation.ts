import type { ExperimentalPanelController } from "@get-bb/plugin-sdk";
import { toast } from "sonner";
import type { Commit } from "./git";

export const tab = { id: "commit", context: { kind: "thread" }, availability: "action" } as const;

// bb keys action tabs by params. Store the selection separately so changing
// revisions updates the same tab, including when it is already mounted.
export const selectionKey = (threadId: string, environmentId: string) =>
  `ideal-git:commit:${threadId}:${environmentId}`;

type Panel = Pick<ExperimentalPanelController, "getTabs" | "selectTab" | "openTab">;

export function openCommit(
  panel: Panel,
  threadId: string,
  environmentId: string,
  commits: readonly Commit[] | undefined,
  sha: string,
) {
  function openStandalone() {
    const key = selectionKey(threadId, environmentId);
    sessionStorage.setItem(key, sha);
    window.dispatchEvent(new Event(key));
    if (!panel.openTab({ tab, title: "Commit diff" })) toast.error("Could not open commit diff");
  }

  const matches = commits?.filter((c) => c.sha.startsWith(sha));
  const info = panel.getTabs().tabs.find((t) => t.detail.kind === "info");
  if (matches?.length !== 1 || !info || !panel.selectTab(info.key)) {
    openStandalone();
    return;
  }

  // Only bb--git can target its fixed Diff tab. Info mounts asynchronously
  // outside the chat pane, so scope the native button to this thread.
  const target = matches[0].sha;
  const observer = new MutationObserver(tryRow);
  const timer = window.setTimeout(() => {
    cancel();
    openStandalone();
  }, 1500);
  function cancel() {
    observer.disconnect();
    window.clearTimeout(timer);
  }
  let expanded = false;
  function tryRow() {
    const anchor = Array.from(document.querySelectorAll<HTMLElement>("[data-gp-info]")).find(
      (el) => el.dataset.gpInfo === threadId,
    );
    const root = anchor?.closest("[data-bb-plugin]")?.parentElement;
    if (!root) return;
    const subject = Array.from(
      root.querySelectorAll<HTMLButtonElement>(".gp-row button[data-gp-commit]"),
    ).find((el) => el.dataset.gpCommit === target);
    if (subject && !subject.disabled) {
      cancel();
      subject.click();
    } else if (!expanded) {
      const more = root.querySelector<HTMLButtonElement>(
        '.gp-commits > li > button[aria-expanded="false"]',
      );
      if (more) {
        expanded = true;
        more.click();
      }
    }
  }
  observer.observe(document.body, { subtree: true, childList: true });
  tryRow();
  return cancel;
}
