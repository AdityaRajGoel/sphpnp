import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { SectionHeading } from "@/components/markets/chart-kit";
import FactsTable, { type FactRow } from "@/components/world/FactsTable";
import Figures, { type Figure } from "@/components/world/Figures";
import { changeIn, getReport, monthName, type CompanySales, type SalesList } from "@/lib/market-reports";
import { plain, scaleFor, signed, signedTone, type Scale } from "@/lib/world-instruments";
import { stockHref } from "@/lib/world-stocks";

const HOUR = 60 * 60_000;
/** With fewer months held, the figures above the table already say it all. */
const MONTHS_FOR_A_TABLE = 3;
const COMPANIES_SHOWN = 12;
const RULE = "Every listed company in Taiwan has to publish its sales for a month by the 10th of the next.";

const amount = (value: number | null, scale: Scale): string => plain(value === null ? null : value / scale.divide, "", scale.digits);
const inWords = (value: number): string => { const scale = scaleFor([value]); return `${amount(value, scale)} ${scale.name} Taiwan dollars`; };
const Change = ({ of }: { of: number | null }) => <span className={signedTone(of)}>{signed(of)}</span>;

function Credit({ year }: { year: string }) {
  return (
    <p className="mt-3 text-xs text-muted-foreground">
      <span>Unaudited, as the companies report them.</span>{" "}
      <span>{`Monthly sales of listed companies, Securities and Futures Bureau of Taiwan, ${year}, under the`}</span>{" "}
      <a href="https://data.gov.tw/license" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">Open Government Data License</a>
    </p>
  );
}

function figuresOf({ months: [now, before], toDate, toDateBefore }: CompanySales): Figure[] {
  const year = Number(now.month.slice(0, 4)), inYear = changeIn(now.sales, now.yearAgo), since = before && before.sales > 0 ? changeIn(now.sales, before.sales) : null, soFar = changeIn(toDate, toDateBefore);
  return [
    { label: `Sales in ${monthName(now.month)}`, value: inWords(now.sales), note: inYear === null ? undefined : `${signed(inYear)} in a year` },
    ...(before ? [{ label: "The month before", value: inWords(before.sales), note: since === null ? undefined : `${signed(since)} since then` }] : []),
    ...(now.month.slice(5, 7) === "01" ? [] : [{ label: `Jan to ${monthName(now.month)}`, value: inWords(toDate), note: soFar === null ? undefined : `${signed(soFar)} on the same months of ${year - 1}` }]),
  ];
}

export function MonthlySalesView({ name, sales }: { name: string; sales: CompanySales }) {
  const { months } = sales, scale = scaleFor(months.map((m) => m.sales)), most = Math.max(1, ...months.map((m) => m.sales));
  const rows: FactRow[] = months.map((m) => ({ key: m.month, name: monthName(m.month), share: Math.max(0, (m.sales / most) * 100), cells: [amount(m.sales, scale), amount(m.yearAgo, scale), <Change key="year" of={changeIn(m.sales, m.yearAgo)} />] }));
  return (
    <section aria-labelledby="monthly-sales" className="mt-12 scroll-mt-28">
      <SectionHeading id="monthly-sales" title="Sales, month by month" subtitle={RULE} />
      <div className="mt-4"><Figures label={`Monthly sales of ${name}`} figures={figuresOf(sales)} /></div>
      {months.length >= MONTHS_FOR_A_TABLE && <div className="mt-5 max-w-3xl"><FactsTable caption={`Sales each month, in ${scale.name} Taiwan dollars`} captionShown head="Month" columns={["Sales", "A year before", "Change"]} rows={rows} limit={COMPANIES_SHOWN} /></div>}
      <Credit year={months[0].month.slice(0, 4)} />
    </section>
  );
}

export function MarketSalesView({ list: { month, companies } }: { list: SalesList }) {
  const scale = scaleFor(companies.map((c) => c.sales));
  const rows: FactRow[] = companies.map((c) => {
    const inYear = changeIn(c.sales, c.yearAgo), soFar = changeIn(c.toDate, c.toDateBefore);
    return {
      key: c.symbol, name: <Link to={stockHref({ market: "taiwan", slug: c.slug })} className="font-medium underline-offset-4 hover:text-secondary hover:underline">{c.name}</Link>,
      cells: [amount(c.sales, scale), <Change key="year" of={inYear} />, <Change key="so-far" of={soFar} />], values: [c.sales, inYear, soFar],
    };
  });
  return (
    <section aria-labelledby="monthly-sales" className="mt-12 scroll-mt-28">
      <SectionHeading id="monthly-sales" title={`Sales in ${monthName(month)}`} subtitle={RULE} />
      <div className="mt-4"><FactsTable caption={`Monthly sales, in ${scale.name} Taiwan dollars`} captionShown head="Company" columns={["Sales", "In a year", "Year so far"]} rows={rows} limit={COMPANIES_SHOWN} /></div>
      <Credit year={month.slice(0, 4)} />
    </section>
  );
}

/** What a Taiwanese company sold last month, where its exchange's file has it. */
export function MonthlySales({ name, symbol }: { name: string; symbol: string }) {
  const { data } = useQuery({ queryKey: ["monthly-sales", symbol], queryFn: () => getReport(`monthly-sales:${symbol}`), staleTime: HOUR, retry: 1 });
  return data ? <MonthlySalesView name={name} sales={data} /> : null;
}

/** The same for every company on the Taiwan page. */
export function MarketSales() {
  const { data } = useQuery({ queryKey: ["taiwan-sales"], queryFn: () => getReport("taiwan-sales"), staleTime: HOUR, retry: 1 });
  return data ? <MarketSalesView list={data} /> : null;
}
