import { useEffect, useId, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import EconomyShell, { type FaqEntry } from "@/components/economy/EconomyShell";
import { Loaded, shortDate } from "@/components/economy/parts";
import SectionHeader from "@/components/ui/section-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Segment, segmentTrack } from "@/components/ui/segmented";
import { REGULATORY_PAGE_SIZE, SOURCE_LABEL, regulatoryUpdates, type RegulatorySource } from "@/lib/economy";
import { isPrerender } from "@/lib/prerender";
import { stripTags } from "../../supabase/functions/_shared/html-entities";

const SEARCH_DEBOUNCE_MS = 300;
const SOURCES: { id: RegulatorySource | "all"; label: string }[] = [{ id: "all", label: "All" }, { id: "rbi", label: "RBI" }, { id: "sebi", label: "SEBI" }, { id: "nse", label: "NSE" }];

const FAQ_ITEMS: FaqEntry[] = [
  { q: "Where do these updates come from?", a: "The Reserve Bank of India's press-release and notification feeds, SEBI's RSS feed of orders, circulars and press releases, and NSE's circulars. Each row links to the original document on the regulator's site." },
  { q: "How often is the list refreshed?", a: "Every few hours. RBI's feeds carry only the newest ten items each, so the list starts from the day collection began; older items are not back-filled." },
  { q: "Why does an NSE circular show only a date?", a: "NSE publishes the date of a circular but not the time." },
  { q: "Does Rajat Finance comment on these updates?", a: "No. The list reports what each regulator published, with a link. It is not advice, and a headline is not a summary of its document." },
];

const isSource = (v: string | null): v is RegulatorySource => v === "rbi" || v === "sebi" || v === "nse";

/** /regulatory-updates: what the RBI, SEBI and NSE have published, filterable by source and searchable by title. */
export default function RegulatoryUpdatesPage() {
  const live = !isPrerender();
  const [params, setParams] = useSearchParams();
  const source = isSource(params.get("source")) ? (params.get("source") as RegulatorySource) : "all";
  const q = params.get("q") ?? "";
  const page = Math.max(0, Number(params.get("page") ?? 0) || 0);
  const [term, setTerm] = useState(q);
  const group = useId();

  const update = (patch: Record<string, string | null>) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      return next;
    }, { replace: true });

  useEffect(() => {
    if (term.trim() === q.trim()) return;
    const id = setTimeout(() => update({ q: term.trim() || null, page: null }), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
    // update is recreated each render and only reads setParams.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term, q]);

  const query = useQuery({
    queryKey: ["regulatory-updates", source, q.trim(), page, REGULATORY_PAGE_SIZE],
    queryFn: () => regulatoryUpdates({ source, q, page }),
    placeholderData: keepPreviousData, staleTime: 10 * 60_000, enabled: live,
  });
  const rows = query.data?.rows ?? [];
  const total = query.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / REGULATORY_PAGE_SIZE));

  return (
    <EconomyShell
      seoTitle="RBI, SEBI and NSE Regulatory Updates"
      seoDescription="The latest RBI notifications and press releases, SEBI orders and circulars, and NSE circulars in one list, filterable by regulator and searchable by title."
      title="Regulatory updates"
      description="What the RBI, SEBI and NSE have published, newest first. Each row links to the regulator's own document."
      crumbs={[{ name: "Home", url: "/" }, { name: "Economy", url: "/economy" }, { name: "Regulatory updates" }]}
      faq={FAQ_ITEMS}
      faqTitle="Regulatory updates: common questions"
      dataset={{ name: "RBI, SEBI and NSE regulatory updates", description: "Notifications, press releases, orders and circulars published by the RBI, SEBI and NSE.", url: "https://www.sphpnp.com/regulatory-updates", isBasedOn: ["https://www.rbi.org.in", "https://www.sebi.gov.in", "https://www.nseindia.com"] }}
    >
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground" aria-hidden="true">Source</span>
          <div role="group" aria-label="Source" className={segmentTrack}>
            {SOURCES.map((s) => <Segment key={s.id} group={group} selected={source === s.id} aria-pressed={source === s.id} onClick={() => update({ source: s.id === "all" ? null : s.id, page: null })}>{s.label}</Segment>)}
          </div>
        </div>
        <div className="flex w-full flex-col gap-1 sm:w-80">
          <label htmlFor="reg-search" className="text-xs font-medium text-muted-foreground">Search titles</label>
          <Input id="reg-search" type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="e.g. margin, repo, mutual fund" maxLength={60} autoComplete="off" className="h-11 md:h-10" />
        </div>
      </div>

      <section aria-labelledby="updates-heading" className="mt-6">
        <SectionHeader
          compact as="h2" id="updates-heading" className="mb-4" title="Updates"
          description={total > 0 ? `${total.toLocaleString("en-IN")} ${q.trim() || source !== "all" ? "match your filters" : "stored so far"}. Each row opens the regulator's own document.` : "Newest first."}
        />
        <Loaded live={live} query={query} empty={rows.length === 0} emptyText={q.trim() || source !== "all" ? "No updates match these filters." : "Updates appear after the first collection."} height="h-72">
          <ul className="surface divide-y overflow-hidden rounded-surface border bg-card" aria-live="polite">
            {rows.map((u) => (
              <li key={`${u.source}${u.url}`} className="flex flex-col gap-2 px-4 py-3.5 transition-colors hover:bg-secondary/5 sm:flex-row sm:items-baseline sm:gap-4">
                <span className="w-fit shrink-0 rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground sm:w-14 sm:text-center">{SOURCE_LABEL[u.source]}</span>
                <div className="min-w-0 flex-1">
                  <a href={u.url} target="_blank" rel="noopener noreferrer" className="text-sm font-medium underline-offset-2 hover:text-secondary hover:underline">{stripTags(u.title)}</a>
                  <p className="mt-0.5 text-xs text-muted-foreground">{u.category}</p>
                </div>
                <time className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground" dateTime={u.published_at ?? undefined}>{shortDate(u.published_at)}</time>
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <nav aria-label="Pages" className="mt-3 flex items-center justify-between text-sm">
              <Button variant="outline" size="sm" className="h-11 md:h-9" disabled={page === 0} onClick={() => update({ page: page - 1 ? String(page - 1) : null })}>Newer</Button>
              <span className="tabular-nums text-muted-foreground">Page {page + 1} of {pages}</span>
              <Button variant="outline" size="sm" className="h-11 md:h-9" disabled={page + 1 >= pages} onClick={() => update({ page: String(page + 1) })}>Older</Button>
            </nav>
          )}
        </Loaded>
      </section>
    </EconomyShell>
  );
}
