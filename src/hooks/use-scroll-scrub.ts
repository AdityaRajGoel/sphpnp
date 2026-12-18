import { useEffect, useRef } from "react";
import type { RefObject } from "react";
import { usePrefersReducedMotion } from "@/contexts/MotionPreferenceContext";
import { canRunRichMotion } from "@/lib/device-capabilities";
import { loadGsap } from "@/lib/gsap-loader";
import type { GsapKit } from "@/lib/gsap-loader";

/** Start loading GSAP when the section is this far below the screen: one screen ahead. */
const PRELOAD_MARGIN = "100% 0px";

/**
 * Ties an animation to the scroll position of `ref`'s element with GSAP ScrollTrigger.
 *
 * `build` receives GSAP and the element and sets up its tweens; everything it creates
 * is reverted on unmount (gsap.context). The element must render its *finished* state
 * by default: if motion is reduced, the device is low-end or on Data Saver, or GSAP
 * fails to load, nothing runs and the visitor simply sees the finished graphic.
 *
 * `ready` lets a section wait for its data before the timeline is measured.
 */
export function useScrollScrub(
  ref: RefObject<HTMLElement>,
  build: (kit: GsapKit, element: HTMLElement) => void,
  ready = true,
): void {
  const reduced = usePrefersReducedMotion();
  const buildRef = useRef(build);
  buildRef.current = build;

  useEffect(() => {
    const element = ref.current;
    if (!element || !ready || reduced || !canRunRichMotion() || typeof IntersectionObserver === "undefined") return;
    let cancelled = false;
    let revert: (() => void) | null = null;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        loadGsap()
          .then((kit) => {
            if (cancelled) return;
            const context = kit.gsap.context(() => buildRef.current(kit, element), element);
            revert = () => context.revert();
          })
          .catch(() => {
            /* GSAP did not load: the finished graphic stays as rendered */
          });
      },
      { rootMargin: PRELOAD_MARGIN },
    );
    observer.observe(element);

    return () => {
      cancelled = true;
      observer.disconnect();
      revert?.();
    };
  }, [ref, ready, reduced]);
}
