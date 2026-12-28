import { signedPercent } from "@/lib/format-market";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { revealSection } from "@/lib/motion";
import { supabase } from "@/integrations/supabase/client";
import { dedupeCalendarEvents } from "@/lib/calendar-events";
import { useStockMarketData } from "@/hooks/useStockMarketData";
import { shortDate, shareCount, type CalendarEvent, type Deal } from "@/lib/market-data";
import { isPrerender } from "@/lib/prerender";
import { loadStockNews, mayFetchNews, safeHref } from "@/lib/stock-news";
import { webHref, type BseAnnouncement, type InsiderTrade } from "@/lib/stock-disclosures";
import {
  cleanBars, eventsByMove, eventTime, findMoves, SESSIONS_WINDOW,
  type EventKind, type MoveDay, type MoveEvent,
} from "@/lib/stock-moves";

const KIND_LABEL: Record<EventKind, string> = { filing: "Filing", deal: "Deal", insider: "Insider", calendar: "Calendar", news: "News" };
const MAX_EVENTS_PER_DAY = 8;
/** Calendar days of past corporate-calendar entries to read; covers 30 sessions with margin. */
const CALENDAR_LOOKBACK_DAYS = 60;

type Disclosures = { trades: InsiderTrade[]; announcements: BseAnnouncement[] } | null;

const pastCalendar = async (symbol: string, from: string, to: string): Promise<CalendarEvent[]> => {
  const { data, error } = await (supabase.from("corporate_calendar" as never) as ReturnType<typeof supabase.from>)
    .select("event_key,symbol,company,event_date,purpose,detail,source").eq("symbol", symbol).gte("event_date", from).lte("event_date", to).limit(100);
  if (error) throw new Error(error.message);
  return dedupeCalendarEvents((data ?? []) as unknown as CalendarEvent[]);
};

const dealTitle = (d: Deal) => {
  const label = d.kind === "short" ? "Short sale" : `${d.kind === "bulk" ? "Bulk" : "Block"} ${d.side ?? "deal"}`;
  const price = d.price === null ? "" : ` at ₹${d.price.toLocaleString("en-IN")}`;
  return `${label}${d.client ? `: ${d.client}` : ""}, ${d.quantity === null ? "quantity not reported" : `${shareCount(d.quantity)} shares`}${price}`;
};

/** Everything the page already holds about this stock, as dated, sourced events. */
function toEvents(deals: Deal[], disc: Disclosures, calendar: CalendarEvent[], news: { title: string; url: string; published_at: string }[]): MoveEvent[] {
  return [
    ...(disc?.announcements ?? []).filter((a) => a.published_at).map<MoveEvent>((a) => ({ id: `bse:${a.news_id}`, kind: "filing", at: a.published_at!, title: a.subject, href: webHref(a.attachment_url) })),
    ...deals.map<MoveEvent>((d) => ({ id: `deal:${d.deal_key}`, kind: "deal", at: d.trade_date, title: dealTitle(d) })),
    ...(disc?.trades ?? []).filter((t) => t.disclosed_at).map<MoveEvent>((t) => ({
      id: `ins:${t.disclosure_id}`, kind: "insider", at: t.disclosed_at!, href: webHref(t.xbrl_url),
      title: `Insider ${t.transaction}: ${t.person}${t.quantity === null ? "" : `, ${shareCount(t.quantity)} shares`}`,
    })),
    ...calendar.map<MoveEvent>((c) => ({ id: `cal:${c.event_key}`, kind: "calendar", at: c.event_date, title: c.purpose })),
    ...news.map<MoveEvent>((n) => ({ id: `news:${n.url}`, kind: "news", at: n.published_at, title: n.title, href: safeHref(n.url) })),
  ];
}

function EventRow({ e }: { e: MoveEvent }) {
  const time = eventTime(e.at);
  const title = e.href
    ? <a href={e.href} target="_blank" rel="noopener noreferrer nofollow" className="hover:text-secondary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm">{e.title}</a>
    : e.title;
  return (
    <li className="flex items-baseline gap-2 text-sm">
      <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-foreground/80">{KIND_LABEL[e.kind]}</span>
      {time && <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{time} IST</span>}
      <span className="min-w-0 break-words line-clamp-2">{title}</span>
    </li>
  );
}

function MoveRow({ m, events }: { m: MoveDay; events: MoveEvent[] }) {
  const up = m.changePct >= 0;
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className="font-semibold">{shortDate(m.date)}</span>
        <span className="tabular-nums text-muted-foreground">₹{m.close.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</span>
        <span className={`tabular-nums font-semibold ${up ? "text-gain" : "text-destructive"}`}>{signedPercent(m.changePct)}</span>
        {m.volumeRatio !== null && <span className="text-xs text-muted-foreground tabular-nums">Volume {m.volumeRatio.toFixed(1)}× the 20-day average</span>}
        {/* On the day's own line: a card each left four of five days mostly blank. */}
        {events.length === 0 && <span className="text-sm text-muted-foreground sm:ml-auto">No filings, deals or headlines dated to this session.</span>}
      </div>
      {events.length > 0 && (
        <ul className="mt-3 space-y-2">
          {events.slice(0, MAX_EVENTS_PER_DAY).map((e) => <EventRow key={e.id} e={e} />)}
          {events.length > MAX_EVENTS_PER_DAY && <li className="text-xs text-muted-foreground">and {events.length - MAX_EVENTS_PER_DAY} more</li>}
        </ul>
      )}
    </li>
  );
}

function Body({ symbol, disclosures }: { symbol: string; disclosures: Disclosures }) {
  const market = useStockMarketData(symbol);
  const from = useMemo(() => new Date(Date.now() - CALENDAR_LOOKBACK_DAYS * 86_400_000).toISOString().slice(0, 10), []);
  const calendar = useQuery({ queryKey: ["stock-calendar-past", symbol, from], queryFn: () => pastCalendar(symbol, from, new Date().toISOString().slice(0, 10)), staleTime: 30 * 60_000 });
  // Same key as the news section, so the cached headlines are shared.
  const allowFetch = mayFetchNews();
  const news = useQuery({ queryKey: ["stock-news", symbol, allowFetch], queryFn: () => loadStockNews(symbol, allowFetch), staleTime: 30 * 60_000 });

  const view = useMemo(() => {
    if (!market.data) return null;
    const all = market.data.eod.map((b) => ({ date: b.trade_date, close: b.close, volume: b.volume, exchange: b.exchange }));
    const nse = all.filter((b) => b.exchange === "NSE");
    const bars = cleanBars(nse.length >= 2 ? nse : all);
    const moves = findMoves(bars);
    const events = toEvents(market.data.deals, disclosures, calendar.data ?? [], news.data?.items ?? []);
    return { moves, grouped: eventsByMove(moves, events, bars.map((b) => b.date)) };
  }, [market.data, disclosures, calendar.data, news.data]);

  if (market.isError) return <p className="text-sm text-muted-foreground" role="alert">Price history could not be loaded just now. Please try again later.</p>;
  if (!view) return <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 w-full" />)}</div>;
  if (view.moves.length === 0) return <p className="text-sm text-muted-foreground">Not enough price history yet to list recent moves.</p>;

  const unusual = view.moves.filter((m) => m.unusual);
  return (
    <div className="space-y-3">
      {unusual.length === 0 && <p className="text-sm text-muted-foreground">No unusual moves in the last {SESSIONS_WINDOW} sessions. The latest session is shown below.</p>}
      <Card className="p-4 sm:p-5">
        <ul className="divide-y divide-border">
          {view.moves.map((m) => <MoveRow key={m.date} m={m} events={view.grouped.get(m.date) ?? []} />)}
        </ul>
      </Card>
      {(calendar.isError || news.isError) && <p className="text-xs text-muted-foreground">Some event sources could not be loaded, so the lists above may be incomplete.</p>}
    </div>
  );
}

/** Dated public events beside each notable price move. Lists events by date; never states a cause. */
export default function WhatHappened({ symbol, disclosures }: { symbol: string; disclosures: Disclosures }) {
  const ref = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || isPrerender() || near) return;
    if (typeof IntersectionObserver === "undefined") { setNear(true); return; }
    const io = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  if (isPrerender()) return null;

  return (
    <motion.section ref={ref} {...revealSection} aria-labelledby="what-happened-heading">
      <h2 id="what-happened-heading" className="text-h3 mb-4">Around recent price moves</h2>
      {near ? <Body symbol={symbol} disclosures={disclosures} /> : <Skeleton className="h-20 w-full" />}
      <p className="mt-3 text-xs text-muted-foreground">Events listed by date; they are not presented as the cause of the move. Information only, not investment advice.</p>
    </motion.section>
  );
}
