import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { renderSlot } from "@get-bb/plugin-sdk/testing/app";
import { hashRanges } from "./chat";
import { lineCounts } from "./git";
import { CommitInfo } from "./info";
import { CommitTab } from "./diff";
import { openCommit, tab } from "./navigation";

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("recognizes short and full hashes without changing markdown or linking code blocks", () => {
  const root = document.createElement("div");
  const full = "a".repeat(40);
  root.innerHTML = `Fixed in a41cb37 and ${full}. <code>ABC1234</code>
    <a href="/abc">abc0123</a> <pre><code>abc0123</code></pre>
    <button>abc0123</button> <code>git show abc0123</code>
    #abc0123 12345678 123abc /abc0123/ some_abc0123 abc0123-def0-1234`;
  const original = root.innerHTML;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const found: string[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n instanceof Text) found.push(...hashRanges(n).map(String));
  }
  expect(found).toEqual(["a41cb37", full, "ABC1234"]);
  expect(root.innerHTML).toBe(original);
});

it.each([
  ["", 0, 0],
  ["1 file changed\n", 0, 0],
  [" 2 files changed, 125 insertions(+)\n", 125, 0],
  ["1 file changed, 1 deletion(-)", 0, 1],
  ["2 files changed, 1 insertion(+), 20 deletions(-)", 1, 20],
] as const)("reads complete Git totals for %s", (stat, added, removed) => {
  expect(lineCounts(stat)).toEqual({ added, removed });
});

it("does not misreport an unknown stat format as zero", () => {
  expect(lineCounts("invalid")).toBeNull();
});

const context = { threadId: "thread", projectId: "project", environment: { id: "repo" } };
const commit = { sha: "a41cb37".padEnd(40, "0"), shortSha: "a41cb37" };

function makePanel() {
  const info = {
    key: "info-key",
    title: "Info",
    closable: false,
    status: null,
    detail: { kind: "info" as const },
  };
  return {
    getTabs: () => ({ open: false, tabs: [info], selectedKey: null }),
    selectTab: vi.fn(() => true),
    openTab: vi.fn(() => true),
  };
}

it("decorates the existing Git rows, copies the full SHA and restores them on unmount", async () => {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {}
      observe() {
        this.callback([{ isIntersecting: true }]);
      }
      disconnect() {}
    },
  );
  const original = vi.fn();
  function Fixture() {
    return (
      <>
        <div data-bb-plugin="bb--git">
          <section data-info-section="">
            <ul>
              <li>
                <span>
                  <button type="button" title="Fix" onClick={original}>
                    Fix
                  </button>
                </span>
                <time title="a41cb37 · Example · date">5m</time>
              </li>
            </ul>
            <span>Files changed · 2</span>
          </section>
        </div>
        <div data-bb-plugin="ideal-git">
          <CommitInfo {...context} />
        </div>
      </>
    );
  }
  const slot = renderSlot(
    { component: Fixture },
    {},
    {
      rpc: {
        status: () => ({
          repo: { outcome: "available", workspace: { mergeBase: { commits: [commit] } } },
        }),
        files: () => ({
          outcome: "available",
          files: [],
          initialPatches: [],
          truncated: true,
          shortstat: "3 files changed, 9 insertions(+), 1 deletion(-)\n",
        }),
      },
    },
  );
  const row = slot.container.querySelector("li")!;
  await waitFor(() => expect(row.textContent).toContain("+9−1"));
  fireEvent.click(slot.getByText("a41cb37"));
  expect(slot.inspection.experimental_clipboardWrites).toEqual([{ text: commit.sha }]);
  expect(original).not.toHaveBeenCalled();
  fireEvent.click(slot.getByText("Fix"));
  expect(original).toHaveBeenCalledOnce();
  const panel = makePanel();
  openCommit(panel, "thread", "repo", [commit], commit.shortSha);
  expect(panel.selectTab).toHaveBeenCalledWith("info-key");
  expect(original).toHaveBeenCalledTimes(2);
  expect(panel.openTab).not.toHaveBeenCalled();
  expect(slot.inspection.experimental_clipboardWrites).toHaveLength(1);
  expect(slot.container.querySelectorAll("section")).toHaveLength(1);
  expect(slot.getByText("Files changed · 2")).toBeTruthy();
  slot.unmount();
  expect(row.textContent).toBe("Fix5m");
});

it("waits for Info and expands only the requested thread's commit list", async () => {
  const panel = makePanel();
  const open = vi.fn();
  const other = vi.fn();
  const cancel = openCommit(panel, "thread", "repo", [commit], commit.sha);
  const root = document.createElement("div");
  try {
    for (const thread of ["other", "thread"]) {
      const group = document.createElement("section");
      group.innerHTML = `<div data-bb-plugin="bb--git"><ul class="gp-commits">
        <li><button aria-expanded="false">3 more</button></li></ul></div>
        <div data-bb-plugin="ideal-git"><span data-gp-info="${thread}"></span></div>`;
      const more = group.querySelector("button")!;
      more.onclick =
        thread === "other"
          ? other
          : () => {
              const row = more.parentElement!;
              row.className = "gp-row";
              row.innerHTML = `<button data-gp-commit="${commit.sha}">Fix</button>`;
              row.querySelector("button")!.onclick = open;
            };
      root.append(group);
    }
    document.body.append(root);
    await waitFor(() => expect(open).toHaveBeenCalledOnce());
    expect(other).not.toHaveBeenCalled();
    expect(panel.openTab).not.toHaveBeenCalled();
  } finally {
    cancel?.();
    root.remove();
  }
});

it("cancels stale clicks and reuses a single tab if Info never mounts", () => {
  vi.useFakeTimers();
  const panel = makePanel();
  const cancel = openCommit(panel, "thread", "repo", [commit], commit.shortSha);
  cancel?.();
  openCommit(panel, "thread", "repo", [commit], commit.sha);
  vi.runAllTimers();
  expect(panel.openTab).toHaveBeenCalledOnce();
  expect(panel.openTab).toHaveBeenCalledWith({ tab, title: "Commit diff" });
});

it("updates the same mounted tab for different revisions outside Info", async () => {
  const panel = makePanel();
  openCommit(panel, "thread", "repo", [], "acdb123");
  const slot = renderSlot(
    { component: CommitTab },
    { ...context, params: null },
    {
      rpc: {
        files: () => ({
          outcome: "available",
          files: [],
          initialPatches: [],
          shortstat: "",
          truncated: false,
        }),
      },
    },
  );
  await waitFor(() => expect(slot.getByText("acdb123")).toBeTruthy());
  act(() => {
    openCommit(panel, "thread", "repo", [], "df51101");
  });
  await waitFor(() => expect(slot.getByText("df51101")).toBeTruthy());
  expect(slot.queryByText("acdb123")).toBeNull();
  expect(panel.openTab.mock.calls).toEqual([
    [{ tab, title: "Commit diff" }],
    [{ tab, title: "Commit diff" }],
  ]);
  expect(panel.selectTab).not.toHaveBeenCalled();
  slot.unmount();
});

it("never requests an arbitrary revision from persisted tab params", () => {
  const slot = renderSlot({ component: CommitTab }, { ...context, params: "HEAD~2" });
  expect(slot.getByText(/Click a commit hash/)).toBeTruthy();
  expect(slot.inspection.rpcCalls).toHaveLength(0);
});
