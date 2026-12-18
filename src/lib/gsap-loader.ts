import type { gsap as GsapCore } from "gsap";
import type { ScrollTrigger as ScrollTriggerPlugin } from "gsap/ScrollTrigger";
import { onSmoothScroll } from "@/lib/smooth-scroll";

export interface GsapKit {
  gsap: typeof GsapCore;
  ScrollTrigger: typeof ScrollTriggerPlugin;
}

let kit: Promise<GsapKit> | null = null;

/**
 * GSAP and ScrollTrigger, fetched on first use and shared after that. Nothing on the
 * site imports GSAP statically, so it never touches the first page load: it arrives
 * only when a scroll-driven section is about to come on screen (hooks/use-scroll-scrub).
 */
export function loadGsap(): Promise<GsapKit> {
  kit ??= Promise.all([import("gsap"), import("gsap/ScrollTrigger")])
    .then(([core, plugin]) => {
      const { gsap } = core;
      const { ScrollTrigger } = plugin;
      gsap.registerPlugin(ScrollTrigger);
      // With Lenis on, keep ScrollTrigger reading Lenis's position on every smooth-scroll frame.
      onSmoothScroll(() => ScrollTrigger.update());
      return { gsap, ScrollTrigger };
    })
    .catch((error: unknown) => {
      kit = null; // let a later section try again
      throw error;
    });
  return kit;
}
