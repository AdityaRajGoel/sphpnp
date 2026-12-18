import { describe, expect, it, vi } from "vitest";
import { canRunAmbientMotion, canRunRichMotion, canSmoothScroll } from "@/lib/device-capabilities";
import type { DeviceSignals } from "@/lib/device-capabilities";
import { onSmoothScroll, setSmoothScrollSource } from "@/lib/smooth-scroll";

const capable: DeviceSignals = { reducedMotion: false, saveData: false, slowConnection: false, lowMemory: false, finePointer: true };

describe("device capabilities", () => {
  it("allows rich motion and smooth scrolling on a capable desktop", () => {
    expect(canRunRichMotion(capable)).toBe(true);
    expect(canSmoothScroll(capable)).toBe(true);
  });

  it.each([
    ["reduced motion", { reducedMotion: true }],
    ["Data Saver", { saveData: true }],
    ["a slow connection", { slowConnection: true }],
    ["a low-memory device", { lowMemory: true }],
  ])("turns both off for %s", (_label, change) => {
    const signals = { ...capable, ...change };
    expect(canRunRichMotion(signals)).toBe(false);
    expect(canSmoothScroll(signals)).toBe(false);
  });

  it("keeps native scrolling on touch screens but still allows scroll-driven graphics", () => {
    const touch = { ...capable, finePointer: false };
    expect(canSmoothScroll(touch)).toBe(false);
    expect(canRunRichMotion(touch)).toBe(true);
  });
});

describe("ambient background motion", () => {
  it("runs only on a wide screen with a mouse, where rich motion is allowed", () => {
    expect(canRunAmbientMotion(capable, 1440)).toBe(true);
    expect(canRunAmbientMotion(capable, 820)).toBe(false);
    expect(canRunAmbientMotion({ ...capable, finePointer: false }, 1440)).toBe(false);
    expect(canRunAmbientMotion({ ...capable, lowMemory: true }, 1440)).toBe(false);
    expect(canRunAmbientMotion({ ...capable, reducedMotion: true }, 1440)).toBe(false);
  });
});

describe("smooth-scroll bridge", () => {
  function fakeLenis() {
    const handlers = new Set<() => void>();
    return {
      on: (_event: "scroll", fn: () => void) => { handlers.add(fn); return () => handlers.delete(fn); },
      emit: () => handlers.forEach((fn) => fn()),
      count: () => handlers.size,
    };
  }

  it("forwards Lenis scroll frames to listeners added before or after Lenis starts, and detaches cleanly", () => {
    const early = vi.fn();
    const offEarly = onSmoothScroll(early);
    const lenis = fakeLenis();
    setSmoothScrollSource(lenis);
    const late = vi.fn();
    const offLate = onSmoothScroll(late);

    lenis.emit();
    expect(early).toHaveBeenCalledTimes(1);
    expect(late).toHaveBeenCalledTimes(1);

    offLate();
    setSmoothScrollSource(null);
    expect(lenis.count()).toBe(0);
    offEarly();
  });
});
