import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useStackTable } from "@/hooks/use-stack-table";
import { instrumentPath } from "@/lib/market-pages";
import { marketLabel, stockHref, type ListedStock } from "@/lib/world-stocks";
import { bigRupees, marketLabelOf, plain, signed, signedTone, type Facts, type LongRow } from "@/lib/world-instruments";

type Column = { key: string; label: string; title: string; value: (r: LongRow) => number | null | undefined; show: (v: number | null | undefined) => string; tone?: boolean; /** Too long for half a phone's width. */ wide?: true };
const fact = (key: keyof Facts) => (r: LongRow) => r.facts?.[key] as number | null | undefined;
const percent = (v: number | null | undefined) => plain(v, "%");

export const VALUATION: Column[] = [
  { key: "cap", label: "Market value", title: "In rupees at the latest stored exchange rate", value: fact("cap_inr"), show: bigRupees, wide: true },
  { key: "pe", label: "P/E", title: "Price against a share's profit of the past twelve months", value: fact("pe"), show: (v) => plain(v) },
  { key: "pb", label: "P/B", title: "Price against a share's net assets", value: fact("pb"), show: (v) => plain(v) },
  { key: "yield", label: "Dividend yield", title: "Dividends of the past twelve months against the price", value: fact("dividend_yield"), show: percent },
  { key: "margin", label: "Net margin", title: "Net profit as a share of revenue, latest year", value: fact("margin"), show: percent },
  { key: "roe", label: "ROE", title: "Net profit as a share of shareholders' equity, latest year", value: fact("roe"), show: percent },
];
export const LONG_RUN: Column[] = [
  { key: "y1", label: "1Y", title: "Change over a year", value: (r) => r.returns?.y1, show: (v) => signed(v), tone: true },
  { key: "y3", label: "3Y a year", title: "Average change a year over three years", value: (r) => r.returns?.y3, show: (v) => signed(v), tone: true },
  { key: "y5", label: "5Y a year", title: "Average change a year over five years", value: (r) => r.returns?.y5, show: (v) => signed(v), tone: true },
  { key: "y10", label: "10Y a year", title: "Average change a year over ten years", value: (r) => r.returns?.y10, show: (v) => signed(v), tone: true },
  { key: "inr5", label: "5Y in ₹", title: "Average change a year over five years, counted in rupees", value: (r) => r.inr?.y5, show: (v) => signed(v), tone: true },
  { key: "fall", label: "Deepest fall", title: "From a high to a later low over ten years, by month-end close", value: (r) => r.risk?.worst_decade?.pct, show: (v) => signed(v) },
];

/** Rows shown before "Show all": a page of forty funds is otherwise ten phone screens of this table alone. */
const ROWS_SHOWN = 12;

/** Companies side by side on stored figures; tap a heading to sort. `current` marks the page's own company. */
export default function CompanyFacts({ caption, rows, columns, current, withMarket = false, first = "Company", companies = [] }: { caption: string; rows: LongRow[]; columns: Column[]; current?: string; withMarket?: boolean; first?: string; /** Where to find companies the catalog does not name. */ companies?: ListedStock[] }) {
  const stackRef = useStackTable();
  const [sort, setSort] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const by = columns.find((c) => c.key === sort);
  const ordered = useMemo(() => (by ? [...rows].sort((a, b) => (by.value(b) ?? -Infinity) - (by.value(a) ?? -Infinity)) : rows), [rows, by]);
  const listed = all || rows.length <= ROWS_SHOWN + 3 ? ordered : ordered.slice(0, ROWS_SHOWN);
  const shown = columns.filter((c) => rows.some((r) => typeof c.value(r) === "number"));
  return (
    <>
    <Card className="overflow-x-auto p-0">
      <table ref={stackRef} className="stack-table w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-muted/40 text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">{first}</th>
            {shown.map((c) => (
              <th key={c.key} scope="col" aria-sort={sort === c.key ? "descending" : undefined} className="px-3 py-2.5 text-right font-medium last:pr-4">
                <button type="button" title={c.title} aria-pressed={sort === c.key} onClick={() => setSort(sort === c.key ? null : c.key)} className={`-my-2 inline-flex min-h-8 min-w-8 items-center justify-end whitespace-nowrap hover:text-foreground ${sort === c.key ? "font-semibold text-foreground underline underline-offset-4" : ""}`}>{c.label}</button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {listed.map((r) => {
            const own = companies.find((s) => s.symbol === r.symbol);
            const path = instrumentPath(r.symbol) ?? (own ? stockHref(own) : null);
            const place = withMarket ? marketLabelOf(r.symbol) ?? (own ? marketLabel(own.market) : null) : null;
            return (
              <tr key={r.symbol} className={`border-t ${r.symbol === current ? "bg-secondary/10" : "hover:bg-muted/30"}`}>
                <td className="px-4 py-2">
                  {r.symbol === current || !path ? <span className="font-semibold" aria-current={r.symbol === current ? "true" : undefined}>{r.name}</span> : <Link to={path} className="font-semibold underline-offset-4 hover:text-secondary hover:underline">{r.name}</Link>}
                  {place && <span className="ml-2 whitespace-nowrap text-xs font-normal text-muted-foreground">{place}</span>}
                </td>
                {shown.map((c) => {
                  const v = c.value(r);
                  return <td key={c.key} className={`whitespace-nowrap px-3 py-2 text-right tabular-nums last:pr-4 ${c.wide ? "max-md:col-span-2" : ""} ${c.tone ? signedTone(v) : ""}`}>{c.show(v)}</td>;
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
    {listed.length < rows.length && <Button variant="outline" className="mt-3" onClick={() => setAll(true)}>Show all {rows.length}</Button>}
    </>
  );
}
