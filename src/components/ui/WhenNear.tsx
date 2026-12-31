import { useRef, type ReactNode } from "react";
import { useInView } from "motion/react";
import { isPrerender } from "@/lib/prerender";

const MARGIN = "600px 0px";

/**
 * Mounts its children once they come near the screen, so a heavy block low on a
 * page asks for nothing until it is about to be read. `className` holds its
 * height until then. A prerendered page gets them straight away.
 */
export default function WhenNear({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const near = useInView(ref, { once: true, margin: MARGIN });
  const show = near || isPrerender();
  return <div ref={ref} className={show ? undefined : className}>{show && children}</div>;
}
