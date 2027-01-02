import { experimental_copyToClipboard } from "@get-bb/plugin-sdk/app";
import { toast } from "sonner";

export function isProjectFolder(
  sources: readonly { hostId: string; path: string }[],
  hostId: string,
  path: string,
) {
  const normalize = (value: string) => value.replace(/[\\/]+$/, "");
  return sources.some((s) => s.hostId === hostId && normalize(s.path) === normalize(path));
}

export function mountFolder(pane: Element, path: string) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "gp-folder min-w-0 truncate rounded-md px-1.5 py-0.5 text-xs text-muted-foreground cursor-pointer hover:bg-state-hover hover:text-foreground";
  button.style.maxWidth = "16rem";
  const name = path.split(/[\\/]/).filter(Boolean).at(-1);
  button.textContent = name ? "…/" + name : path;
  button.title = "Copy working directory · " + path;
  button.setAttribute("aria-label", button.title);
  button.onclick = async () => {
    if (await experimental_copyToClipboard({ text: path })) toast.success("Path copied");
    else toast.error("Failed to copy path");
  };

  // BB replaces the composer when switching layouts.
  function attach() {
    if (button.isConnected) return;
    pane.querySelector('[data-app-composer] [data-option-display][title^="Project: "]')?.after(button);
  }
  const observer = new MutationObserver(attach);
  observer.observe(pane, { childList: true, subtree: true });
  attach();
  return () => {
    observer.disconnect();
    button.remove();
  };
}
