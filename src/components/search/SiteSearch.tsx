import { lazy, Suspense, useEffect, useState } from "react";
import { SITE_SEARCH_EVENT } from "./site-search-events";

// Loaded on first use: most visits never open the search.
const SiteSearchDialog = lazy(() => import("./SiteSearchDialog"));

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/** The site-wide search and its keys: Ctrl or Cmd with K anywhere, "/" when not typing. */
export default function SiteSearch() {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const show = () => { setMounted(true); setOpen(true); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setMounted(true);
        setOpen((now) => !now);
      } else if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e.target) && !document.querySelector("[role=dialog]")) {
        e.preventDefault();
        show();
      }
    };
    window.addEventListener(SITE_SEARCH_EVENT, show);
    document.addEventListener("keydown", onKey);
    return () => { window.removeEventListener(SITE_SEARCH_EVENT, show); document.removeEventListener("keydown", onKey); };
  }, []);

  if (!mounted) return null;
  return <Suspense fallback={null}><SiteSearchDialog open={open} onOpenChange={setOpen} /></Suspense>;
}
