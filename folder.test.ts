import { expect, it, vi } from "vitest";
import { experimental_copyToClipboard } from "@get-bb/plugin-sdk/app";
import { isProjectFolder, mountFolder } from "./folder";

vi.mock("@get-bb/plugin-sdk/app", () => ({
  experimental_copyToClipboard: vi.fn().mockResolvedValue(true),
}));

it("hides only the project root on the same machine", () => {
  const sources = [{ hostId: "mac", path: "/projects/BB" }];
  expect(isProjectFolder(sources, "mac", "/projects/BB/")).toBe(true);
  expect(isProjectFolder(sources, "mac", "/other/BB")).toBe(false);
  expect(isProjectFolder(sources, "remote", "/projects/BB")).toBe(false);
});

it("puts the folder after the project and copies the absolute path", async () => {
  const pane = document.createElement("div");
  pane.innerHTML = `<div data-app-composer><div data-option-display title="Project: BB">BB</div><button>main</button></div>`;
  document.body.append(pane);
  const remove = mountFolder(pane, "/projects/plugin");
  try {
    const folder = pane.querySelector<HTMLButtonElement>("[data-option-display] + button")!;
    expect(folder.textContent).toBe("…/plugin");
    folder.click();
    expect(experimental_copyToClipboard).toHaveBeenCalledWith({ text: "/projects/plugin" });
    folder.remove();
    await Promise.resolve();
    expect(pane.querySelector(".gp-folder")).toBe(folder);
  } finally {
    remove();
    pane.remove();
  }
  expect(pane.querySelector(".gp-folder")).toBeNull();
});
