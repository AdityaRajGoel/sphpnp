import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { Skeleton } from "@/components/ui/skeleton";
import { filedDay } from "@/lib/filing-facts";
import { holderLabel, loadWeek, SIDE_TEXT, stake, stakeBefore } from "@/lib/large-holders";

/** The week's largest changes in stake, by points, as filed. */
export default function WeekLargest() {
  const week = useQuery({ queryKey: ["large-holders-week"], queryFn: loadWeek, staleTime: 30 * 60_000 });
  if (week.isPending) return <Skeleton className="mt-8 h-80 w-full" />;
  if (!week.data || week.data.rows.length === 0) return null;
  const { from, to, rows } = week.data;
  return (
    <section aria-labelledby="week" className="mt-8">
      <SectionHeader compact id="week" title="Largest changes filed this week" description={`Filed with NSE from ${filedDay(from)} to ${filedDay(to)}, ordered by the change in stake.`} />
      <Card className="mt-4 p-0">
        <ol className="divide-y text-sm">
          {rows.map((c) => {
            const before = stakeBefore(c);
            return (
              <li key={c.application_no} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-3">
                <p className="min-w-0">
                  <Link to={`/stock/${encodeURIComponent(c.symbol)}`} translate="no" className="inline-flex min-h-11 items-center font-medium underline decoration-border md:min-h-0 underline-offset-4 hover:text-secondary">{c.company}</Link>
                  <span className="block text-muted-foreground"><span translate={c.holder ? "no" : undefined}>{holderLabel(c)}</span>{" · "}<span>{SIDE_TEXT[c.side]}</span>{c.mode && <>{" · "}<span>{c.mode}</span></>}</span>
                </p>
                <p className="tabular-nums">
                  <span className="font-semibold">{`${Number(c.pct!.toFixed(2))} points`}</span>
                  {before !== null && c.pct_after !== null && <span className="ml-2 text-muted-foreground">{`${stake(before)} → ${stake(c.pct_after)}`}</span>}
                </p>
              </li>
            );
          })}
        </ol>
      </Card>
    </section>
  );
}
