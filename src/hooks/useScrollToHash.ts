import { useEffect } from "react";
import { useLocation, useNavigationType, type NavigationType } from "react-router-dom";
import { restoreScroll, saveScroll, savedScroll } from "@/lib/scroll-memory";
import { takePendingUpdate } from "@/lib/sw-update";

/**
 * Where a page starts: the URL hash target if there is one; the remembered
 * offset on a reload or Back/Forward (POP); otherwise the top.
 *
 * The browser's own scroll restoration is off (main.tsx): with "auto" it
 * re-applied offsets after history changes, racing this reset. So the top
 * reset is applied now AND on the next frame, and remembered offsets are
 * restored by scroll-memory, which retries while the page is still loading.
 * AnimatedRoutes calls applyNavigationScroll again once the old page's exit
 * animation is done, so the new page is measured, not the old one.
 */
export function applyNavigationScroll(key: string, navType: NavigationType, hash: string): () => void {
  if (hash) return () => {};
  const saved = navType === "POP" ? savedScroll(key) : null;
  if (saved !== null) return restoreScroll(saved);
  const toTop = () => window.scrollTo({ top: 0, behavior: "instant" });
  toTop();
  const frame = requestAnimationFrame(toTop);
  return () => cancelAnimationFrame(frame);
}

/**
 * A fresh page load has no history key ("default"), so the path is part of the
 * memory key: one page's offset is never applied to another.
 */
export const scrollMemoryKey = (key: string, pathname: string) => `${key}:${pathname}`;

const useScrollToHash = () => {
  const { pathname, hash, key: historyKey } = useLocation();
  const key = scrollMemoryKey(historyKey, pathname);
  const navType = useNavigationType();

  // A release went live while the visitor was reading: load it now, on a link click.
  useEffect(() => {
    if (navType === "PUSH" && takePendingUpdate()) window.location.reload();
  }, [historyKey, navType]);

  // Remember this entry's offset as the visitor scrolls (one write per frame).
  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => saveScroll(key, window.scrollY));
    };
    const onHide = () => saveScroll(key, window.scrollY);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", onHide);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", onHide);
    };
  }, [key]);

  useEffect(() => {
    if (!hash) return applyNavigationScroll(key, navType, hash);

    // Small delay to let lazy-loaded components render
    const timeout = setTimeout(() => {
      const el = document.getElementById(hash.replace("#", ""));
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 300);
    return () => clearTimeout(timeout);
    // Only a new page (or hash) moves the view. Query-string updates, such as
    // the screener rewriting ?q= on every keystroke, must not jump the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, hash]);
};

export default useScrollToHash;
