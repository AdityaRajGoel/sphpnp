import { useMemo, useState, useId } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Segment, segmentTrack } from "@/components/ui/segmented";
import SectionHeader from "@/components/ui/section-header";
import { Term } from "@/components/ui/term";
import LinkChips from "@/components/filings/LinkChips";
import { CATEGORY_TAG, type AnnouncementCategory } from "@/lib/announcement-category";
import { companyHref, displayHost, loadCompanyProfile } from "@/lib/company-profile";
import { dayHeading, istDay, istStamp, istTime } from "@/lib/ist";
import { revealSection } from "@/lib/motion";
import {
  announcementItems, calendarItems, countByKind, loadAnnouncements, loadCalendar, loadResultFilings, mergeTimeline,
  newsItems, resultItems, type TimelineItem, type TimelineKind,
} from "@/lib/news-filings";
import { isPrerender } from "@/lib/prerender";
import { loadStockNews } from "@/lib/stock-news";

const STALE_MS = 10 * 60_000;
const PAGE = 30;

type Filter = { id: string; label: string; kinds: TimelineKind[] };
const FILTERS: Filter[] = [
  { id: "results", label: "Results", kinds: ["results"] },
  { id: "calls", label: "Concalls and presentations", kinds: ["concall", "presentation"] },
  { id: "board", label: "Board meetings", kinds: ["board"] },
  { id: "actions", label: "Dividends and actions", kinds: ["action"] },
  { id: "insider", label: "Insider and SAST", kinds: ["insider"] },
  { id: "rating", label: "Credit ratings", kinds: ["rating"] },
  { id: "other", label: "Other filings", kinds: ["other", "routine"] },
  { id: "news", label: "News", kinds: ["news"] },
];

const tag = (k: TimelineKind) => (k === "news" ? "News" : CATEGORY_TAG[k as AnnouncementCategory]);

function Row({ item }: { item: TimelineItem }) {
  return (
    <li className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[4.5rem_minmax(0,1fr)_auto] sm:items-start">
      <span className="text-xs tabular-nums text-muted-foreground sm:pt-0.5">
        {item.dateOnly ? <span title="NSE publishes the date, not the time">Date only</span> : <time dateTime={item.at} title={istStamp(item.at)}>{istTime(item.at)} IST</time>}
      </span>
      <div className="min-w-0">
        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-foreground/80">{tag(item.kind)}</span>
          <span className="min-w-0 break-words text-sm font-medium">{item.title}</span>
        </p>
        {item.detail && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{item.detail}</p>}
        <p className="mt-1 text-xs text-muted-foreground">{item.kind === "news" ? `${item.source}, via Google News` : `Source: ${item.source}`}</p>
      </div>
      <LinkChips links={item.links} subject={item.title} />
    </li>
  );
}

/** Everything the company, the exchanges and the press published about this stock, newest first, each linking to its original. */
export default function NewsFilingsTimeline({ symbol, name }: { symbol: string; name: string }) {
  const live = !isPrerender();
  // A headless browser reads the cached headlines only, as StockNews does.
  const allowFetch = live && !(typeof navigator !== "undefined" && navigator.webdriver === true);
  const group = useId();
  const [filter, setFilter] = useState("all");
  const [routine, setRoutine] = useState(false);
  const [shown, setShown] = useState(PAGE);

  const ann = useQuery({ queryKey: ["tl-announcements", symbol], queryFn: () => loadAnnouncements(symbol), staleTime: STALE_MS, enabled: live });
  const res = useQuery({ queryKey: ["tl-results", name], queryFn: () => loadResultFilings(name), staleTime: STALE_MS, enabled: live });
  const cal = useQuery({ queryKey: ["tl-calendar", symbol], queryFn: () => loadCalendar(symbol), staleTime: STALE_MS, enabled: live });
  const news = useQuery({ queryKey: ["stock-news", symbol, allowFetch], queryFn: () => loadStockNews(symbol, allowFetch), staleTime: 30 * 60_000, enabled: live });
  const profile = useQuery({ queryKey: ["company-profile", symbol], queryFn: () => loadCompanyProfile(symbol), staleTime: 60 * 60_000, enabled: live });

  const all = useMemo(
    () => mergeTimeline(announcementItems(ann.data ?? []), resultItems(res.data ?? []), calendarItems(cal.data ?? []), newsItems(news.data?.items ?? [])),
    [ann.data, res.data, cal.data, news.data],
  );
  const counts = useMemo(() => countByKind(all), [all]);
  const routineCount = counts.get("routine") ?? 0;

  if (!live) return null;
  const queries = [ann, res, cal, news];
  const pending = queries.some((q) => q.isPending);
  const failed = queries.filter((q) => q.isError).length;

  const active = FILTERS.find((f) => f.id === filter);
  const visible = all.filter((i) => (routine || i.kind !== "routine") && (!active || active.kinds.includes(i.kind)));
  const present = (k: TimelineKind) => (k === "routine" && !routine ? 0 : counts.get(k) ?? 0);
  const chips = FILTERS.filter((f) => f.kinds.some((k) => present(k) > 0));
  const page = visible.slice(0, shown);
  const today = istDay(new Date().toISOString());
  const days = page.reduce<{ day: string; items: TimelineItem[] }[]>((acc, i) => {
    const day = i.dateOnly ? i.at : istDay(i.at);
    const last = acc[acc.length - 1];
    if (last?.day === day) last.items.push(i);
    else acc.push({ day, items: [i] });
    return acc;
  }, []);
  const site = companyHref(profile.data?.profile.website_url ?? null);

  return (
    <motion.section {...revealSection} aria-labelledby="news-filings-heading">
      <SectionHeader
        compact eyebrow="Latest" id="news-filings-heading" title="News and filings"
        description="Everything the company, the exchanges and the press published about this stock in the last 12 months, newest first. Each row links to the original."
      />
      <Card className="mt-5 p-4 sm:p-6">
        {pending ? (
          <div className="space-y-3">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
        ) : failed === queries.length ? (
          <p className="text-sm text-muted-foreground">The filings list could not be loaded. Try again shortly.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <div className="max-w-full overflow-x-auto">
                <div role="group" aria-label="Filter by type" className={segmentTrack}>
                  <Segment group={group} selected={filter === "all"} onClick={() => { setFilter("all"); setShown(PAGE); }}>All</Segment>
                  {chips.map((f) => <Segment key={f.id} group={group} selected={filter === f.id} onClick={() => { setFilter(f.id); setShown(PAGE); }}>{f.label}</Segment>)}
                </div>
              </div>
              {routineCount > 0 && (
                <label className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground md:min-h-0">
                  <Switch checked={routine} onCheckedChange={(v) => { setRoutine(v); setShown(PAGE); }} aria-label="Show routine notices" />
                  Show {routineCount} routine notice{routineCount === 1 ? "" : "s"}
                </label>
              )}
            </div>
            {failed > 0 && <p role="status" className="mt-3 text-xs text-muted-foreground">One source could not be loaded, so this list may be missing some items.</p>}
            {visible.length === 0 ? (
              <p className="mt-6 text-sm text-muted-foreground">Nothing of this kind in the last 12 months. NSE announcements start from when we began collecting them; board meetings appear about a week before the date.</p>
            ) : (
              <div className="mt-4">
                {days.map(({ day, items }) => (
                  <div key={day} className="border-t border-border first:border-t-0">
                    <h3 className="pt-4 text-sm font-semibold">{day > today ? `Upcoming: ${dayHeading(day)}` : dayHeading(day)}</h3>
                    <ul className="divide-y divide-border/40">{items.map((i) => <Row key={i.id} item={i} />)}</ul>
                  </div>
                ))}
                {visible.length > shown && (
                  <Button variant="outline" className="mt-4 h-11 md:h-9" onClick={() => setShown(shown + PAGE)}>Show more ({visible.length - shown} older)</Button>
                )}
              </div>
            )}
          </>
        )}
        {site && (
          <p className="mt-5 border-t border-border pt-4 text-sm">
            Company website:{" "}
            <a href={site} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-secondary underline-offset-2 hover:underline">{displayHost(site)}<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /></a>
            <span className="text-muted-foreground"> (opens the company&apos;s site; investor pages vary by company)</span>
          </p>
        )}
        <p className="mt-4 text-xs text-muted-foreground">
          Filings and board meetings come from NSE and BSE; times are IST. <Term id="sast">SAST</Term> rows are takeover-code disclosures. Headlines are Google News items shown as headline, publisher and link only; stories belong to their publishers and we do not endorse them.
        </p>
      </Card>
    </motion.section>
  );
}
