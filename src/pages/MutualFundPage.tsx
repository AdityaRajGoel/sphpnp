import { useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import FollowsIndex from "@/components/links/FollowsIndex";
import FundNavChart from "@/components/mutual-funds/FundNavChart";
import { SectionHeading } from "@/components/markets/chart-kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { segmentItem, segmentTrack } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { AutoTerm } from "@/components/ui/term";
import CalendarYears from "@/components/world/CalendarYears";
import Figures from "@/components/world/Figures";
import { useStackTable } from "@/hooks/use-stack-table";
import { maxDrawdown, volatility } from "@/lib/commodity-research";
import { isCrawler } from "@/lib/crawler";
import { plainNumber, signedNumber, signedPercent } from "@/lib/format-market";
import {
  calendarYearReturns, categoryFund, comparable, compareWithCategory, fundDescription, fundPath, fundTitle, isEtf, loadFund, navCloses, navText, otherFunds, pageOf,
  type Fund, type FundRow,
} from "@/lib/fund-page";
import { INDEX_FUND_CATEGORIES, indexOfFundName } from "@/lib/index-followers";
import { shortDate } from "@/lib/market-data";
import { cleanFundName, getFundHistory } from "@/lib/mutual-funds";
import { isPrerender } from "@/lib/prerender";
import NotFound from "@/pages/NotFound";

const STALE_MS = 60 * 60_000;
const PEERS = 10;
const tone = (v: number | null) => (v === null ? "text-muted-foreground" : v >= 0 ? "text-gain" : "text-destructive");
const cell = "px-3 py-2.5 text-right tabular-nums";
const TRAIL = [{ name: "Mutual funds", url: "/mutual-funds" }];

const faqOf = (fund: Fund) => [
  { q: "How are the returns worked out?", a: "From NAVs alone: the change in NAV up to a year, and the compound yearly rate over three and five years. They are before tax and exit load, and after the fund's own costs, which the NAV already carries." },
  { q: "What is the category median?", a: `The middle return when every ${categoryFund(fund.category)} with a record that long is put in order. Half did better and half did worse. Direct plans are compared with direct plans only, because regular plans cost more.` },
  { q: "Why do the direct and regular plans have different NAVs?", a: "They hold the same portfolio. The regular plan also pays the distributor's commission out of the fund, so its NAV grows more slowly." },
  { q: "Can I buy this fund through Rajat Finance?", a: "No. Rajat Finance is not an AMFI-registered mutual fund distributor. This page is for research only." },
];

function PlanTable({ fund }: { fund: Fund }) {
  const ref = useStackTable();
  const etf = isEtf(fund.direct ?? fund.regular!);
  const plans = [fund.direct, fund.regular, ...fund.others].filter((p): p is FundRow => p !== null);
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">Plans of {fund.name}</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr><th scope="col" className="px-4 py-2.5 text-left font-medium">Plan</th>
            {["NAV", "1 year", "3 years p.a.", "5 years p.a.", "Scheme code", "ISIN"].map((h) => <th key={h} scope="col" className="px-3 py-2.5 text-right font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {plans.map((p) => (
            <tr key={p.scheme_code} className="border-t">
              <th scope="row" className="px-4 py-2.5 text-left font-medium">
                {etf ? "Exchange-traded" : p.plan === "direct" ? "Direct" : "Regular"}
                {fund.others.includes(p) && <span className="block text-xs text-muted-foreground">Another plan AMFI lists under this name</span>}
              </th>
              <td className={cell}>{navText(p.nav)}</td>
              <td className={`${cell} ${tone(p.ret_1y)}`}>{signedPercent(p.ret_1y)}</td>
              <td className={`${cell} ${tone(p.ret_3y)}`}>{signedPercent(p.ret_3y)}</td>
              <td className={`${cell} ${tone(p.ret_5y)}`}>{signedPercent(p.ret_5y)}</td>
              <td className={cell}>{p.scheme_code}</td>
              <td className={`stack-wide ${cell}`}>{p.isin ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function CategoryTable({ own, peers, category }: { own: FundRow; peers: FundRow[]; category: string }) {
  const ref = useStackTable();
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">Returns beside the {category} median</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr><th scope="col" className="px-4 py-2.5 text-left font-medium">Period</th>
            {["This fund", "Category median", "Difference", "Place in category"].map((h) => <th key={h} scope="col" className="px-3 py-2.5 text-right font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {compareWithCategory(own, peers).filter((r) => r.fund !== null).map((r) => (
            <tr key={r.key} className="border-t">
              <th scope="row" className="px-4 py-2.5 text-left font-medium">{r.label}</th>
              <td className={`${cell} font-semibold ${tone(r.fund)}`}>{signedPercent(r.fund)}</td>
              <td className={cell}>{signedPercent(r.median)}</td>
              {/* On a phone the two figures beside it say this already, and leaving it out keeps a period to one line. */}
              <td className={`${cell} max-md:!hidden`}>{r.median === null ? "—" : signedNumber(r.fund! - r.median, 2, " pts")}</td>
              <td className={cell}>{r.position} of {r.of}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function PeerTable({ own, peers }: { own: FundRow; peers: FundRow[] }) {
  const ref = useStackTable();
  const [shown, setShown] = useState(PEERS);
  const rows = useMemo(() => comparable(own, peers).filter((p) => p.slug !== own.slug).sort((a, b) => cleanFundName(a.scheme_name).localeCompare(cleanFundName(b.scheme_name))), [own, peers]);
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="peers" className="mt-10">
      <SectionHeading id="peers" title={otherFunds(own.fund_category)} subtitle="In alphabetical order, with the same measures." />
      <Card className="mt-4 overflow-x-auto p-0">
        <table ref={ref} className="stack-table w-full text-sm">
          <caption className="sr-only">{otherFunds(own.fund_category)}</caption>
          <thead className="bg-muted/40 text-xs text-muted-foreground">
            <tr><th scope="col" className="px-4 py-2.5 text-left font-medium">Fund</th>
              {["1 year", "3 years p.a.", "5 years p.a."].map((h) => <th key={h} scope="col" className="px-3 py-2.5 text-right font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((p) => (
              <tr key={p.scheme_code} className="border-t hover:bg-muted/30">
                <th scope="row" className="px-4 py-2.5 text-left font-medium"><Link to={pageOf(p)} className="hover:text-secondary hover:underline underline-offset-2">{cleanFundName(p.scheme_name)}</Link></th>
                {([p.ret_1y, p.ret_3y, p.ret_5y]).map((v, i) => <td key={i} className={`${cell} ${tone(v)}`}>{signedPercent(v)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {rows.length > shown && <Button variant="outline" className="mt-3" onClick={() => setShown(rows.length)}>Show all {rows.length}</Button>}
    </section>
  );
}

function History({ row, name }: { row: FundRow; name: string }) {
  // The history comes from outside, so only a reader's own visit asks for it: never a crawler or the site build.
  const wanted = !isPrerender() && !isCrawler();
  const history = useQuery({ queryKey: ["mf-history", row.scheme_code], queryFn: () => getFundHistory(row.scheme_code), enabled: wanted, staleTime: 6 * STALE_MS, retry: 1 });
  const navs = history.data?.navs;
  const closes = useMemo(() => navCloses(navs ?? []), [navs]);
  const years = useMemo(() => calendarYearReturns(navs ?? []), [navs]);
  const fall = useMemo(() => maxDrawdown(closes), [closes]);
  if (!navs) return history.isError
    ? <Card className="p-6 text-sm text-muted-foreground">The NAV history could not be loaded just now. The figures above come from AMFI's daily file and are not affected.</Card>
    : <Skeleton className="h-[22.5rem] w-full" />;
  if (navs.length < 2) return null;
  return (
    <>
      <FundNavChart navs={navs} name={name} />
      <h3 className="mt-6 text-base font-semibold">How much it moves</h3>
      <div className="mt-3">
        <Figures label="Risk" figures={[
          { label: "Yearly swing, past year", value: plainNumber(volatility(closes, 1), 1, "%"), note: "Volatility of daily NAV changes" },
          { label: "Yearly swing, three years", value: plainNumber(volatility(closes, 3), 1, "%"), note: "Volatility of daily NAV changes" },
          { label: "Deepest fall", value: fall && fall.pct < 0 ? signedPercent(fall.pct, 1) : null, note: fall ? `${shortDate(fall.peakDate)} to ${shortDate(fall.troughDate)}` : undefined },
          { label: "NAV record starts", value: shortDate(navs[0].date), note: `At ${navText(navs[0].nav)}` },
        ]} />
      </div>
      {years.size > 0 && <><h3 className="mb-3 mt-6 text-base font-semibold">Year by year</h3><CalendarYears caption={`${name}, calendar year returns`} columns={[{ name, values: years }]} neutral /></>}
    </>
  );
}

/**
 * /mutual-funds/:slug: one fund, its plans side by side, its returns beside the category
 * median, and its NAV history. Research only: no order, no distributor link, no rating.
 */
export default function MutualFundPage() {
  const { slug = "" } = useParams();
  const [plan, setPlan] = useState<"direct" | "regular">("direct");
  const query = useQuery({ queryKey: ["mf-fund", slug], queryFn: () => loadFund(slug), staleTime: STALE_MS });
  if (query.data === null) return <NotFound />;
  const fund = query.data?.fund;
  if (!fund) {
    return (
      <DataPageShell path={fundPath(slug)} seoTitle="Mutual fund: NAV and returns" seoDescription="A mutual fund's NAV, returns and category median, from AMFI's daily files." title="Mutual fund" description="NAV, returns and category median." crumb="Fund" trail={TRAIL}>
        <div data-list-state={query.isError ? "error" : "loading"}>
          {query.isError ? <Card className="p-8 text-center text-sm text-muted-foreground">This fund could not be loaded. Please try again shortly.</Card>
            : <div className="space-y-4" aria-busy="true"><LoadingNotice label="Loading the fund" /><Skeleton className="h-96 w-full" /></div>}
        </div>
      </DataPageShell>
    );
  }
  const own = (plan === "direct" ? fund.direct ?? fund.regular : fund.regular ?? fund.direct)!;
  if (own.nse_symbol) return <Navigate to={pageOf(own)} replace />;
  const etf = isEtf(own);
  return (
    <DataPageShell
      path={fundPath(slug)} seoTitle={fundTitle(fund.name)} seoDescription={fundDescription(fund)} title={fund.name} crumb={fund.name} trail={TRAIL} faq={faqOf(fund)}
      description={`${[fund.amc, categoryFund(fund.category)].filter(Boolean).join(" · ")}. NAV, returns beside its category, and how it has moved.`}
    >
      <div data-list-state="ready">
        {fund.direct && fund.regular && !etf && (
          <div role="group" aria-label="Plan" className={`${segmentTrack} mb-4`}>
            {(["direct", "regular"] as const).map((p) => <button key={p} type="button" aria-pressed={plan === p} className={segmentItem(plan === p)} onClick={() => setPlan(p)}>{p === "direct" ? "Direct plan" : "Regular plan"}</button>)}
          </div>
        )}
        <Figures label="Key figures" figures={[
          { label: "NAV", value: navText(own.nav), note: shortDate(own.nav_date) },
          { label: "1 year", value: signedPercent(own.ret_1y) }, { label: "3 years p.a.", value: signedPercent(own.ret_3y) }, { label: "5 years p.a.", value: signedPercent(own.ret_5y) },
        ]} />
        {INDEX_FUND_CATEGORIES.includes(fund.category) && <FollowsIndex indexName={indexOfFundName(own.scheme_name, fund.amc)} />}

        <section aria-labelledby="against" className="mt-10">
          <SectionHeading id="against" title="Beside its category" subtitle={`Every ${categoryFund(fund.category)}${etf ? "" : `'s ${own.plan} plan`} with a record that long.`} />
          <div className="mt-4"><CategoryTable own={own} peers={query.data!.peers} category={fund.category} /></div>
          <p className="mt-2 text-xs text-muted-foreground"><AutoTerm>Place counts from the highest return down, and describes the past only.</AutoTerm></p>
        </section>

        <section aria-labelledby="nav-history" className="mt-10">
          <SectionHeading id="nav-history" title="NAV history" subtitle="Growth option, before tax and exit load." />
          <div className="mt-4"><History row={own} name={fund.name} /></div>
        </section>

        <section aria-labelledby="plans" className="mt-10">
          <SectionHeading id="plans" title={etf ? "Identifiers" : "Plans"} subtitle="As AMFI lists them, growth option." />
          <div className="mt-4"><PlanTable fund={fund} /></div>
        </section>

        <PeerTable own={own} peers={query.data!.peers} />

        <p className="mt-8 rounded-md bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
          Mutual fund investments are subject to market risks, read all scheme related documents carefully. Past performance may or may not be sustained in future and is not a guarantee of future returns.
          Source: AMFI's daily NAV file and NAV history report; the chart's history from mfapi.in, which republishes AMFI's NAVs.
        </p>
      </div>
    </DataPageShell>
  );
}
