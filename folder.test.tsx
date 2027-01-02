import { expect, it, vi } from "vitest";
import { experimental_copyToClipboard } from "@get-bb/plugin-sdk/app";
import { render, fireEvent } from "@testing-library/react";
import { FolderButton, isProjectFolder, mountFolder } from "./folder";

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
  const slot = document.createElement("span");
  const remove = mountFolder(pane, slot);
  const view = render(<FolderButton path="/projects/plugin" />, { container: slot });
  try {
    const folder = pane.querySelector<HTMLButtonElement>("[data-option-display] + span button")!;
    expect(folder.textContent).toBe("…/plugin");
    expect(folder.title).toBe("");
    expect(folder.getAttribute("aria-label")).toBe("Copy folder path: /projects/plugin");
    fireEvent.click(folder);
    expect(experimental_copyToClipboard).toHaveBeenCalledWith({ text: "/projects/plugin" });
    slot.remove();
    await Promise.resolve();
    expect(pane.querySelector(".gp-folder")).toBe(folder);
  } finally {
    view.unmount();
    remove();
    pane.remove();
  }
  expect(pane.querySelector(".gp-folder")).toBeNull();
});
