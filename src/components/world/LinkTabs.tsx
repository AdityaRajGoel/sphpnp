import { Link, type To } from "react-router-dom";

/** A row of links to sibling pages or views, the current one filled in. */
export default function LinkTabs({ label, tabs, className = "" }: { label: string; tabs: { key: string; label: string; to: To; current: boolean }[]; className?: string }) {
  return (
    <nav aria-label={label} className={className}>
      <ul className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap">
        {tabs.map((t) => (
          <li key={t.key} className="shrink-0">
            <Link to={t.to} preventScrollReset aria-current={t.current ? "page" : undefined} className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-md border px-3 text-sm font-medium transition-colors md:min-h-9 ${t.current ? "border-secondary bg-secondary text-secondary-foreground" : "bg-card text-muted-foreground hover:border-secondary/50 hover:text-foreground"}`}>{t.label}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
