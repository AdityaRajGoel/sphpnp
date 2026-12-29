import { Card } from "@/components/ui/card";
import { closed, countLines, type Entry } from "@/lib/market-calendar";
import { addDays } from "@/lib/results-calendar";
import { dayId, dayMonth, weekdayShort } from "./format";

const DAYS = 14;

function Day({ date, today, entries }: { date: string; today: boolean; entries: Entry[] }) {
  const lines = countLines(entries.filter((e) => e.kind !== "holidays"));
  const body = (
    <>
      <span className="flex items-baseline justify-between gap-2">
        <span className="font-semibold">{weekdayShort(date)}</span>
        <time dateTime={date} className="tabular-nums">{dayMonth(date)}</time>
      </span>
      {today && <span className="block text-xs font-medium text-secondary">Today</span>}
      {closed(date) && <span className="mt-1 block text-xs font-medium">Market closed</span>}
      {lines.map((line) => <span key={line} className="mt-1 block text-xs text-muted-foreground">{line}</span>)}
    </>
  );
  const box = `block h-full min-h-24 rounded-lg border p-3 text-sm ${closed(date) ? "bg-muted/50" : "bg-card"} ${today ? "border-secondary" : ""}`;
  // A day with nothing to jump to is not a link.
  return <li>{entries.length ? <a href={`#${dayId(date)}`} className={`${box} hover:border-secondary`}>{body}</a> : <div className={box}>{body}</div>}</li>;
}

export default function DayStrip({ today, days }: { today: string; days: Map<string, Entry[]> }) {
  return (
    <section aria-labelledby="two-weeks" className="mt-6">
      <h2 id="two-weeks" className="text-h3">The next two weeks</h2>
      <ol className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {Array.from({ length: DAYS }, (_, i) => addDays(today, i)).map((d) => <Day key={d} date={d} today={d === today} entries={days.get(d) ?? []} />)}
      </ol>
      {days.size === 0 && <Card className="mt-3 p-4 text-sm text-muted-foreground">No dates match these choices in the next 30 days.</Card>}
    </section>
  );
}
