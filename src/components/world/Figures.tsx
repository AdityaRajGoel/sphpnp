import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { shortDate } from "@/lib/market-data";
import { plain, signed, type LongStats } from "@/lib/world-instruments";

export type Figure = { label: string; value: ReactNode; note?: string };

/** In rows of four, a fifth figure would stand alone across the whole width, and a fifth and sixth would each take half of it. */
const ODD_ROWS: Record<number, string> = { 5: "basis-1/2 md:basis-1/3 xl:basis-1/5", 6: "basis-1/2 sm:basis-1/3 xl:basis-1/6" };
const WIDTHS = { 4: "basis-1/2 md:basis-1/3 lg:basis-1/4", 5: "basis-1/2 sm:basis-1/5" };

/** Labelled figures in even columns; the last row spreads out, so a count that does not divide leaves no hole. A figure without a value is left out, not dashed. */
export default function Figures({ figures, label, columns = 4 }: { figures: Figure[]; label: string; columns?: keyof typeof WIDTHS }) {
  const known = figures.filter((f) => f.value !== null && f.value !== "—");
  if (known.length === 0) return null;
  const width = (columns === 4 && ODD_ROWS[known.length]) || WIDTHS[columns];
  return (
    <Card className="overflow-hidden p-0">
      <dl aria-label={label} className="-mb-px -mr-px flex flex-wrap">
        {known.map((f) => (
          <div key={f.label} className={`min-w-0 grow border-b border-r px-4 py-3 ${width}`}>
            <dt className="text-xs text-muted-foreground">{f.label}</dt>
            <dd className="mt-0.5 break-words text-base font-semibold tabular-nums">{f.value}</dd>
            {f.note && <dd className="mt-0.5 text-xs text-muted-foreground">{f.note}</dd>}
          </div>
        ))}
      </dl>
    </Card>
  );
}

const monthOf = (month: string) => new Date(`${month.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
const linkWords = (correlation: number): string => {
  const size = Math.abs(correlation);
  const strength = size >= 0.7 ? "Moves closely with it" : size >= 0.4 ? "Moves partly with it" : "Moves mostly on its own";
  return correlation <= -0.4 ? "Tends to move the other way" : strength;
};

/** How much it swings, how far it has fallen, and how it moves with its own index and the Nifty 50. */
export function riskFigures(risk: LongStats["risk"], homeName: string | null): Figure[] {
  const decade = risk.worst_decade;
  const linked = [risk.home && homeName ? { ...risk.home, name: homeName } : null, risk.nifty ? { ...risk.nifty, name: "Nifty 50" } : null].filter((l) => l !== null);
  return [
    { label: "Yearly swing (volatility)", value: plain(risk.volatility, "%"), note: "From the past year's daily moves" },
    { label: "Deepest fall in a year", value: signed(risk.worst_year), note: "From a high to a later low, by daily close" },
    { label: "Deepest fall in ten years", value: signed(decade?.pct), note: decade ? `${monthOf(decade.peak)} to ${monthOf(decade.low)}, by month-end close` : undefined },
    { label: "Best day in a year", value: signed(risk.best_day?.[1]), note: risk.best_day ? shortDate(risk.best_day[0]) : undefined },
    { label: "Worst day in a year", value: signed(risk.worst_day?.[1]), note: risk.worst_day ? shortDate(risk.worst_day[0]) : undefined },
    ...linked.flatMap((l): Figure[] => [
      { label: `Beta to ${l.name}`, value: plain(l.beta, "", 2), note: `From ${l.months} monthly moves` },
      { label: `Correlation with ${l.name}`, value: plain(l.correlation, "", 2), note: linkWords(l.correlation) },
    ]),
  ];
}
