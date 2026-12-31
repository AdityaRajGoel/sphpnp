import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import { DealsAndResults, ComingUp, FiledToday } from "@/components/daily/FiledSections";
import { Indices, Money } from "@/components/daily/MarketSections";
import { Extremes, Movers, Unusual } from "@/components/daily/PriceSections";
import { PastSessions, PrevNext } from "@/components/daily/SessionNav";
import { linkStyle } from "@/components/daily/parts";
import { Card } from "@/components/ui/card";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { Skeleton } from "@/components/ui/skeleton";
import { headline, inShort, loadEdition, loadSessionDates, type DailyEdition } from "@/lib/daily-edition";
import { istStamp } from "@/lib/ist";
import { shortDate } from "@/lib/market-data";
import { isIsoDate } from "@/lib/results-calendar";

const STALE_MS = 15 * 60_000;
const FAQ = [
  { q: "What is on this page?", a: "What NSE, and the companies listed on it, published for one trading session: index closes, how many stocks rose and fell, FII and DII figures, the largest moves, and what was filed. It does not say why prices moved and it is not advice." },
  { q: "Why can a figure change after the day?", a: "Prices arrive first. FII and DII figures, deals and company filings follow through the evening and night, so the last few sessions are worked out again each time new figures come in." },
  { q: "What does 'not out yet' mean?", a: "The source had not published the figure, or it had not reached this site, when the page was last updated. A missing figure is left out, never shown as zero." },
];

function Edition({ edition }: { edition: DailyEdition }) {
  const { trade_date: date, data, computed_at } = edition;
  const on = shortDate(date);
  return (
    <>
      <section aria-labelledby="in-short" className="mt-4">
        <Card className="p-4 sm:p-6">
          <p className="text-eyebrow">{`NSE session of ${on}`}</p>
          <p className="mt-2 text-h3">{headline(date, data)}</p>
          <h2 id="in-short" className="mt-4 text-sm font-semibold">In short</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm sm:text-base">{inShort(data).map((line) => <li key={line}>{line}</li>)}</ul>
          <p className="mt-4 text-xs text-muted-foreground">{`Last updated ${istStamp(computed_at)}.`}</p>
        </Card>
      </section>
      <Indices data={data} on={on} />
      <Money data={data} on={on} />
      <Movers data={data} on={on} />
      <Unusual data={data} on={on} />
      <Extremes data={data} on={on} />
      <FiledToday data={data} on={on} />
      <DealsAndResults data={data} on={on} />
      <ComingUp data={data} date={date} />
    </>
  );
}

/** /daily (the latest NSE session) and /daily/2026-12-29 (that session, for good). */
export default function DailyPage() {
  const { date } = useParams<{ date?: string }>();
  const wanted = date ?? null;
  const valid = wanted === null || isIsoDate(wanted);
  const edition = useQuery({ queryKey: ["daily-edition", wanted], queryFn: () => loadEdition(wanted), enabled: valid, staleTime: STALE_MS });
  const dates = useQuery({ queryKey: ["daily-dates"], queryFn: loadSessionDates, staleTime: STALE_MS });
  const found = edition.data;
  const loading = valid && edition.isPending;
  const missing = !loading && !edition.isError && !found;
  const named = date && valid ? shortDate(date) : null;
  const title = named ? `Market on ${named}` : "Daily market record";
  return (
    <DataPageShell
      path={date ? `/daily/${date}` : "/daily"}
      seoTitle={named ? `Stock Market on ${named}: NSE Close` : "Daily Market Record: the Latest NSE Session"}
      seoDescription={`${named ? `What happened on NSE on ${named}` : "What happened in the latest NSE session"}: index closes, breadth, FII and DII figures, biggest moves, unusual trading and company filings.`}
      title={title} crumb={named ?? "Daily"} trail={date ? [{ name: "Daily", url: "/daily" }] : [{ name: "Market Pulse", url: "/market-pulse" }]}
      faq={FAQ} noindex={missing}
      description="One trading session in one place: what happened, from stored figures, each with its source. A record, not advice."
    >
      <div data-list-state={loading ? "loading" : found ? "ready" : "error"}>
        {/* The row keeps its height from the start: the links arrive after the page. */}
        {(loading || found) && <div className="min-h-11">{dates.data && found && <PrevNext dates={dates.data} date={found.trade_date} />}</div>}
        {loading ? <div className="mt-4 min-h-screen space-y-4" aria-busy="true"><LoadingNotice label="Loading the session" /><Skeleton className="h-96 w-full" /></div>
          : edition.isError ? <Card role="alert" className="p-8 text-center text-sm text-muted-foreground">This session could not be loaded. Please try again shortly.</Card>
            : found ? <Edition edition={found} />
              : <Card className="p-8 text-center text-sm text-muted-foreground">There is no page for this date. It may not have been a trading day. <Link to="/daily" className={linkStyle}>See the latest session</Link></Card>}
        {dates.data && dates.data.length > 0 && <PastSessions dates={dates.data} date={found?.trade_date ?? ""} />}
        <p className="mt-8 rounded-md bg-muted/50 px-4 py-3 text-xs text-muted-foreground">From figures published by NSE, BSE and listed companies, as stored by this site. For information only, not investment advice.</p>
      </div>
    </DataPageShell>
  );
}
