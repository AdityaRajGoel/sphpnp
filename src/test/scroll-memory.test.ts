import { beforeEach, describe, expect, it } from "vitest";
import { pruneOffsets, saveScroll, savedScroll } from "@/lib/scroll-memory";
import { markUpdatePending, takePendingUpdate } from "@/lib/sw-update";
import { scrollMemoryKey } from "@/hooks/useScrollToHash";

describe("scroll memory", () => {
  beforeEach(() => sessionStorage.clear());

  it("remembers the offset per history entry", () => {
    saveScroll("a", 1200.4, 5000);
    saveScroll("b", 300, 900);
    expect(savedScroll("a")).toEqual({ y: 1200, h: 5000 });
    expect(savedScroll("b")).toEqual({ y: 300, h: 900 });
    expect(savedScroll("missing")).toBeNull();
  });

  it("keys a fresh load by its path, so pages never share an offset", () => {
    expect(scrollMemoryKey("default", "/learn")).not.toBe(scrollMemoryKey("default", "/about"));
    expect(scrollMemoryKey("x1", "/screener")).toBe("x1:/screener");
  });

  it("treats the top of the page as nothing to restore", () => {
    saveScroll("a", 0);
    expect(savedScroll("a")).toBeNull();
  });

  it("keeps only the most recent entries, re-saving moves an entry to newest", () => {
    const offsets = Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`k${i}`, { y: i + 1, h: 100 }]));
    expect(Object.keys(pruneOffsets(offsets, 3))).toEqual(["k2", "k3", "k4"]);
    for (let i = 0; i < 55; i++) saveScroll(`k${i}`, 10);
    saveScroll("k0", 99); // k0 was pruned; saving again makes it newest
    expect(savedScroll("k0")?.y).toBe(99);
    expect(savedScroll("k5")).toBeNull();
  });

  it("survives corrupt storage", () => {
    sessionStorage.setItem("sphpnp:scroll", "{not json");
    expect(savedScroll("a")).toBeNull();
    saveScroll("a", 50);
    expect(savedScroll("a")?.y).toBe(50);
  });
});

describe("deferred release update", () => {
  it("is taken once", () => {
    expect(takePendingUpdate()).toBe(false);
    markUpdatePending();
    expect(takePendingUpdate()).toBe(true);
    expect(takePendingUpdate()).toBe(false);
  });
});
