import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { useStackTable } from "@/hooks/use-stack-table";
import { CHART } from "@/components/markets/chart-kit";
import { shortDate } from "@/lib/market-data";
import { changeText, changeTone, instrumentOf, instrumentPath, isFund, rowFigure, rowRange, rowReturns, type LiveRates, type MarketRow, type ReturnKey } from "@/lib/market-pages";

const COLUMNS: { key: ReturnKey; label: string; title: string }[] = [
  { key: "day", label: "1D", title: "Change over the last session" },
  { key: "week", label: "1W", title: "Change over 5 sessions" },
  { key: "month", label: "1M", title: "Change over 21 sessions" },
  { key: "quarter", label: "3M", title: "Change over 62 sessions" },
  { key: "year", label: "1Y", title: "Change over a year" },
];

/** The last month's closes. Neutral: the columns beside it already carry the direction. */
function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const at = (v: number, i: number) => `${(i / (values.length - 1)) * 100},${max === min ? 50 : 95 - ((v - min) / (max - min)) * 90}`;
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-6 w-20" aria-hidden="true">
      <polyline points={values.map(at).join(" ")} fill="none" stroke={CHART.primary} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function RangeBar({ row }: { row: MarketRow }) {
  const range = rowRange(row);
  if (!range) return <>—</>;
  return (
    <span className="inline-block w-full max-w-44 align-middle max-md:max-w-none max-md:pt-1.5">
      <span className="relative block h-1 rounded-full bg-muted" aria-hidden="true">
        <span className="absolute top-1/2 h-2.5 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground" style={{ left: `${range.position}%` }} />
      </span>
      <span className="mt-1 flex justify-between gap-2 text-xs text-muted-foreground"><span>{range.low}</span><span>{range.high}</span></span>
    </span>
  );
}

/** On a phone each figure is a labelled line, so a row of dashes is only length. */
const EMPTY_ON_PHONES = "max-md:!hidden";

type Props = {
  caption: string;
  rows: MarketRow[];
  /** "local" or a currency code. */
  shown: string;
  rates: LiveRates["rates"] | undefined;
  /** The date most of the page's rows are from; a row from another day says so. */
  asOf: string | null;
};

/** One group of a market page: figure, returns, 52-week closing range and a month's line. Sortable by any return. */
export default function MarketTable({ caption, rows, shown, rates, asOf }: Props) {
  const stackRef = useStackTable();
  const [sort, setSort] = useState<ReturnKey | null>(null);
  // A choice of rows, not a ranking: it keeps the listed order until the reader sorts it.
  const ordered = useMemo(() => {
    if (!sort) return rows;
    const value = (r: MarketRow) => rowReturns(r, shown)[sort] ?? -Infinity;
    return [...rows].sort((a, b) => value(b) - value(a));
  }, [rows, sort, shown]);
  // A column nobody has a figure for (an index with the latest day only) is left out.
  const columns = COLUMNS.filter((c) => rows.some((r) => r[c.key] !== null));
  const hasRange = rows.some((r) => r.high52 !== null);

  return (
    <Card className="overflow-x-auto p-0">
      <table ref={stackRef} className="stack-table w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-muted/40 text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2.5 text-left font-medium md:w-full">Name</th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium md:min-w-28">Latest</th>
            {columns.map((c) => (
              <th key={c.key} scope="col" aria-sort={sort === c.key ? "descending" : undefined} className="px-3 py-2.5 text-right font-medium md:min-w-[5.25rem]">
                <button type="button" title={c.title} aria-pressed={sort === c.key} onClick={() => setSort(sort === c.key ? null : c.key)} className={`-my-2 inline-flex min-h-8 min-w-8 items-center justify-end hover:text-foreground ${sort === c.key ? "font-semibold text-foreground underline underline-offset-4" : ""}`}>{c.label}</button>
              </th>
            ))}
            {hasRange && <th scope="col" className="px-3 py-2.5 text-left font-medium" title="Lowest and highest close of the past year">52-week range</th>}
            <th scope="col" className="px-4 py-2.5 text-right font-medium">Past month</th>
          </tr>
        </thead>
        <tbody>
          {ordered.map((r) => {
            const figure = rowFigure(r, shown, rates);
            const returns = rowReturns(r, shown);
            const path = instrumentPath(r.symbol);
            const home = instrumentOf(r.symbol);
            return (
              <tr key={r.symbol} className="border-t hover:bg-muted/30">
                <td className="px-4 py-2">
                  {path ? <Link to={path} className="font-semibold underline-offset-4 hover:text-secondary hover:underline">{r.name}</Link> : <span className="font-semibold">{r.name}</span>}
                  {home && isFund(home) && <span className="ml-2 whitespace-nowrap text-xs font-normal text-muted-foreground">{r.symbol}</span>}
                  {r.as_of !== asOf && <span className="ml-2 whitespace-nowrap text-xs font-normal text-muted-foreground">{shortDate(r.as_of)}</span>}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  <span className="whitespace-nowrap">{figure.main}{r.unit && <span className="ml-1 text-xs text-muted-foreground">/ {r.unit}</span>}</span>
                  {figure.local && <span className="block text-xs text-muted-foreground max-md:ml-1.5 max-md:inline">{figure.local}</span>}
                </td>
                {columns.map((c) => (
                  <td key={c.key} className={`whitespace-nowrap px-3 py-2 text-right tabular-nums ${changeTone(returns[c.key], r.kind)} ${returns[c.key] === null ? EMPTY_ON_PHONES : ""}`}>{changeText(returns[c.key], r.kind)}</td>
                ))}
                {hasRange && <td className={`min-w-44 px-3 py-2 tabular-nums max-md:col-span-2 ${r.high52 === null ? EMPTY_ON_PHONES : ""}`}><RangeBar row={r} /></td>}
                <td className="stack-aside px-4 py-2"><div className="flex justify-end"><Spark values={r.spark} /></div></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}
