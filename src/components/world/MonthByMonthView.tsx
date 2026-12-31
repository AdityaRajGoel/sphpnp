import { useState } from "react";
import { Card } from "@/components/ui/card";
import { SectionHeading } from "@/components/markets/chart-kit";
import MonthGrid, { tone } from "@/components/world/MonthGrid";
import { MONTH_NAMES, monthKey, type CalendarMonth, type MonthTable } from "@/lib/month-by-month";
import { signed } from "@/lib/world-instruments";

/** The month still running, under its own name in the phone list. */
function SoFar({ table, month }: { table: MonthTable; month: number }) {
  const year = table.years.find((y) => monthKey(y.year, month) === table.unfinished);
  const value = year?.cells[month];
  if (!year || value === undefined || value === null) return null;
  return (
    <p className="mt-0.5 text-right text-xs text-muted-foreground">
      <span>{`${MONTH_NAMES[month]} ${year.year} so far:`}</span> <span className={`tabular-nums ${tone(value)}`}>{signed(value)}</span>
    </p>
  );
}

function PhoneMonths({ table, calendar }: { table: MonthTable; calendar: CalendarMonth[] }) {
  return (
    <Card className="p-0">
      <ul className="divide-y">
        {calendar.map((c, m) => (
          <li key={m} className="px-4 py-2.5 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-medium">{MONTH_NAMES[m]}</span>
              <span>
                <span className="tabular-nums">{`rose in ${c.rose} of ${c.of} years,`}</span>{" "}
                <span>middle</span> <span className={`tabular-nums ${tone(c.median)}`}>{signed(c.median)}</span>
              </span>
            </div>
            <SoFar table={table} month={m} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** With five full years: the grid on a wide screen; on a phone the twelve months, and the grid behind a button. */
function Months({ table, caption }: { table: MonthTable; caption: string }) {
  const [open, setOpen] = useState(false);
  const { calendar } = table;
  if (!calendar) return <MonthGrid table={table} caption={caption} />;
  return (
    <>
      <div className="md:hidden">
        <PhoneMonths table={table} calendar={calendar} />
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-3 min-h-11 w-full rounded-md border bg-card px-4 text-sm font-medium hover:border-secondary/50">
          {open ? "Hide the year by year table" : "Show every month, year by year"}
        </button>
      </div>
      <div className={open ? "max-md:mt-3" : "max-md:hidden"}><MonthGrid table={table} caption={caption} /></div>
    </>
  );
}

export const MONTHS_TITLE = "Month by month over the years";

export function MonthsSection({ subtitle, children }: { subtitle: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby="month-by-month" className="mt-12 scroll-mt-28">
      <SectionHeading id="month-by-month" title={MONTHS_TITLE} subtitle={subtitle} />
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function MonthsBody({ table, name, source }: { table: MonthTable; name: string; source: string }) {
  return (
    <>
      <Months table={table} caption={`Change in each month, year by year: ${name}`} />
      <p className="mt-2 text-xs text-muted-foreground">{source}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {table.calendar
          ? "A deeper blue is a bigger move, up or down. The middle change has as many years above it as below. The month still running is not counted."
          : "A deeper blue is a bigger move, up or down. Counts for each calendar month are shown once there are five full years."}
      </p>
    </>
  );
}
