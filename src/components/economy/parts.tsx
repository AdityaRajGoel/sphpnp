import SectionHeader from "@/components/ui/section-header";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/markets/chart-kit";
import { shortDate } from "@/lib/market-data";

/** One section of an economy page: heading, a line saying what it shows, then its cards. */
export function Section({ id, title, subtitle, link, children }: { id: string; title: string; subtitle: string; link?: { to: string; label: string }; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-10 scroll-mt-28 first:mt-6">
      <SectionHeader
        compact as="h2" id={id} title={title} description={subtitle} className="mb-5"
        action={link && (
          <Link to={link.to} className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-secondary underline-offset-2 hover:underline md:min-h-0">
            {link.label}<ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      />
      {children}
    </section>
  );
}

/** A card holding one chart or table, with its source and "as of" date underneath. */
export function DataCard({ title, measure, source, asOf, children, className = "" }: { title: ReactNode; measure?: string; source: string; asOf: string | null; children: ReactNode; className?: string }) {
  return (
    <Card className={`min-w-0 p-4 ${className}`}>
      <h3 className="text-sm font-semibold">{title}</h3>
      {measure && <p className="text-xs text-muted-foreground">{measure}</p>}
      <div className="mt-3">{children}</div>
      <p className="mt-3 text-xs text-muted-foreground">Source: {source}{asOf ? ` · as of ${asOf}` : ""}</p>
    </Card>
  );
}

type State = { isPending: boolean; isError: boolean };

/** Loading, error and empty states for a block that needs data: shows `children` once there is some. */
export function Loaded({ query, empty, emptyText, height = "h-48", live = true, children }: { query: State; empty: boolean; emptyText: string; height?: string; live?: boolean; children: ReactNode }) {
  if (!live || query.isPending) return <Skeleton className={`${height} w-full`} />;
  if (query.isError) return <p className="rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground">This could not be loaded. Try again shortly.</p>;
  if (empty) return <EmptyState text={emptyText} />;
  return <>{children}</>;
}

/** A labelled figure for a row of key numbers. */
export function Figure({ label, value, note }: { label: React.ReactNode; value: string; note?: string }) {
  return (
    <div className="surface rounded-surface border bg-card px-4 py-3.5">
      <div className="text-xs font-semibold text-muted-foreground">{label}</div>
      <div className="mt-1 font-mono text-[1.625rem] font-medium tracking-[-0.03em] tabular-nums text-foreground">{value}</div>
      {note && <div className="text-xs text-muted-foreground">{note}</div>}
    </div>
  );
}

export const pct = (v: number | null | undefined, digits = 2) => (v === null || v === undefined ? "—" : `${v.toFixed(digits)}%`);
export const monthLabel = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
export const monthYear = (iso: string | null | undefined) => (iso ? new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }) : null);
export { shortDate };
