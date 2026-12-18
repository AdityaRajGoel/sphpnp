import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import type Lenis from "lenis";
import { usePrefersReducedMotion } from "@/contexts/MotionPreferenceContext";
import { canSmoothScroll } from "@/lib/device-capabilities";
import { setSmoothScrollSource } from "@/lib/smooth-scroll";

/** Loaded once the page is idle, so smooth scrolling never competes with the first paint. */
const IDLE_FALLBACK_MS = 2500;

/** How far the page closes on its target each frame (Lenis default 0.1). */
const SMOOTH_LERP = 0.2;

/** Elements that scroll on their own or own the scroll while open: Lenis leaves them alone. */
const NATIVE_SCROLL_SELECTOR = [
  "[role='dialog']",
  "[role='listbox']",
  "[role='menu']",
  "[data-radix-popper-content-wrapper]",
  "[data-radix-scroll-area-viewport]",
  "[cmdk-list]",
  "[data-lenis-prevent]",
].join(",");

function whenIdle(run: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(run, { timeout: IDLE_FALLBACK_MS });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(run, IDLE_FALLBACK_MS);
  return () => window.clearTimeout(id);
}

/**
 * Smooth wheel scrolling (Lenis, ~4 KB) on desktops with a mouse or trackpad.
 * Phones, touch screens, reduced motion, Data Saver, slow links and low-memory
 * devices keep the browser's own scrolling (lib/device-capabilities). Renders nothing.
 *
 * Works with the rest of the app: dialogs lock the page through react-remove-scroll
 * (data-scroll-locked on <body>), so Lenis pauses while one is open; and a route
 * change drops any glide in progress, so lib/scroll-memory's reset and restore land
 * where they aim instead of being carried on by leftover momentum.
 */
export default function SmoothScroll() {
  const reduced = usePrefersReducedMotion();
  const lenisRef = useRef<Lenis | null>(null);
  const { pathname } = useLocation();

  useEffect(() => {
    if (reduced || !canSmoothScroll()) return;
    let cancelled = false;
    let observer: MutationObserver | null = null;

    const cancelIdle = whenIdle(() => {
      import("lenis")
        .then(({ default: LenisCtor }) => {
          if (cancelled) return;
          const lenis = new LenisCtor({
            autoRaf: true,
            // Lenis's default lerp (0.1) trails the wheel by ~400 ms, which reads as lag on a
            // data site; 0.2 still smooths a mouse wheel's steps but settles in about half the time.
            lerp: SMOOTH_LERP,
            anchors: true,
            allowNestedScroll: true,
            stopInertiaOnNavigate: true,
            prevent: (node) => node.closest(NATIVE_SCROLL_SELECTOR) !== null,
          });
          lenisRef.current = lenis;
          setSmoothScrollSource(lenis);
          const syncLock = () => (document.body.hasAttribute("data-scroll-locked") ? lenis.stop() : lenis.start());
          observer = new MutationObserver(syncLock);
          observer.observe(document.body, { attributes: true, attributeFilter: ["data-scroll-locked"] });
          syncLock();
        })
        .catch(() => {
          /* the chunk failed to load: the browser's own scrolling simply stays in place */
        });
    });

    return () => {
      cancelled = true;
      cancelIdle();
      observer?.disconnect();
      setSmoothScrollSource(null);
      lenisRef.current?.destroy();
      lenisRef.current = null;
    };
  }, [reduced]);

  useEffect(() => {
    lenisRef.current?.reset();
  }, [pathname]);

  return null;
}
