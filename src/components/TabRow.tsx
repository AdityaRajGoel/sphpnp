import { useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";

export type Tab = { label: string; href: string; /** Deeper pages that belong to it. */ under?: string };

/** A row of links with the current page's in view: on a phone the later ones start off screen. */
export default function TabRow({ label, tabs, className = "" }: { label: string; tabs: Tab[]; className?: string }) {
  const { pathname } = useLocation();
  const row = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const [list, item] = [row.current, row.current?.querySelector<HTMLElement>("[aria-current=page]")];
    if (list && item) list.scrollLeft = item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2;
  }, [pathname]);
  return (
    <nav aria-label={label} className={`min-w-0 ${className}`}>
      <ul ref={row} className="relative flex gap-x-4 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map((t) => {
          const current = pathname === t.href || (!!t.under && pathname.startsWith(t.under));
          return (
            <li key={t.href} className="shrink-0">
              <Link to={t.href} aria-current={current ? "page" : undefined} className={`inline-flex min-h-11 items-center whitespace-nowrap border-b-2 text-sm font-medium transition-colors ${current ? "border-secondary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{t.label}</Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
