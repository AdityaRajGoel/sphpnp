/**
 * Remembers where the visitor was on each history entry, so a reload or a
 * Back/Forward lands them where they left off instead of at the top.
 *
 * main.tsx sets history.scrollRestoration = "manual" (the browser's own
 * restoration raced the route-change reset), so the app restores positions
 * itself. Offsets are keyed by React Router's location.key, which lives in
 * history.state and therefore survives a reload of the same entry.
 */
const STORAGE_KEY = "sphpnp:scroll";
const MAX_ENTRIES = 50;
/** Data-driven pages grow as queries resolve; keep trying this long. */
const RESTORE_TIMEOUT_MS = 2500;

/** Offset and the page height it was measured against. */
export type Saved = { y: number; h: number };
type Offsets = Record<string, Saved>;

function read(): Offsets {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? (parsed as Offsets) : {};
  } catch {
    return {};
  }
}

/** Keeps the newest `max` entries (insertion order = recency, see saveScroll). */
export function pruneOffsets(offsets: Offsets, max = MAX_ENTRIES): Offsets {
  const keys = Object.keys(offsets);
  return keys.length <= max ? offsets : Object.fromEntries(keys.slice(-max).map((k) => [k, offsets[k]]));
}

/** What the visitor does that means they are scrolling for themselves. */
const TAKES_OVER = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

let restoring = false;
let cancelActive: (() => void) | null = null;

export function saveScroll(key: string, y: number, h = document.documentElement.scrollHeight): void {
  if (restoring) return; // mid-restore offsets are partial; don't overwrite the target
  const { [key]: _old, ...rest } = read();
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(pruneOffsets({ ...rest, [key]: { y: Math.round(y), h: Math.round(h) } })));
  } catch {
    /* storage full or blocked: positions just aren't remembered */
  }
}

export function savedScroll(key: string): Saved | null {
  const v = read()[key];
  if (!v || typeof v !== "object") return null;
  const { y, h } = v;
  return Number.isFinite(y) && y > 0 && Number.isFinite(h) ? { y, h } : null;
}

/**
 * Scrolls to `y` and holds it each frame until the page has grown back to the
 * height it had when the offset was saved (content above still loading would
 * otherwise shift the view: scroll anchoring keeps a half-loaded layout's
 * element in place), or the timeout passes. Any wheel, touch or key input from
 * the visitor cancels it, so it never fights them.
 */
export function restoreScroll({ y, h }: Saved): () => void {
  cancelActive?.(); // one restore at a time (route change, then exit-animation end)
  restoring = true;
  const started = performance.now();
  let frame = 0;
  const stop = () => {
    if (cancelActive === stop) cancelActive = null;
    restoring = false;
    cancelAnimationFrame(frame);
    for (const ev of TAKES_OVER) window.removeEventListener(ev, stop);
  };
  for (const ev of TAKES_OVER) window.addEventListener(ev, stop, { passive: true });
  const step = () => {
    window.scrollTo({ top: y, behavior: "instant" });
    const settled = Math.abs(window.scrollY - y) < 2 && document.documentElement.scrollHeight >= h - 2;
    if (settled || performance.now() - started > RESTORE_TIMEOUT_MS) return stop();
    frame = requestAnimationFrame(step);
  };
  cancelActive = stop;
  step();
  return stop;
}

/** How long a linked section is held in place while the page above it is still loading. */
const HOLD_MS = 8000;

/**
 * Scrolls to a section, and again each time the page changes height: figures that load above it
 * push it down, and a section can itself arrive late. Any scroll, touch or key from the visitor
 * ends it.
 */
export function holdTarget(id: string): () => void {
  cancelActive?.();
  const align = () => document.getElementById(id)?.scrollIntoView({ behavior: "instant", block: "start" });
  const watcher = new ResizeObserver(align);
  const stop = () => {
    if (cancelActive === stop) cancelActive = null;
    clearTimeout(timer);
    watcher.disconnect();
    for (const ev of TAKES_OVER) window.removeEventListener(ev, stop);
  };
  const timer = setTimeout(stop, HOLD_MS);
  for (const ev of TAKES_OVER) window.addEventListener(ev, stop, { passive: true });
  cancelActive = stop;
  align();
  watcher.observe(document.body);
  return stop;
}
