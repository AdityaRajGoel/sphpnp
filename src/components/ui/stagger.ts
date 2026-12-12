import { usePrefersReducedMotion } from "@/contexts/MotionPreferenceContext";
import { staggerChild, staggerParent } from "@/lib/motion";
import { isPrerender } from "@/lib/prerender";

/** Props for a staggered group; empty (instant, nothing hidden) under reduced motion and in the prerender. */
export function useStagger() {
  const off = usePrefersReducedMotion() || isPrerender();
  return { parent: off ? {} : staggerParent, child: off ? {} : staggerChild };
}
