import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { linkStyle } from "@/components/daily/parts";
import { monthGroups, neighbours } from "@/lib/daily-edition";
import { shortDate } from "@/lib/market-data";
import { shortDay } from "@/lib/ist";

export const dayPath = (date: string) => `/daily/${date}`;
const step = `inline-flex min-h-11 items-center gap-1 text-sm font-medium ${linkStyle}`;

/** A phone shows the date alone, so both links fit on one row; the full wording stays for screen readers. */
const Label = ({ words, date }: { words: string; date: string }) => (
  <>
    <span className="max-sm:sr-only">{`${words} session, ${shortDate(date)}`}</span>
    <span className="sm:hidden" aria-hidden="true">{shortDate(date)}</span>
  </>
);

export function PrevNext({ dates, date }: { dates: string[]; date: string }) {
  const { prev, next } = neighbours(dates, date);
  if (!prev && !next) return null;
  return (
    <nav aria-label="Sessions" className="flex justify-between gap-3">
      {prev ? <Link to={dayPath(prev)} className={step}><ChevronLeft className="h-4 w-4" aria-hidden="true" /><Label words="Previous" date={prev} /></Link> : <span />}
      {next && <Link to={dayPath(next)} className={step}><Label words="Next" date={next} /><ChevronRight className="h-4 w-4" aria-hidden="true" /></Link>}
    </nav>
  );
}

export function PastSessions({ dates, date }: { dates: string[]; date: string }) {
  const months = monthGroups(dates);
  const open = months.find((m) => m.dates.includes(date))?.month ?? months[0]?.month;
  return (
    <section aria-labelledby="past-sessions" className="mt-10">
      <h2 id="past-sessions" className="text-h3">Past sessions</h2>
      <Card className="mt-3 divide-y divide-border">
        {months.map((m) => (
          <details key={`${m.month}-${open}`} open={m.month === open} className="px-4">
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">{m.month}</summary>
            <ul className="flex flex-wrap gap-2 pb-3">
              {m.dates.map((d) => (
                <li key={d}>
                  <Link to={dayPath(d)} aria-current={d === date ? "page" : undefined}
                    className={`inline-flex min-h-11 min-w-16 items-center justify-center rounded-md border px-2 text-sm tabular-nums hover:bg-muted ${d === date ? "border-secondary font-semibold underline" : ""}`}>
                    {shortDay(d)}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </Card>
    </section>
  );
}
