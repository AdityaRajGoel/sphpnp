import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import DataPageShell from "@/components/DataPageShell";
import DownloadCsv from "@/components/DownloadCsv";
import { Figure, Loaded, monthYear, Section } from "@/components/economy/parts";
import { axisTick, CHART, tooltipStyle, yAxisWidth } from "@/components/markets/chart-kit";
import { Card } from "@/components/ui/card";
import { useStackTable } from "@/hooks/use-stack-table";
import { signedPercent } from "@/lib/format-market";
import { activityYears, againstAverage, loadActivityDays, loadActivityMonths, loadBusiestDays, tradeSize, type ActivityDay, type ActivityMonth, type ActivityYear } from "@/lib/market-activity";
import { breadthHistory, istToday, shareCount, shortDate } from "@/lib/market-data";
import { isPrerender } from "@/lib/prerender";

const PATH = "/markets/activity";
const STALE_MS = 30 * 60_000;
/** Twenty sessions in the table, and one more to set the newest beside. */
const SESSIONS = 21;
const BUSIEST = 10;
const LAKH_CRORE = 100_000;

const croreText = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")} Cr`;
const lakhCrore = (v: number | null) => (v === null ? "—" : `₹${(v / LAKH_CRORE).toFixed(1)} L Cr`);
const rupees = (v: number | null) => (v === null ? "—" : `₹${Math.round(v).toLocaleString("en-IN")}`);
const thousandCrore = (v: number) => String(Math.round(v / 1000));

const FAQ = [
  { q: "What does traded value mean?", a: "It is the price of every share bought that day on NSE's cash market, added up. Each trade is counted once. Futures and options are not in it." },
  { q: "What is the total market value?", a: "NSE takes each listed company's share price times its number of shares, and adds them up. It rises with prices, and also when new companies list." },
  { q: "Why are some days far busier than others?", a: "Month-end expiry of futures and options, changes to a large index, and block trades all add to a day's total. The file gives the total and not the reason." },
  { q: "Are weekend sessions included?", a: "No. NSE sometimes trades on a weekend, for Diwali or a Budget, and those short or special sessions are left out here." },
];

function ActivityCharts({ months }: { months: ActivityMonth[] }) {
  const daily = months.map((m) => ({ month: m.month, value: m.value_cr / m.sessions }));
  const worth = months.filter((m) => m.market_cap_cr !== null).map((m) => ({ month: m.month, value: m.market_cap_cr! }));
  const width = yAxisWidth(daily.map((d) => d.value), thousandCrore);
  const year = (iso: string) => iso.slice(0, 4);
  const ticks = daily.filter((d) => d.month.slice(5, 7) === "01").map((d) => d.month);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="min-w-0 p-4 sm:p-5">
        <h3 className="font-semibold">Value traded in a day</h3>
        <p className="text-xs text-muted-foreground">Average of each month, in thousand crore rupees.</p>
        <div className="mt-4 h-64" role="img" aria-label={`Average value traded in a day, by month, from ${monthYear(daily[0].month)} to ${monthYear(daily[daily.length - 1].month)}`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={daily} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 3" />
              <XAxis dataKey="month" ticks={ticks} tick={axisTick} tickFormatter={year} minTickGap={12} tickLine={false} axisLine={false} />
              <YAxis tick={axisTick} tickFormatter={thousandCrore} width={width} tickLine={false} axisLine={false} />
              <Tooltip {...tooltipStyle} labelFormatter={(iso: string) => monthYear(iso)} formatter={(v: number) => [croreText(v), "Average a day"]} />
              <Line dataKey="value" stroke={CHART.primary} strokeWidth={1.5} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card className="min-w-0 p-4 sm:p-5">
        <h3 className="font-semibold">Total market value</h3>
        <p className="text-xs text-muted-foreground">All companies on NSE at the end of each month, in lakh crore rupees.</p>
        <div className="mt-4 h-64" role="img" aria-label={`Total market value by month, from ${lakhCrore(worth[0]?.value ?? null)} to ${lakhCrore(worth[worth.length - 1]?.value ?? null)}`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={worth} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 3" />
              <XAxis dataKey="month" ticks={ticks} tick={axisTick} tickFormatter={year} minTickGap={12} tickLine={false} axisLine={false} />
              <YAxis tick={axisTick} tickFormatter={(v: number) => String(Math.round(v / LAKH_CRORE))} width={44} tickLine={false} axisLine={false} />
              <Tooltip {...tooltipStyle} labelFormatter={(iso: string) => monthYear(iso)} formatter={(v: number) => [lakhCrore(v), "Market value"]} />
              <Line dataKey="value" stroke={CHART.primary} strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}

const HEAD = "num bg-muted px-3";
const FIRST = "sticky left-0 z-[3] bg-muted px-3 text-left";
const SIDE = "sticky left-0 z-[1] bg-card px-3 text-left font-medium";

function YearTable({ years, thisYear }: { years: ActivityYear[]; thisYear: number }) {
  const ref = useStackTable();
  return (
    <Card className="overflow-x-auto p-0 [contain:paint]">
      <table ref={ref} className="stack-table data-table w-full min-w-[40rem] text-sm tabular-nums">
        <caption className="sr-only">NSE cash market by calendar year</caption>
        <thead><tr>
          <th scope="col" className={FIRST}>Year</th><th scope="col" className={HEAD}>Value a day</th><th scope="col" className={HEAD}>Against the year before</th>
          <th scope="col" className={HEAD}>Trades a day</th><th scope="col" className={HEAD}>Average trade</th><th scope="col" className={HEAD}>Market value at the end</th>
        </tr></thead>
        <tbody>{years.map((y) => (
          <tr key={y.year}>
            <th scope="row" className={SIDE}>{y.year}{y.year === thisYear && <span className="font-normal text-muted-foreground"> so far</span>}</th>
            <td className="num px-3">{croreText(y.daily_cr)}</td>
            <td className="num px-3">{y.change === null ? "—" : signedPercent(y.change, 0)}</td>
            <td className="num px-3">{shareCount(y.daily_trades)}</td>
            <td className="num px-3">{rupees(y.trade_rupees)}</td>
            <td className="num px-3">{lakhCrore(y.market_cap_cr)}</td>
          </tr>
        ))}</tbody>
      </table>
    </Card>
  );
}

type Breadth = Map<string, { advances: number; declines: number }>;

function DayTable({ days, caption, breadth }: { days: ActivityDay[]; caption: string; breadth?: Breadth }) {
  const ref = useStackTable();
  return (
    <Card className="overflow-x-auto p-0 [contain:paint]">
      <table ref={ref} className={`stack-table data-table w-full text-sm tabular-nums ${breadth ? "min-w-[40rem]" : "min-w-[30rem]"}`}>
        <caption className="sr-only">{caption}</caption>
        <thead><tr>
          <th scope="col" className={FIRST}>Date</th><th scope="col" className={HEAD}>Value traded</th><th scope="col" className={HEAD}>Trades</th>
          <th scope="col" className={HEAD}>Average trade</th>
          {breadth && <><th scope="col" className={HEAD}>Stocks up</th><th scope="col" className={HEAD}>Stocks down</th></>}
        </tr></thead>
        <tbody>{days.map((d) => {
          const moved = breadth?.get(d.trade_date);
          return (
            <tr key={d.trade_date}>
              <th scope="row" className={SIDE}>{shortDate(d.trade_date)}</th>
              <td className="num px-3">{croreText(d.value_cr)}</td>
              <td className="num px-3">{shareCount(d.trades)}</td>
              <td className="num px-3">{rupees(tradeSize(d.value_cr, d.trades))}</td>
              {breadth && <><td className="num px-3">{moved?.advances.toLocaleString("en-IN") ?? "—"}</td><td className="num px-3">{moved?.declines.toLocaleString("en-IN") ?? "—"}</td></>}
            </tr>
          );
        })}</tbody>
      </table>
    </Card>
  );
}

const columns = [
  { header: "Month", value: (m: ActivityMonth) => m.month.slice(0, 7) }, { header: "Sessions", value: (m: ActivityMonth) => m.sessions },
  { header: "Value traded (Rs crore)", value: (m: ActivityMonth) => m.value_cr.toFixed(2) }, { header: "Average a day (Rs crore)", value: (m: ActivityMonth) => (m.value_cr / m.sessions).toFixed(2) },
  { header: "Trades", value: (m: ActivityMonth) => m.trades }, { header: "Market value at month end (Rs crore)", value: (m: ActivityMonth) => m.market_cap_cr },
];

/** /markets/activity: how much is traded on NSE's cash market, by session, month and year. */
export default function MarketActivityPage() {
  const live = !isPrerender();
  const recent = useQuery({ queryKey: ["activity-days"], queryFn: () => loadActivityDays(SESSIONS), staleTime: STALE_MS, enabled: live });
  const months = useQuery({ queryKey: ["activity-months"], queryFn: loadActivityMonths, staleTime: STALE_MS, enabled: live });
  const busiest = useQuery({ queryKey: ["activity-busiest"], queryFn: () => loadBusiestDays(BUSIEST), staleTime: STALE_MS, enabled: live });
  const moves = useQuery({ queryKey: ["breadth-history", SESSIONS], queryFn: () => breadthHistory(SESSIONS), staleTime: STALE_MS, enabled: live });
  const days = recent.data ?? [], newest = days[0], history = months.data ?? [];
  const against = newest ? againstAverage(days) : null;
  const breadth: Breadth = new Map((moves.data ?? []).map((b) => [b.trade_date, b]));
  return (
    <DataPageShell
      seoTitle="NSE Turnover and Market Value: Daily, Monthly, Yearly"
      seoDescription="Value and number of trades on NSE's cash market and the total value of its companies, by day, month and year since 2016, with the busiest days."
      path={PATH} title="How much is traded on NSE" crumb="Market activity"
      description="Value and number of trades on the cash market, and what all its companies are worth, since 2016."
      faq={FAQ}
      actions={<DownloadCsv rows={history} filename="nse-market-activity" columns={columns} />}
    >
      <Section id="latest" title="The last session" subtitle="Shares only. Futures and options are not counted.">
        <Loaded live={live} query={recent} empty={!newest} emptyText="Figures appear after the first collection from NSE." height="h-28">
          {newest && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Figure label="Value traded" value={croreText(newest.value_cr)} note={shortDate(newest.trade_date)} />
              <Figure label="Against the 20 sessions before" value={against === null ? "—" : signedPercent(against, 0)} note="their average value" />
              <Figure label="Trades" value={shareCount(newest.trades)} note={`${rupees(tradeSize(newest.value_cr, newest.trades))} each on average`} />
              <Figure label="Total market value" value={lakhCrore(newest.market_cap_cr)} note="all companies on NSE" />
            </div>
          )}
        </Loaded>
      </Section>
      <Section id="by-month" title="Month by month" subtitle="Trading and market value since 2016.">
        <Loaded live={live} query={months} empty={history.length === 0} emptyText="Figures appear after the first collection from NSE." height="h-80">
          <ActivityCharts months={history} />
        </Loaded>
      </Section>
      <Section id="by-year" title="Year by year" subtitle="Averages over the year's sessions. A year is set beside the one before once it has 20.">
        <Loaded live={live} query={months} empty={history.length === 0} emptyText="Figures appear after the first collection from NSE." height="h-96">
          <YearTable years={activityYears(history)} thisYear={Number(istToday().slice(0, 4))} />
        </Loaded>
      </Section>
      <Section id="recent" title="The last 20 sessions" subtitle="With the number of stocks that closed higher and lower." link={{ to: "/daily", label: "Each day in full" }}>
        <Loaded live={live} query={recent} empty={days.length === 0} emptyText="Figures appear after the first collection from NSE." height="h-[32rem]">
          <DayTable days={days.slice(0, SESSIONS - 1)} caption="The last 20 sessions on NSE" breadth={breadth} />
        </Loaded>
      </Section>
      <Section id="busiest" title="The busiest days" subtitle="The ten sessions since 2016 with the most value traded.">
        <Loaded live={live} query={busiest} empty={!busiest.data?.length} emptyText="Figures appear after the first collection from NSE." height="h-80">
          <DayTable days={busiest.data ?? []} caption="The ten busiest sessions on NSE since 2016" />
        </Loaded>
      </Section>
      <p className="mt-8 text-xs text-muted-foreground">
        Source: NSE market activity file, each trading evening. Stocks up and down are counted in NSE&apos;s EQ and BE series. Information only, not investment advice. See also{" "}
        <Link to="/markets/delivery" className="underline underline-offset-4 hover:text-secondary">most active stocks and delivery</Link> and{" "}
        <Link to="/fii-dii-data" className="underline underline-offset-4 hover:text-secondary">FII and DII data</Link>.
      </p>
    </DataPageShell>
  );
}
