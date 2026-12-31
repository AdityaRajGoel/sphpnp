import { useId, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { isPrerender } from "@/lib/prerender";

/** Links to a section inside a folded group (the results calendar's) open the group that holds it, on either share page. */
const OPENED_BY: Record<string, string[]> = { "#reactions-heading": ["moves", "risk"] };

/**
 * On phones, a group of long panels folds into one row: a title, a line saying
 * what is inside, and the panels themselves only once opened (they mount then,
 * so a closed group fetches nothing). Tablets, desktops and the prerendered HTML
 * get the children exactly as before. Open groups are remembered per page for
 * the session, so Back returns to the same layout and scroll position.
 */
export default function MobileSection({ id, title, summary, children }: { id: string; title: string; summary: string; children: ReactNode }) {
  const phone = useIsMobile();
  const { pathname, hash } = useLocation();
  const key = `sphpnp:open:${pathname}:${id}`;
  const [open, setOpen] = useState(() => {
    if (OPENED_BY[hash]?.includes(id)) return true;
    try { return sessionStorage.getItem(key) === "1"; } catch { return false; }
  });
  const panelId = useId();
  if (!phone || isPrerender()) return <>{children}</>;

  const toggle = () => {
    const next = !open;
    setOpen(next);
    try { sessionStorage.setItem(key, next ? "1" : "0"); } catch { /* private mode: just not remembered */ }
  };

  return (
    <section aria-label={title} className="space-y-4">
      <h2 className="m-0">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={toggle}
          className="flex min-h-16 w-full items-center justify-between gap-3 rounded-surface border border-border bg-card px-4 py-3 text-left transition-colors active:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
        >
          <span className="min-w-0">
            <span className="block font-heading text-base font-semibold text-foreground">{title}</span>
            <span className="mt-0.5 block text-[13px] font-normal leading-snug text-muted-foreground">{summary}</span>
          </span>
          <ChevronDown className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-base ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
      </h2>
      {open && <div id={panelId} className="space-y-6">{children}</div>}
    </section>
  );
}
