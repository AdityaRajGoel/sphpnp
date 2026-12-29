import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { filedDay } from "@/lib/filing-facts";
import { TYPE_LABEL, type CalendarItem } from "@/lib/results-calendar";
import { DATES_SHOWN, WINDOW_DAYS } from "@/lib/sector-page";

export default function DatesAhead({ items }: { items: CalendarItem[] }) {
  if (items.length === 0) return null;
  const shown = items.slice(0, DATES_SHOWN);
  return (
    <section aria-labelledby="dates-ahead" className="mt-8">
      <SectionHeader compact id="dates-ahead" title="Results and events ahead"
        description={`Board meetings and company actions in the next ${WINDOW_DAYS} days: ${items.length}${items.length > shown.length ? `, the next ${shown.length} shown` : ""}.`}
        action={<Link to="/results-calendar" className="text-sm font-medium underline underline-offset-4">Results calendar</Link>} />
      <Card className="mt-3 p-4">
        <ul aria-labelledby="dates-ahead" className="divide-y">
          {shown.map((e) => (
            <li key={e.event_key} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 text-sm first:pt-0 last:pb-0">
              <time dateTime={e.event_date} className="w-24 shrink-0 tabular-nums text-muted-foreground">{filedDay(e.event_date)}</time>
              {e.symbol
                ? <Link to={`/stock/${encodeURIComponent(e.symbol)}`} className="min-w-0 font-medium underline-offset-4 hover:underline">{e.company}</Link>
                : <span className="min-w-0 font-medium">{e.company}</span>}
              <span className="text-xs text-muted-foreground">{e.types[0] === "other" ? e.purpose : TYPE_LABEL[e.types[0]]}</span>
            </li>
          ))}
        </ul>
      </Card>
      <p className="mt-2 text-xs text-muted-foreground">Source: company notices to the stock exchanges. Dates can change.</p>
    </section>
  );
}
