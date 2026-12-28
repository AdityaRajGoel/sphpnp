import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import { SectionHeading } from "@/components/markets/chart-kit";
import FundNavChart from "@/components/mutual-funds/FundNavChart";
import SchemeTable from "@/components/nps/SchemeTable";
import { Card } from "@/components/ui/card";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { Skeleton } from "@/components/ui/skeleton";
import CalendarYears from "@/components/world/CalendarYears";
import Figures from "@/components/world/Figures";
import { maxDrawdown, volatility } from "@/lib/commodity-research";
import { plainNumber, signedPercent } from "@/lib/format-market";
import { calendarYearReturns, navCloses, navText } from "@/lib/fund-page";
import { shortDate } from "@/lib/market-data";
import { ASSET_CLASS, PLAN_LABEL, SCHEME_A_CLOSED, loadNpsNavs, loadNpsSchemes, npsDescription, npsFunds, npsPath, npsTitle, sameScheme, type NpsFund } from "@/lib/nps";
import NotFound from "@/pages/NotFound";

const STALE_MS = 60 * 60_000;
const TRAIL = [{ name: "NPS", url: "/nps" }];
const FAQ = [
  { q: "Why are the returns of the same scheme so close between managers?", a: "Every pension fund manager runs the fixed schemes under one set of investment rules from the regulator, PFRDA. What differs is which securities each one picks within them, and its charge." },
  { q: "What is the difference between the plans?", a: "They hold the same investments. NPS Trust publishes a separate NAV for subscribers who joined through a Point of Presence, for those who joined directly, and for government staff who chose their own scheme, because the charges differ." },
  { q: "Are the returns before or after charges?", a: "The NAV is after the manager's fee. Account charges are taken by selling units, so they do not show in the NAV." },
];

function Record({ fund }: { fund: NpsFund }) {
  const plan = fund.plans[0];
  const history = useQuery({ queryKey: ["nps-navs", plan.scheme_id], queryFn: () => loadNpsNavs(plan), staleTime: STALE_MS });
  const navs = useMemo(() => history.data ?? [], [history.data]);
  const closes = useMemo(() => navCloses(navs), [navs]);
  const years = useMemo(() => calendarYearReturns(navs), [navs]);
  const fall = maxDrawdown(closes);
  return (
    <section aria-labelledby="record" className="mt-10">
      <SectionHeading id="record" title="NAV history" subtitle={fund.plans.length > 1 ? "For subscribers who joined through a Point of Presence. The other plans move the same way." : "What one unit was worth on each day."} />
      <div className="mt-4">
        {history.isPending ? <Skeleton className="h-[22.5rem] w-full" />
          : navs.length > 1 ? <FundNavChart navs={navs} name={fund.name} />
            : <Card className="p-6 text-sm text-muted-foreground">{history.isError ? "The NAV history could not be loaded. Please try again shortly." : "This scheme has no NAV history yet."}</Card>}
      </div>
      {closes.length > 1 && (
        <div className="mt-3"><Figures label="Risk" figures={[
          { label: "Yearly swing, past year", value: plainNumber(volatility(closes, 1), 1, "%"), note: "Volatility of daily NAV changes" },
          { label: "Yearly swing, three years", value: plainNumber(volatility(closes, 3), 1, "%"), note: "Volatility of daily NAV changes" },
          { label: "Deepest fall", value: fall && fall.pct < 0 ? signedPercent(fall.pct, 1) : null, note: fall ? `${shortDate(fall.peakDate)} to ${shortDate(fall.troughDate)}` : undefined },
          { label: "NAV record starts", value: shortDate(closes[0].trade_date) },
        ]} /></div>
      )}
      {years.size > 0 && <><h3 className="mb-3 mt-6 text-base font-semibold">Year by year</h3><CalendarYears caption={`${fund.name}, calendar year returns`} columns={[{ name: fund.name, values: years }]} neutral /></>}
    </section>
  );
}

/**
 * /nps/:slug: one pension scheme of one manager, its plans together, its record, and the
 * same scheme as the other managers run it. Research only: nothing here opens an NPS account.
 */
export default function NpsSchemePage() {
  const { slug = "" } = useParams();
  const query = useQuery({ queryKey: ["nps-schemes"], queryFn: loadNpsSchemes, staleTime: STALE_MS });
  const funds = useMemo(() => npsFunds(query.data ?? []), [query.data]);
  const fund = funds.find((f) => f.slug === slug);
  if (query.data && !fund) return <NotFound />;
  if (!fund) {
    return (
      <DataPageShell path={npsPath(slug)} seoTitle="NPS Scheme: NAV and Returns" seoDescription="A National Pension System scheme's NAV, returns and record beside the other pension fund managers." title="NPS scheme" crumb="NPS scheme" trail={TRAIL} description="NAV, returns and record.">
        <div data-list-state={query.isError ? "error" : "loading"}>
          {query.isError ? <Card className="p-8 text-center text-sm text-muted-foreground">NPS data could not be loaded. Please try again shortly.</Card>
            : <div className="space-y-4" aria-busy="true"><LoadingNotice label="Loading the scheme" /><Skeleton className="h-96 w-full" /></div>}
        </div>
      </DataPageShell>
    );
  }
  const plan = fund.plans[0];
  const peers = sameScheme(funds, fund);
  const others = funds.filter((f) => f.manager === fund.manager && f.slug !== fund.slug);
  return (
    <DataPageShell
      path={npsPath(fund.slug)} seoTitle={npsTitle(fund)} seoDescription={npsDescription(fund)} title={fund.name} crumb={fund.name} trail={TRAIL} faq={FAQ}
      description={fund.asset_class ? ASSET_CLASS[fund.asset_class].desc : "A National Pension System scheme: its NAV, its record and its plans."}
    >
      <div data-list-state="ready">
        {fund.closed && <Card className="mb-6 p-4 text-sm">Asset class A was discontinued on {shortDate(SCHEME_A_CLOSED)}. The figures here end with its last NAV.</Card>}
        <Figures label="Key figures" figures={[
          { label: fund.closed ? "Last NAV" : "NAV", value: navText(plan.nav), note: shortDate(plan.nav_date) },
          { label: "Day change", value: signedPercent(plan.ret_1d) },
          { label: "1 month", value: signedPercent(plan.ret_1m) },
          { label: "3 months", value: signedPercent(plan.ret_3m) },
          { label: "6 months", value: signedPercent(plan.ret_6m) },
          { label: "1 year", value: signedPercent(plan.ret_1y) },
          { label: "3 years p.a.", value: signedPercent(plan.ret_3y) },
          { label: "5 years p.a.", value: signedPercent(plan.ret_5y) },
        ]} />

        {fund.plans.length > 1 && (
          <section aria-labelledby="plans" className="mt-10">
            <SectionHeading id="plans" title="Its plans" subtitle="The same investments with different charges." />
            <div className="mt-4"><SchemeTable caption={`Plans of ${fund.name}`} first="Plan" rows={fund.plans.map((p) => ({ key: p.scheme_id, name: PLAN_LABEL[p.plan], note: p.scheme_id, scheme: p }))} /></div>
          </section>
        )}

        <Record fund={fund} />

        {peers.length > 1 && (
          <section aria-labelledby="same" className="mt-10">
            <SectionHeading id="same" title="The same scheme at every manager" subtitle="In alphabetical order, one plan of each." />
            <div className="mt-4"><SchemeTable caption={`${fund.scheme}, every pension fund manager`} first="Pension fund manager" rows={peers.map((f) => ({
              key: f.slug, name: f.manager, note: f.slug === fund.slug ? "this page" : undefined, to: f.slug === fund.slug ? undefined : npsPath(f.slug), own: f.slug === fund.slug, scheme: f.plans[0],
            }))} /></div>
          </section>
        )}

        {others.length > 0 && (
          <section aria-labelledby="others" className="mt-10">
            <SectionHeading id="others" title={`More from ${fund.manager}`} />
            <ul className="mt-4 flex flex-wrap gap-2">
              {others.map((f) => <li key={f.slug}><Link to={npsPath(f.slug)} className="inline-flex min-h-10 items-center rounded-full border px-4 text-sm transition-colors hover:border-secondary hover:text-secondary">{f.scheme}</Link></li>)}
            </ul>
          </section>
        )}

        <p className="mt-8 rounded-md bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
          NAVs from NPS Trust. Up to a year the change is absolute; three and five years are annualised. NPS returns are market-linked and not guaranteed. Past performance is not a guide to future returns. For information only, not investment advice.
        </p>
      </div>
    </DataPageShell>
  );
}
