import { Card } from "@/components/ui/card";
import { useStackTable } from "@/hooks/use-stack-table";
import { signed, signedTone, type LongReturns as Returns } from "@/lib/world-instruments";

const PERIODS: { key: keyof Returns; label: string }[] = [
  { key: "m1", label: "1 month" }, { key: "m3", label: "3 months" }, { key: "m6", label: "6 months" }, { key: "y1", label: "1 year" },
  { key: "y3", label: "3 years" }, { key: "y5", label: "5 years" }, { key: "y10", label: "10 years" },
];
export type ReturnsLine = { name: string; returns: Returns | null; own?: boolean };

/** One month to ten years, for the instrument and what it is compared with. A rate is `neutral`: a dearer dollar is neither good nor bad. */
export default function LongReturns({ caption, lines, points = false, neutral = points }: { caption: string; lines: ReturnsLine[]; points?: boolean; neutral?: boolean }) {
  const stackRef = useStackTable();
  const rows = lines.filter((l) => l.returns);
  const periods = PERIODS.filter((p) => rows.some((r) => r.returns![p.key] !== null));
  if (rows.length === 0 || periods.length === 0) return null;
  return (
    <>
      <Card className="overflow-x-auto p-0">
        <table ref={stackRef} className="stack-table w-full text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-muted/40 text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-2.5 text-left font-medium">{neutral ? "Change over" : "Return over"}</th>
              {periods.map((p) => <th key={p.key} scope="col" className="whitespace-nowrap px-3 py-2.5 text-right font-medium last:pr-4">{p.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className="border-t">
                <th scope="row" className={`px-4 py-2 text-left ${r.own ? "font-semibold" : "font-normal"}`}>{r.name}</th>
                {periods.map((p) => (
                  <td key={p.key} className={`whitespace-nowrap px-3 py-2 text-right tabular-nums last:pr-4 ${neutral ? "" : signedTone(r.returns![p.key])}`}>{signed(r.returns![p.key], points ? " pts" : "%", points ? 2 : 1)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="mt-2 text-xs text-muted-foreground">
        {points ? "Changes in percentage points over the whole period." : `Three years and longer are the average change a year, compounded.${neutral ? "" : " Before dividends."} Past returns say nothing certain about future ones.`}
      </p>
    </>
  );
}
