/**
 * The bridge between Lenis (components/SmoothScroll) and anything that needs its
 * scroll frames (GSAP's ScrollTrigger), without either importing the other: both
 * load lazily and in either order.
 */
type Listener = () => void;
type ScrollSource = { on: (event: "scroll", fn: Listener) => () => void };

const listeners = new Set<Listener>();
let source: ScrollSource | null = null;
let detach: (() => void)[] = [];

function attach(fn: Listener): () => void {
  return source ? source.on("scroll", fn) : () => {};
}

/** Called by SmoothScroll when Lenis starts (with it) and stops (with null). */
export function setSmoothScrollSource(next: ScrollSource | null): void {
  detach.forEach((off) => off());
  source = next;
  detach = [...listeners].map(attach);
}

/** Runs `fn` on every smooth-scroll frame while Lenis is on, including if it starts later. */
export function onSmoothScroll(fn: Listener): () => void {
  listeners.add(fn);
  const off = attach(fn);
  return () => {
    listeners.delete(fn);
    off();
  };
}
