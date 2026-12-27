import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { HeaderStat } from "@/components/PageHeader";
import { SectionHeading } from "@/components/markets/chart-kit";
import { Button } from "@/components/ui/button";
import LinkTabs from "@/components/world/LinkTabs";
import StocksTable, { ListNotice } from "@/components/world/StocksTable";
import WorldPage, { stateOf } from "@/components/world/WorldPage";
import { useCountryMarket } from "@/hooks/use-country-market";
import { istToday } from "@/lib/market-data";
import { addDays, isIsoDate, weekStart } from "@/lib/results-calendar";
import { firstResultsDay, resultsBetween, type ListedStock, type StockColumn } from "@/lib/world-stocks";
import NotFound from "@/pages/NotFound";

const WEEKS = 8;
const SHOWN_A_DAY = 15;
const COLUMNS: StockColumn[] = ["price", "cap", "year", "pe", "results"];
const inUtc = (iso: string, options: Intl.DateTimeFormatOptions) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { ...options, timeZone: "UTC" });
const dayMonth = (iso: string) => inUtc(iso, { day: "numeric", month: "short" });

/** One day's companies, the largest first, the rest behind a button. */
function ResultsDay({ day, stocks, withMarket }: { day: string; stocks: ListedStock[]; withMarket: boolean }) {
  const [all, setAll] = useState(false);
  const shown = all ? stocks : stocks.slice(0, SHOWN_A_DAY);
  const heading = inUtc(day, { weekday: "long", day: "numeric", month: "long" });
  return (
    <section aria-labelledby={`day-${day}`} className="mt-10 scroll-mt-28 first:mt-0">
      <SectionHeading id={`day-${day}`} title={heading} subtitle={`${stocks.length} ${stocks.length === 1 ? "company" : "companies"}, largest first.`} />
      <div className="mt-4"><StocksTable caption={`Results due on ${heading}`} rows={shown} columns={COLUMNS} withMarket={withMarket} /></div>
      {shown.length < stocks.length && <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => setAll(true)}>Show all {stocks.length}</Button>}
    </section>
  );
}

/** /global-markets/results for the world, /global-markets/:market/results for one country: who reports, week by week. */
export default function WorldResultsPage() {
  const { market, missing, place } = useCountryMarket();
  const [params] = useSearchParams();
  const today = istToday();
  const weeks = Array.from({ length: WEEKS }, (_, i) => addDays(weekStart(today), i * 7));
  const asked = params.get("week");
  const picked = isIsoDate(asked) && weeks.includes(asked) ? asked : null;
  // Around New Year nobody reports, so without a choice the page opens on the first week that has something in it.
  const next = useQuery({ queryKey: ["world-first-results", market?.slug ?? "all", today], queryFn: () => firstResultsDay(today, addDays(weeks[WEEKS - 1], 6), market?.slug), enabled: !missing && !picked, staleTime: 60 * 60_000 });
  const week = picked ?? (next.data ? weekStart(next.data) : weeks[0]);
  const [from, to] = [week < today ? today : week, addDays(week, 6)];
  const found = useQuery({ queryKey: ["world-results", market?.slug ?? "all", from, to], queryFn: () => resultsBetween(from, to, market?.slug), enabled: !missing && (!!picked || !next.isLoading), staleTime: 60 * 60_000 });
  if (missing) return <NotFound />;

  const days = [...new Set((found.data ?? []).map((s) => s.next_results!))];
  const name = market ? `${market.label} results calendar` : "Global results calendar";
  return (
    <WorldPage
      title={name}
      seoTitle={market ? `${market.label} Results Calendar: Company Earnings Dates` : "Global Results Calendar: Company Earnings Dates"}
      description={`Which companies in ${place} report results in the next eight weeks, day by day, with size, price in rupees and P/E, and whether the date is confirmed.`}
      market={market}
      crumb="Results"
      state={next.isLoading ? "loading" : stateOf(found)}
      stats={found.data && <HeaderStat label={`${dayMonth(from)} to ${dayMonth(to)}`} value={`${found.data.length} ${found.data.length === 1 ? "company" : "companies"}`} />}
      faq={[
        { q: "Are these dates certain?", a: "Not all of them. A date marked expected is worked out from when the company reported in earlier years, and moves once the company announces its own. Dates without the mark come from the company." },
        { q: "Which day is a date in?", a: "The date where the company is based. A US company that reports after its market closes does so early the next morning in India." },
        { q: "Where are Indian companies?", a: "On the Indian results calendar, which takes board-meeting dates from NSE and BSE." },
      ]}
    >
      <LinkTabs label="Weeks" tabs={weeks.map((w, i) => ({ key: w, label: i === 0 ? "This week" : `From ${dayMonth(w)}`, to: { search: `week=${w}` }, current: w === week }))} />
      <div className="mt-8">
        <ListNotice query={{ isLoading: next.isLoading || found.isLoading, data: found.data }} empty={`No company on our list in ${place} has a results date from ${dayMonth(from)} to ${dayMonth(to)}. Try a later week.`} />
        {days.map((day) => <ResultsDay key={day} day={day} stocks={found.data!.filter((s) => s.next_results === day)} withMarket={!market} />)}
      </div>
    </WorldPage>
  );
}
