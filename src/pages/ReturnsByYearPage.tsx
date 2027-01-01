import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import DownloadCsv from "@/components/DownloadCsv";
import { Loaded, Section } from "@/components/economy/parts";
import { divergingFill } from "@/components/markets/chart-kit";
import { Card } from "@/components/ui/card";
import { yearStep } from "@/components/world/CalendarYears";
import { assetYears, rankYears, sharedYears, sortAssets, SPANS, YEAR_ASSETS, type AssetYears, type SortKey, type YearRank } from "@/lib/asset-returns";
import { istToday } from "@/lib/market-data";
import { getSeries } from "@/lib/moves-together-data";
import { isPrerender } from "@/lib/prerender";
import { signed } from "@/lib/world-instruments";

const PATH = "/markets/returns-by-year";
const HEAD = "whitespace-nowrap px-1 py-1 text-right font-medium";
const SIDE = "sticky left-0 z-[1] min-w-[8.5rem] bg-card px-3 py-2 text-left font-medium sm:min-w-[12rem]";

const FAQ = [
  { q: "Are these returns in rupees?", a: "Yes. Gold, silver, oil, bitcoin and US shares are priced in dollars, so each month's price is turned into rupees at that month's exchange rate. A weaker rupee adds to their return." },
  { q: "Do the figures include dividends and interest?", a: "The share indices leave dividends out, which on the Nifty 50 come to between 1% and 1.5% in most years. The government bond index includes interest. Gold, silver, oil and bitcoin pay nothing." },
  { q: "Why is the gold return different from the jeweller's price?", a: "These are world prices turned into rupees. The price in India also carries import duty and GST, and the duty has changed over the years." },
  { q: "Does the best asset of one year stay on top the next?", a: "The table shows each year as it happened, and the order changes often. A past year says nothing certain about the next one." },
];

function SortHead({ label, sub, active, onClick }: { label: string; sub?: string; active: boolean; onClick: () => void }) {
  return (
    <th scope="col" aria-sort={active ? "descending" : undefined} className={HEAD}>
      <button type="button" onClick={onClick} className={`min-h-11 w-full rounded px-2 text-right tabular-nums hover:text-foreground md:min-h-9 ${active ? "font-semibold text-foreground underline underline-offset-4" : ""}`}>
        {label}{sub && <span className="block text-[0.7rem] font-normal leading-tight">{sub}</span>}
      </button>
    </th>
  );
}

function Value({ value, shaded = true }: { value: number | null | undefined; shaded?: boolean }) {
  const fill = shaded && value !== null && value !== undefined ? { background: divergingFill(yearStep(value)) } : undefined;
  return <td className="p-0.5"><span className="block rounded px-2 py-2 text-right tabular-nums" style={fill}>{signed(value ?? null)}</span></td>;
}

function YearTable({ assets, years, thisYear }: { assets: AssetYears[]; years: number[]; thisYear: number }) {
  // The newest full year: a year a few days old says little.
  const [sort, setSort] = useState<SortKey>(years.find((y) => y < thisYear) ?? years[0]);
  const rows = sortAssets(assets, sort);
  return (
    <Card className="overflow-x-auto p-0" tabIndex={0} role="group" aria-label="Returns by year, scrolls sideways">
      <table className="w-full min-w-[58rem] text-sm">
        <caption className="sr-only">Change in rupees in each calendar year, by asset. Select a year to sort by it.</caption>
        <thead className="bg-muted/40 text-muted-foreground">
          <tr>
            <th scope="col" className={SIDE}>Asset</th>
            {years.map((y) => <SortHead key={y} label={String(y)} sub={y === thisYear ? "so far" : undefined} active={sort === y} onClick={() => setSort(y)} />)}
            {SPANS.map((s) => <SortHead key={s} label={`${s} years`} sub="a year" active={sort === `${s}y`} onClick={() => setSort(`${s}y`)} />)}
          </tr>
        </thead>
        <tbody>
          {rows.map((a) => (
            <tr key={a.symbol} className="border-t">
              <th scope="row" className={SIDE}>{a.name}<span className="block text-xs font-normal text-muted-foreground">{a.note}</span></th>
              {years.map((y) => <Value key={y} value={a.years.get(y)} />)}
              {SPANS.map((s) => <Value key={s} value={a.yearly[s]} shaded={false} />)}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function FirstAndLast({ ranks }: { ranks: YearRank[] }) {
  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full text-sm">
        <caption className="sr-only">The asset that rose most and the one that did worst in each year</caption>
        <thead className="bg-muted/40 text-muted-foreground"><tr>
          <th scope="col" className="px-3 py-2.5 text-left font-medium sm:px-4">Year</th>
          <th scope="col" className="px-3 py-2.5 text-left font-medium">First</th>
          <th scope="col" className="px-3 py-2.5 text-left font-medium">Last</th>
        </tr></thead>
        <tbody>{ranks.map((r) => (
          <tr key={r.year} className="border-t">
            <th scope="row" className="px-3 py-2 text-left font-medium tabular-nums sm:px-4">{r.year}</th>
            {[r.best, r.worst].map((a, i) => (
              <td key={i} className="px-3 py-2">{a.name} <span className="whitespace-nowrap tabular-nums text-muted-foreground">{signed(a.years.get(r.year)!)}</span></td>
            ))}
          </tr>
        ))}</tbody>
      </table>
    </Card>
  );
}

/** /markets/returns-by-year: one table of calendar-year returns in rupees, across kinds of investment. */
export default function ReturnsByYearPage() {
  const live = !isPrerender();
  const today = istToday();
  const thisYear = Number(today.slice(0, 4));
  const query = useQuery({ queryKey: ["returns-by-year"], queryFn: () => getSeries(YEAR_ASSETS.map((a) => a.symbol)), staleTime: 60 * 60_000, retry: 1, enabled: live });
  const assets = useMemo(() => (query.data ? assetYears(query.data, today) : []), [query.data, today]);
  const years = useMemo(() => sharedYears(assets), [assets]);
  const ranks = rankYears(assets, years.filter((y) => y < thisYear));
  const columns = [
    { header: "Asset", value: (a: AssetYears) => a.name }, { header: "Measured by", value: (a: AssetYears) => a.note },
    ...years.map((y) => ({ header: `${y} %`, value: (a: AssetYears) => a.years.get(y)?.toFixed(1) ?? null })),
    ...SPANS.map((s) => ({ header: `${s} years, % a year`, value: (a: AssetYears) => a.yearly[s]?.toFixed(1) ?? null })),
  ];
  return (
    <DataPageShell
      seoTitle="Asset Class Returns by Year: Nifty, Gold, Bonds, US Shares"
      seoDescription="What Indian shares, government bonds, gold, silver, US shares, oil and bitcoin returned in each calendar year, all in rupees, in one table you can sort."
      path={PATH} title="Returns by year" crumb="Returns by year"
      description="What shares, bonds, gold, silver, oil and bitcoin returned in each calendar year, all in rupees."
      faq={FAQ}
      actions={<DownloadCsv rows={assets} filename="returns-by-year" columns={columns} />}
    >
      <Section id="by-year" title="Year by year" subtitle="From the last close of December to the last close of the next. Select a year to sort by it.">
        <Loaded live={live} query={query} empty={years.length === 0} emptyText="The yearly figures are not available right now." height="h-[40rem]">
          <YearTable assets={assets} years={years} thisYear={thisYear} />
          <p className="mt-2 text-xs text-muted-foreground">
            Share indices leave out dividends; the bond index includes interest. Sources: NSE index files for the Indian indices, Yahoo Finance monthly prices and exchange rates for the rest.
          </p>
        </Loaded>
      </Section>
      <Section id="first-and-last" title="First and last in each year" subtitle="Out of the assets in the table above." link={{ to: "/global-markets/moves-together", label: "See which move together" }}>
        <Loaded live={live} query={query} empty={ranks.length === 0} emptyText="The yearly figures are not available right now." height="h-96">
          <FirstAndLast ranks={ranks} />
        </Loaded>
      </Section>
      <p className="mt-8 text-sm">
        <Link to="/past-value-calculator" className="font-medium text-secondary underline-offset-4 hover:underline">See what a past investment would be worth now</Link>
      </p>
      <p className="mt-4 text-xs text-muted-foreground">These are past figures before tax and charges. They are not a forecast and not investment advice.</p>
    </DataPageShell>
  );
}
