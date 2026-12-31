import { Card } from "@/components/ui/card";
import { Figure } from "@/components/calculators/fields";
import { nameOf } from "@/lib/moves-together-data";
import type { Result } from "@/lib/past-value";
import { LINE_COLORS, monthLabel, rupees, shortDate, signed } from "./format";

const tone = (n: number) => (n < 0 ? "text-destructive" : "text-gain");

function lowText({ low }: Result): string {
  const gap = (low.value / low.invested - 1) * 100;
  if (gap < 0) return `Lowest point: in ${monthLabel(low.month)}, ${rupees(low.invested)} put in was worth ${rupees(low.value)}, ${Math.abs(gap).toFixed(1)}% less.`;
  return `At no month end after the start was it worth less than the money put in. The closest was ${monthLabel(low.month)}: ${rupees(low.value)} against ${rupees(low.invested)}.`;
}

function ResultCard({ result, color }: { result: Result; color: string }) {
  return (
    <Card className="min-w-0 border-t-4 p-4 sm:p-5" style={{ borderTopColor: color }}>
      <h3 className="text-sm font-semibold text-foreground" translate="no">{nameOf(result.symbol)}</h3>
      <p className="mt-2 text-xs text-muted-foreground">It became</p>
      <p className="break-words font-mono text-3xl font-medium tabular-nums tracking-[-0.03em] text-foreground">{rupees(result.value)}</p>
      <dl className="mt-3 grid grid-cols-2 gap-3">
        <Figure label="Money put in" value={rupees(result.invested)} />
        <Figure label={result.gain < 0 ? "Loss" : "Gain"} value={<span className={tone(result.gain)}>{signed(result.gain, rupees)}</span>} />
        <Figure label="Change on money put in" value={<span className={tone(result.gain)}>{signed(result.gainPct, (v) => `${v.toFixed(1)}%`)}</span>} />
        <Figure label="Yearly rate" value={result.yearly === null ? <span className="text-sm text-muted-foreground">Not shown</span> : <span className={tone(result.yearly)}>{signed(result.yearly, (v) => `${v.toFixed(1)}%`)}</span>} />
      </dl>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{lowText(result)}</p>
      <p className="mt-1 text-xs text-muted-foreground">{`Latest price used: ${shortDate(result.valuedOn)}.`}</p>
    </Card>
  );
}

export default function ResultCards({ results }: { results: Result[] }) {
  const columns = ["", "md:grid-cols-2", "md:grid-cols-3"][results.length - 1] ?? "md:grid-cols-3";
  return <div className={`grid gap-4 ${columns}`}>{results.map((r, i) => <ResultCard key={r.symbol} result={r} color={LINE_COLORS[i]} />)}</div>;
}
