import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { holdTarget } from "@/lib/scroll-memory";

/** The page's size watcher, fired by hand: jsdom has no layout. */
let grow: () => void = () => {};
class Watcher {
  constructor(callback: () => void) { grow = callback; }
  observe() {}
  disconnect() { grow = () => {}; }
}

const section = (id: string) => {
  const el = document.createElement("section");
  el.id = id;
  const scroll = vi.fn();
  el.scrollIntoView = scroll;
  document.body.append(el);
  return scroll;
};

describe("a link to a section", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal("ResizeObserver", Watcher); });
  afterEach(() => { vi.runOnlyPendingTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); document.body.innerHTML = ""; });

  it("goes there again each time the page above it grows", () => {
    const scroll = section("research");
    holdTarget("research");
    expect(scroll).toHaveBeenCalledTimes(1);
    grow(); grow();
    expect(scroll).toHaveBeenCalledTimes(3);
  });

  it("waits for a section that is not on the page yet", () => {
    holdTarget("rules");
    const scroll = section("rules");
    grow();
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  it("lets go as soon as the visitor scrolls, and after a while on its own", () => {
    const scroll = section("research");
    holdTarget("research");
    window.dispatchEvent(new Event("wheel"));
    grow();
    expect(scroll).toHaveBeenCalledTimes(1);

    holdTarget("research");
    vi.advanceTimersByTime(20_000);
    grow();
    expect(scroll).toHaveBeenCalledTimes(2);
  });

  it("stops when the visitor leaves the page", () => {
    const scroll = section("research");
    holdTarget("research")();
    grow();
    expect(scroll).toHaveBeenCalledTimes(1);
  });
});
