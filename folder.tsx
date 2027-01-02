import * as Tooltip from "@radix-ui/react-tooltip";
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

export function FolderButton({ path }: { path: string }) {
  const name = path.split(/[\\/]/).filter(Boolean).at(-1);
  const label = "Copy folder path: " + path;
  async function copy() {
    if (await experimental_copyToClipboard({ text: path })) toast.success("Path copied");
    else toast.error("Failed to copy path");
  }

  return (
    <Tooltip.Provider delayDuration={300}>
      <Tooltip.Root>
        <Tooltip.Trigger
          type="button"
          aria-label={label}
          className="gp-folder min-w-0 truncate rounded-md px-1.5 py-0.5 text-xs text-muted-foreground cursor-pointer transition-colors hover:bg-state-hover hover:text-foreground"
          style={{ maxWidth: "16rem" }}
          onClick={copy}
        >
          {name ? "…/" + name : path}
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            side="top"
            sideOffset={4}
            collisionPadding={8}
            data-bb-portaled-overlay=""
            className="z-50 max-w-[min(20rem,var(--radix-tooltip-content-available-width))] overflow-hidden rounded-md bg-primary px-3 py-1.5 text-xs text-primary-foreground break-words animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2"
          >
            {label}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}

export function mountFolder(pane: Element, slot: HTMLElement) {

  // BB replaces the composer when switching layouts.
  function attach() {
    if (slot.isConnected) return;
    pane.querySelector('[data-app-composer] [data-option-display][title^="Project: "]')?.after(slot);
  }
  const observer = new MutationObserver(attach);
  observer.observe(pane, { childList: true, subtree: true });
  attach();
  return () => {
    observer.disconnect();
    slot.remove();
  };
}
