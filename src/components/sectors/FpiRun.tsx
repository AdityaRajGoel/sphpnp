import { useMemo } from "react";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { columnDate, signedNet } from "@/components/markets/fpi-sector-parts";
import { runText, sectorHistory, type HistoryRow, type SectorLine } from "@/lib/fpi-sector-history";
import { NSDL_SECTORS } from "@/lib/sector-page";
import { fullDate } from "./format";

/** Twelve bars round a middle line: up for net buying; down, with a dashed edge, for net selling. */
function Bars({ line, columns }: { line: SectorLine; columns: string[] }) {
  const biggest = Math.max(1, ...line.cells.map((v) => Math.abs(v ?? 0)));
  return (
    <ol className="mt-3 flex h-24 items-stretch gap-1">
      {line.cells.map((v, i) => {
        const height = v === null ? 0 : Math.max(4, (Math.abs(v) / biggest) * 100);
        const words = `Fortnight to ${fullDate(columns[i])}: ${v === null ? "Not given" : `${signedNet(v)} Cr`}`;
        return (
          <li key={columns[i]} title={words} className="relative min-w-0 flex-1">
            <span className="sr-only">{words}</span>
            <span aria-hidden className="absolute inset-x-0 top-1/2 border-t" />
            {v !== null && (
              <span aria-hidden style={{ height: `${height / 2}%` }} className={`absolute inset-x-0 rounded-sm ${v < 0 ? "top-1/2 border border-dashed border-foreground/70 bg-blue-200 dark:bg-blue-900" : "bottom-1/2 bg-blue-500"}`} />
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** A sector page's foreign investors over time: each mapped NSDL sector's run and last 12 fortnights. */
export default function FpiRun({ rows, sector }: { rows: readonly HistoryRow[]; sector: string }) {
  const history = useMemo(() => sectorHistory(rows, null), [rows]);
  const names = NSDL_SECTORS[sector] ?? [];
  const lines = history?.lines.filter((l) => names.includes(l.sector)) ?? [];
  if (!history || lines.length === 0) return null;
  return (
    <section aria-labelledby="foreign-run" className="mt-8">
      <SectionHeader compact id="foreign-run" title="Foreign investors over time" description={`Net shares bought or sold in each of the last ${history.columns.length} fortnights, to ${fullDate(history.last)}.`} />
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        {lines.map((l) => (
          <Card key={l.sector} className="min-w-0 p-4">
            <h3 className="text-sm font-semibold">{l.sector}</h3>
            <p className="text-sm">{runText(l.run)}</p>
            <p className="text-xs text-muted-foreground">{`Net buying in ${l.bought} of the last ${l.given} fortnights`}</p>
            <Bars line={l} columns={history.columns} />
            <p className="mt-1 flex justify-between text-xs text-muted-foreground"><span>{columnDate(history.columns[0])}</span><span>{columnDate(history.last)}</span></p>
          </Card>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Source: NSDL. A bar above the line is net buying; a dashed bar below it is net selling.</p>
    </section>
  );
}
