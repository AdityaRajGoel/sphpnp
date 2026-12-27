import { Card } from "@/components/ui/card";
import { divergingFill } from "@/components/markets/chart-kit";
import Figures from "@/components/world/Figures";
import { signed, type LongStats } from "@/lib/world-instruments";

export type YearColumn = { name: string; values: ReadonlyMap<number, number | null> };

/** A year's move as one of three strengths either side of flat. */
const STEPS = [2, 12, 30];
export const yearStep = (value: number | null | undefined): number => {
  if (value === null || value === undefined) return 0;
  const size = STEPS.filter((s) => Math.abs(value) >= s).length;
  return value < 0 ? -size : size;
};

const byYear = (years: LongStats["years"] | null | undefined, pick: 1 | 2): Map<number, number | null> => new Map((years ?? []).map((y) => [y[0], y[pick]]));
export const ownYears = (years: LongStats["years"] | null | undefined) => byYear(years, 1);
export const rupeeYears = (years: LongStats["years"] | null | undefined) => byYear(years, 2);

/** Each calendar year's change, newest first, beside what it is compared with. */
export default function CalendarYears({ caption, columns, points = false, neutral = points }: { caption: string; columns: YearColumn[]; points?: boolean; neutral?: boolean }) {
  const shown = columns.filter((c) => [...c.values.values()].some((v) => v !== null));
  const years = [...(shown[0]?.values.keys() ?? [])].sort((a, b) => b - a);
  if (years.length === 0) return null;
  const thisYear = new Date().getUTCFullYear();
  const footnote = `From the last close of December to the last close of the next.${points ? " In percentage points." : neutral ? "" : " Before dividends."}`;
  const text = (value: number | null | undefined) => signed(value, points ? " pts" : "%", points ? 2 : 1);
  // One column down a full-width table is mostly empty space, so the years go across instead.
  if (shown.length === 1) {
    return (
      <>
        <Figures label={caption} columns={5} figures={years.map((year) => ({ label: year === thisYear ? `${year} so far` : String(year), value: text(shown[0].values.get(year)) }))} />
        <p className="mt-2 text-xs text-muted-foreground">{footnote}</p>
      </>
    );
  }
  return (
    <>
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-muted/40 text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2.5 text-left font-medium sm:px-4">Year</th>
              {shown.map((c) => <th key={c.name} scope="col" className="px-1.5 py-2.5 text-right font-medium sm:px-4">{c.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {years.map((year) => (
              <tr key={year} className="border-t">
                <th scope="row" className="whitespace-nowrap px-3 py-1.5 text-left font-medium tabular-nums sm:px-4">{year}{year === thisYear && <span className="ml-1.5 text-xs font-normal text-muted-foreground max-sm:ml-0 max-sm:block">so far</span>}</th>
                {shown.map((c) => {
                  const value = c.values.get(year);
                  return (
                    <td key={c.name} className="px-1 py-1 text-right sm:px-3">
                      {/* The fill repeats the sign and size already in the text, for reading down a column. */}
                      <span className="inline-block min-w-[4rem] rounded px-1.5 py-1 text-right tabular-nums sm:min-w-[4.75rem] sm:px-2" style={neutral || value === null || value === undefined ? undefined : { background: divergingFill(yearStep(value)) }}>{text(value)}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="mt-2 text-xs text-muted-foreground">{footnote}</p>
    </>
  );
}
