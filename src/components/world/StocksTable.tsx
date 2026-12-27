import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { useStackTable } from "@/hooks/use-stack-table";
import { shortDate } from "@/lib/market-data";
import { money } from "@/lib/market-pages";
import { bigDollars, bigRupees, plain, signed, signedTone } from "@/lib/world-instruments";
import { marketLabel, stockHref, type ListedStock, type NumberColumn, type StockColumn } from "@/lib/world-stocks";

const percent = (v: number | null) => plain(v, "%");
/** A figure with its rupee equal beneath it. */
const twoLines = (main: string, below: string | null): ReactNode => <>{main}{below && <span className="block text-xs font-normal text-muted-foreground max-md:ml-1.5 max-md:inline">{below}</span>}</>;

type Column = { label: string; title: string; sort?: NumberColumn; cell: (s: ListedStock) => ReactNode; tone?: (s: ListedStock) => string; wide?: true };
export const STOCK_COLUMNS: Record<StockColumn, Column> = {
  price: { label: "Price", title: "Latest price in the share's own currency, and in rupees", cell: (s) => twoLines(money(s.price, s.currency), s.price_inr === null ? null : money(s.price_inr, "INR")), wide: true },
  day: { label: "Day", title: "Change in the last session", sort: "day", cell: (s) => signed(s.day, "%", 2), tone: (s) => signedTone(s.day) },
  year: { label: "Year", title: "Change over 52 weeks in the share's own currency", sort: "year", cell: (s) => signed(s.year), tone: (s) => signedTone(s.year) },
  cap: { label: "Market value", title: "All the company's shares at the latest price", sort: "cap_usd", cell: (s) => twoLines(bigDollars(s.cap_usd), s.cap_inr === null ? null : bigRupees(s.cap_inr)), wide: true },
  pe: { label: "P/E", title: "Price against a share's profit of the past twelve months", sort: "pe", cell: (s) => plain(s.pe) },
  pb: { label: "P/B", title: "Price against a share's net assets", sort: "pb", cell: (s) => plain(s.pb) },
  yield: { label: "Dividend yield", title: "Dividends of the past year against the price", sort: "dividend_yield", cell: (s) => percent(s.dividend_yield) },
  roe: { label: "ROE", title: "Net profit against shareholders' equity, latest year", sort: "roe", cell: (s) => percent(s.roe) },
  margin: { label: "Net margin", title: "Net profit against revenue, latest year", sort: "margin", cell: (s) => percent(s.margin) },
  debt: { label: "Debt to equity", title: "Total debt against shareholders' equity", sort: "debt_equity", cell: (s) => plain(s.debt_equity, "×", 2) },
  growth: { label: "Revenue growth", title: "Latest financial year against the one before", sort: "revenue_growth", cell: (s) => signed(s.revenue_growth) },
  turnover: { label: "Traded a day", title: "Average value traded a day over three months", sort: "turnover_usd", cell: (s) => bigDollars(s.turnover_usd) },
  volume: { label: "Volume", title: "Shares traded in the last session against the three-month average", sort: "volume_ratio", cell: (s) => (s.volume_ratio === null ? "—" : `${s.volume_ratio.toFixed(1)}× usual`) },
  high: { label: "From year's high", title: "Price against the highest in 52 weeks", sort: "off_high", cell: (s) => signed(s.off_high) },
  low: { label: "From year's low", title: "Price against the lowest in 52 weeks", sort: "off_low", cell: (s) => signed(s.off_low) },
  results: { label: "Next results", title: "When the company next reports", cell: (s) => (s.next_results ? twoLines(shortDate(s.next_results), s.results_estimated ? "expected" : null) : "—") },
};

type Sorting = { by: NumberColumn; ascending: boolean; onSort: (column: NumberColumn) => void };
type Props = {
  caption: string;
  rows: ListedStock[];
  columns: StockColumn[];
  /** Says where each company is listed: for tables of more than one country. */
  withMarket?: boolean;
  /** The first row's place, to number the rows. */
  numberedFrom?: number;
  sorting?: Sorting;
  /** The page's own company. */
  current?: string;
};

/** Companies of any country side by side, each linked to its page. */
export default function StocksTable({ caption, rows, columns, withMarket = false, numberedFrom, sorting, current }: Props) {
  const stackRef = useStackTable();
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={stackRef} className="stack-table w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-muted/40 text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">Company</th>
            {columns.map((key) => {
              const c = STOCK_COLUMNS[key];
              const active = !!sorting && sorting.by === c.sort;
              const Arrow = sorting?.ascending ? ArrowUp : ArrowDown;
              return (
                <th key={key} scope="col" title={c.title} aria-sort={active ? (sorting.ascending ? "ascending" : "descending") : undefined} className="whitespace-nowrap px-3 py-2.5 text-right font-medium last:pr-4">
                  {sorting && c.sort ? (
                    <button type="button" onClick={() => sorting.onSort(c.sort!)} className={`-my-2 inline-flex min-h-8 min-w-8 items-center justify-end gap-1 hover:text-foreground ${active ? "font-semibold text-foreground" : ""}`}>
                      {c.label}{active && <Arrow className="h-3.5 w-3.5" aria-hidden />}
                    </button>
                  ) : c.label}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((s, i) => (
            <tr key={s.symbol} className={`border-t ${s.symbol === current ? "bg-secondary/10" : "hover:bg-muted/30"}`}>
              <td className="px-4 py-2">
                <span className="flex items-baseline gap-3">
                  {numberedFrom !== undefined && <span className="w-7 shrink-0 text-right text-xs font-normal tabular-nums text-muted-foreground max-md:w-auto">{numberedFrom + i}</span>}
                  <span className="min-w-0">
                    {s.symbol === current ? <span className="font-semibold" aria-current="true">{s.name}</span> : <Link to={stockHref(s)} className="font-semibold underline-offset-4 hover:text-secondary hover:underline">{s.name}</Link>}
                    <span className="block text-xs font-normal text-muted-foreground max-md:ml-2 max-md:inline">{s.symbol}{withMarket && ` · ${marketLabel(s.market)}`}</span>
                  </span>
                </span>
              </td>
              {columns.map((key) => {
                const c = STOCK_COLUMNS[key];
                return <td key={key} className={`whitespace-nowrap px-3 py-2 text-right tabular-nums last:pr-4 ${c.wide ? "max-md:col-span-2" : ""} ${c.tone?.(s) ?? ""}`}>{c.cell(s)}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** A list that is still loading, could not be read, or came back empty. Null once there are rows to show. */
export function ListNotice({ query, empty, rows = 10 }: { query: { isLoading: boolean; data: { length: number } | undefined }; empty: string; rows?: number }) {
  if (query.isLoading) return <div aria-busy="true" className="space-y-4"><LoadingNotice label="Loading companies" /><Skeleton className="w-full" style={{ height: `${rows * 3.4 + 2.5}rem` }} /></div>;
  if (!query.data) return <Card className="p-8 text-center text-sm text-muted-foreground">This list could not be loaded. Please try again in a few minutes.</Card>;
  return query.data.length === 0 ? <Card className="p-8 text-center text-sm text-muted-foreground">{empty}</Card> : null;
}
