import { useId, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Globe2 } from "lucide-react";
import Header from "@/components/Header";
import PageHeader from "@/components/PageHeader";
import Footer from "@/components/Footer";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import SEOHead from "@/components/SEOHead";
import WhatsAppButton from "@/components/WhatsAppButton";
import FAQ from "@/components/FAQ";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { Segment, segmentTrack } from "@/components/ui/segmented";
import { SectionHeading, divergingFill } from "@/components/markets/chart-kit";
import MarketSwitcher from "@/components/world/MarketSwitcher";
import { yearStep } from "@/components/world/CalendarYears";
import { useStackTable } from "@/hooks/use-stack-table";
import { COMPARE_SLUG } from "@/lib/market-pages";
import { COMPARE_SYMBOLS, comparedReturns, comparedRows, comparedYears, type Compared } from "@/lib/world-compare";
import { getLongRows, plain, signed, signedTone, type LongReturns } from "@/lib/world-instruments";

const CRUMBS = [{ name: "Home", url: "/" }, { name: "Global markets", url: "/global-markets" }, { name: "Compared" }];
const TITLE = "World Stock Markets Compared: Returns in Rupees";
const DESCRIPTION = "Stock markets of 30 countries beside the Nifty 50, gold, oil and Bitcoin: returns over one to ten years in rupees, each calendar year, and how they move with India.";
const FAQS = [
  { q: "Which index stands for each country?", a: "The main one with ten years of history, such as the S&P 500 for the US and the Nikkei 225 for Japan. Where an exchange's own index has no public history, as in the UAE and Saudi Arabia, a fund listed in New York that holds that country's shares is used." },
  { q: "Why do returns change so much in rupees?", a: "Because the currency's move is added. The rupee has usually weakened against the dollar over long periods, which adds to dollar returns. A currency that falls faster than the rupee, such as the Turkish lira, takes most of a large local gain away." },
  { q: "What does correlation with the Nifty 50 tell me?", a: "How often the two moved in the same direction by a similar amount, from monthly moves over up to five years. 1 means always together, 0 means no link, and below 0 means they tended to move opposite ways. It changes over time, and markets tend to fall together in a crisis." },
  { q: "Are dividends counted?", a: "No. These are changes in price, except for the few indices that add dividends back in, such as Germany's DAX and New Zealand's S&P/NZX 50. That makes those two look better beside the others than they were." },
];

const PERIODS: { key: keyof LongReturns; label: string; title: string }[] = [
  { key: "m1", label: "1M", title: "Change over a month" }, { key: "m6", label: "6M", title: "Change over six months" }, { key: "y1", label: "1Y", title: "Change over a year" },
  { key: "y3", label: "3Y a year", title: "Average change a year over three years" }, { key: "y5", label: "5Y a year", title: "Average change a year over five years" }, { key: "y10", label: "10Y a year", title: "Average change a year over ten years" },
];
type SortKey = keyof LongReturns | "fall" | "link";
const sortValue = (c: Compared, key: SortKey, inRupees: boolean): number | null | undefined =>
  key === "fall" ? c.row.risk?.worst_decade?.pct : key === "link" ? c.row.risk?.nifty?.correlation : comparedReturns(c, inRupees)?.[key];

function ReturnsTable({ rows, inRupees }: { rows: Compared[]; inRupees: boolean }) {
  const stackRef = useStackTable();
  const [sort, setSort] = useState<SortKey | null>(null);
  const ordered = useMemo(() => (sort ? [...rows].sort((a, b) => (sortValue(b, sort, inRupees) ?? -Infinity) - (sortValue(a, sort, inRupees) ?? -Infinity)) : rows), [rows, sort, inRupees]);
  const heading = (key: SortKey, label: string, title: string) => (
    <th key={key} scope="col" aria-sort={sort === key ? "descending" : undefined} className="px-3 py-2.5 text-right font-medium last:pr-4">
      <button type="button" title={title} aria-pressed={sort === key} onClick={() => setSort(sort === key ? null : key)} className={`-my-2 inline-flex min-h-8 min-w-8 items-center justify-end whitespace-nowrap hover:text-foreground ${sort === key ? "font-semibold text-foreground underline underline-offset-4" : ""}`}>{label}</button>
    </th>
  );
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={stackRef} className="stack-table w-full text-sm">
        <caption className="sr-only">Returns of the main index in each country, {inRupees ? "in rupees" : "in its own currency"}</caption>
        <thead className="bg-muted/40 text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">Market</th>
            {PERIODS.map((p) => heading(p.key, p.label, p.title))}
            {heading("fall", "Deepest fall", "From a high to a later low over ten years, by month-end close in its own currency")}
            {heading("link", "Link to Nifty", "Correlation of monthly moves with the Nifty 50 over up to five years")}
          </tr>
        </thead>
        <tbody>
          {ordered.map((c) => {
            const returns = comparedReturns(c, inRupees);
            return (
              <tr key={c.symbol} className={`border-t ${c.label === "India" ? "bg-secondary/10" : "hover:bg-muted/30"}`}>
                <td className="px-4 py-2">
                  <Link to={c.href} className="font-semibold underline-offset-4 hover:text-secondary hover:underline">{c.label}</Link>
                  <span className="block text-xs font-normal text-muted-foreground max-md:ml-2 max-md:inline">{c.indexHref ? <Link to={c.indexHref} className="underline-offset-4 hover:underline">{c.index}</Link> : c.index}</span>
                </td>
                {PERIODS.map((p) => <td key={p.key} className={`whitespace-nowrap px-3 py-2 text-right tabular-nums ${signedTone(returns?.[p.key])}`}>{signed(returns?.[p.key])}</td>)}
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{signed(c.row.risk?.worst_decade?.pct)}</td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums last:pr-4">{plain(c.row.risk?.nifty?.correlation, "", 2).replace("-", "−")}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

function YearMatrix({ rows, inRupees }: { rows: Compared[]; inRupees: boolean }) {
  const cells = rows.map((c) => ({ c, years: comparedYears(c, inRupees) }));
  const years = [...new Set(cells.flatMap((r) => [...r.years.keys()]))].sort((a, b) => b - a).slice(0, 10);
  const thisYear = new Date().getUTCFullYear();
  return (
    <Card tabIndex={0} role="region" aria-label="Calendar year returns" className="overflow-x-auto p-0">
      <table className="w-full text-sm">
        <caption className="sr-only">Change in each calendar year, {inRupees ? "in rupees" : "in its own currency"}</caption>
        <thead className="bg-muted/40 text-muted-foreground">
          <tr>
            <th scope="col" className="sticky left-0 z-10 bg-muted px-3 py-2.5 text-left font-medium sm:px-4">Market</th>
            {years.map((y) => <th key={y} scope="col" className="px-1 py-2.5 text-center font-medium tabular-nums">{y}{y === thisYear && <span className="block text-xs font-normal">so far</span>}</th>)}
          </tr>
        </thead>
        <tbody>
          {cells.map(({ c, years: own }) => (
            <tr key={c.symbol} className="border-t">
              <th scope="row" className="sticky left-0 z-10 whitespace-nowrap bg-card px-3 py-1 text-left font-medium sm:px-4">{c.label}</th>
              {years.map((y) => (
                <td key={y} className="p-0.5 text-center">
                  <span className="block min-w-[4rem] rounded px-1 py-1.5 text-xs tabular-nums" style={typeof own.get(y) === "number" ? { background: divergingFill(yearStep(own.get(y))) } : undefined}>{signed(own.get(y))}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** /global-markets/compare - every market's main index beside the Nifty 50, gold, oil and Bitcoin. */
export default function MarketComparePage() {
  const group = useId();
  const [inRupees, setInRupees] = useState(true);
  const query = useQuery({ queryKey: ["world-compare"], queryFn: () => getLongRows(COMPARE_SYMBOLS), staleTime: 60 * 60_000, retry: 1 });
  const rows = useMemo(() => comparedRows(query.data ?? []), [query.data]);
  const state = query.isLoading ? "loading" : rows.length > 1 ? "ready" : "failed";

  return (
    <div className="min-h-svh bg-background">
      <SEOHead title={TITLE} description={DESCRIPTION} breadcrumbs={CRUMBS} faqItems={FAQS.map((f) => ({ question: f.q, answer: f.a }))} />
      <Header />
      <VisibleBreadcrumbs items={CRUMBS} />
      <main className="container mx-auto px-4 py-8 max-sm:pt-4" data-list-state={state}>
        <PageHeader eyebrow={<><Globe2 className="h-3.5 w-3.5" aria-hidden /> Global markets</>} title="World markets compared" description="How the main index of each country has done beside the Nifty 50, gold, oil and Bitcoin, counted in rupees or in its own currency." />
        <MarketSwitcher current={COMPARE_SLUG} />
        {state === "loading" ? (
          <div className="mt-6 space-y-4" aria-busy="true"><LoadingNotice label="Loading markets" /><Skeleton className="h-[60rem] w-full" /></div>
        ) : state === "failed" ? (
          <Card className="mt-6 p-8 text-center text-sm text-muted-foreground">The comparison could not be loaded. Please try again in a few minutes.</Card>
        ) : (
          <>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground" role="status">{inRupees ? "In rupees: the currency's own move is counted." : "In each market's own currency."}</p>
              <div role="group" aria-label="Count returns in" className={segmentTrack}>
                <Segment group={group} selected={inRupees} onClick={() => setInRupees(true)}>In rupees</Segment>
                <Segment group={group} selected={!inRupees} onClick={() => setInRupees(false)}>Own currency</Segment>
              </div>
            </div>
            <section aria-labelledby="returns" className="mt-6 scroll-mt-28">
              <SectionHeading id="returns" title="Returns over one month to ten years" subtitle="Tap a heading to sort. Listed by region, not ranked." />
              <div className="mt-4"><ReturnsTable rows={rows} inRupees={inRupees} /></div>
            </section>
            <section aria-labelledby="years" className="mt-12 scroll-mt-28">
              <SectionHeading id="years" title="Year by year" subtitle="Change over each calendar year. Deeper colour means a larger move." />
              <div className="mt-4"><YearMatrix rows={rows} inRupees={inRupees} /></div>
            </section>
            <p className="mt-6 text-xs text-muted-foreground">
              Prices from Yahoo Finance, worked out once a night, before dividends, tax and charges. Past returns say nothing certain about future ones. See also <Link to="/global-markets" className="underline underline-offset-4 hover:text-secondary">all world markets</Link>.
            </p>
          </>
        )}
      </main>
      <FAQ title="Common questions" subtitle="About comparing world markets." items={FAQS} />
      <Footer />
      <WhatsAppButton />
    </div>
  );
}
