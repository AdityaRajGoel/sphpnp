import { afterEach, describe, expect, it } from "vitest";
import { printInLight } from "@/lib/print-light";

describe("printing", () => {
  const root = document.createElement("html");
  printInLight(root);
  afterEach(() => root.classList.remove("dark"));
  it("prints a dark page in the light colours and puts the dark ones back", () => {
    root.classList.add("dark");
    window.dispatchEvent(new Event("beforeprint"));
    expect(root.classList.contains("dark")).toBe(false);
    window.dispatchEvent(new Event("afterprint"));
    expect(root.classList.contains("dark")).toBe(true);
  });
  it("leaves a light page light", () => {
    window.dispatchEvent(new Event("beforeprint"));
    window.dispatchEvent(new Event("afterprint"));
    expect(root.classList.contains("dark")).toBe(false);
  });
});
