import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown } from "lucide-react";
import { Card } from "@/components/ui/card";
import { useStackTable } from "@/hooks/use-stack-table";
import { bigDollars, plain, signed, signedTone } from "@/lib/world-instruments";
import type { Breadth } from "@/lib/world-stocks";

export type BreadthLine = Breadth & { key: string; name: string; href: string | null };
type Key = "companies" | "cap_usd" | "day" | "rose" | "year_median" | "pe_median" | "yield_median";
const COLUMNS: { key: Key; label: string; title: string; show: (l: BreadthLine) => string; tone?: true }[] = [
  { key: "companies", label: "Companies", title: "Companies on our list", show: (l) => l.companies.toLocaleString("en-IN") },
  { key: "cap_usd", label: "Worth together", title: "Market value of those companies", show: (l) => bigDollars(l.cap_usd) },
  { key: "day", label: "Day", title: "Change in the last session, each company counted by its size", show: (l) => signed(l.day, "%", 2), tone: true },
  { key: "rose", label: "Rose / fell", title: "How many rose and fell in the last session", show: (l) => `${l.rose} / ${l.fell}` },
  { key: "year_median", label: "Middle share, year", title: "The median company's change over 52 weeks: half did better, half worse", show: (l) => signed(l.year_median), tone: true },
  { key: "pe_median", label: "Middle P/E", title: "The median P/E of the companies that made a profit", show: (l) => plain(l.pe_median) },
  { key: "yield_median", label: "Middle yield", title: "The median dividend yield of the companies that pay one", show: (l) => plain(l.yield_median, "%") },
];

/** Countries or sectors on one line each: size, the day, the year and the typical valuation. Tap a heading to sort. */
export default function BreadthTable({ caption, first, lines }: { caption: string; first: string; lines: BreadthLine[] }) {
  const stackRef = useStackTable();
  const [sort, setSort] = useState<Key>("cap_usd");
  const ordered = useMemo(() => {
    const value = (l: BreadthLine) => (sort === "rose" ? l.rose / Math.max(1, l.rose + l.fell) : l[sort] ?? -Infinity);
    return [...lines].sort((a, b) => value(b) - value(a));
  }, [lines, sort]);
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={stackRef} className="stack-table w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-muted/40 text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">{first}</th>
            {COLUMNS.map((c) => (
              <th key={c.key} scope="col" title={c.title} aria-sort={sort === c.key ? "descending" : undefined} className="whitespace-nowrap px-3 py-2.5 text-right font-medium last:pr-4">
                <button type="button" onClick={() => setSort(c.key)} className={`-my-2 inline-flex min-h-8 min-w-8 items-center justify-end gap-1 hover:text-foreground ${sort === c.key ? "font-semibold text-foreground" : ""}`}>{c.label}{sort === c.key && <ArrowDown className="h-3.5 w-3.5" aria-hidden />}</button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ordered.map((l) => (
            <tr key={l.key} className="border-t hover:bg-muted/30">
              <td className="px-4 py-2 font-semibold">{l.href ? <Link to={l.href} className="underline-offset-4 hover:text-secondary hover:underline">{l.name}</Link> : l.name}</td>
              {COLUMNS.map((c) => <td key={c.key} className={`whitespace-nowrap px-3 py-2 text-right tabular-nums last:pr-4 ${c.tone ? signedTone(l[c.key]) : ""}`}>{c.show(l)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
