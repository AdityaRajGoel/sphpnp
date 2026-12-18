/**
 * What this device can comfortably do, read once from the browser. Extras that
 * cost frames or bytes (smooth scrolling, scroll-scrubbed graphics) check these
 * first, so a budget phone, a Data Saver visitor or a slow connection gets the
 * plain, fast page and nothing breaks where an API is missing (older Safari has
 * no navigator.connection or deviceMemory; both read as "fine").
 */

/** Below this many GB of RAM (Chrome rounds to 0.25, 0.5, 1, 2, 4, 8) extras stay off. */
const LOW_MEMORY_GB = 4;
const SLOW_CONNECTIONS = new Set(["slow-2g", "2g", "3g"]);

type NavigatorHints = Navigator & {
  deviceMemory?: number;
  connection?: { saveData?: boolean; effectiveType?: string };
};

export interface DeviceSignals {
  reducedMotion: boolean;
  saveData: boolean;
  slowConnection: boolean;
  lowMemory: boolean;
  /** A mouse or trackpad, not a finger: smooth wheel scrolling only makes sense here. */
  finePointer: boolean;
}

function matches(query: string): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches;
}

export function readDeviceSignals(): DeviceSignals {
  const nav = (typeof navigator === "undefined" ? {} : navigator) as NavigatorHints;
  return {
    reducedMotion: matches("(prefers-reduced-motion: reduce)"),
    saveData: Boolean(nav.connection?.saveData),
    slowConnection: SLOW_CONNECTIONS.has(nav.connection?.effectiveType ?? ""),
    lowMemory: typeof nav.deviceMemory === "number" && nav.deviceMemory < LOW_MEMORY_GB,
    finePointer: matches("(hover: hover) and (pointer: fine)"),
  };
}

/** Decorative motion beyond the basics: off for reduced motion, Data Saver, slow links and low-memory devices. */
export function canRunRichMotion(s: DeviceSignals = readDeviceSignals()): boolean {
  return !s.reducedMotion && !s.saveData && !s.slowConnection && !s.lowMemory;
}

/** Smooth wheel scrolling: rich motion plus a mouse or trackpad. Touch keeps the browser's own scrolling. */
export function canSmoothScroll(s: DeviceSignals = readDeviceSignals()): boolean {
  return canRunRichMotion(s) && s.finePointer;
}

/** Narrower than this, ambient background motion stays off: phones and tablets keep their screen for data. */
export const AMBIENT_MIN_WIDTH = 1024;

/** Ambient background effects (the home hero's network): smooth-scroll devices with a wide screen. */
export function canRunAmbientMotion(s: DeviceSignals = readDeviceSignals(), width = typeof window === "undefined" ? 0 : window.innerWidth): boolean {
  return canSmoothScroll(s) && width >= AMBIENT_MIN_WIDTH;
}
