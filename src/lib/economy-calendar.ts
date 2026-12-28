import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";
import { expiryCalendar, HOLIDAYS_THROUGH } from "../../supabase/functions/_shared/market-holidays";
import { dedupeEvents } from "@/lib/results-calendar";
import type { CalendarEvent } from "@/lib/market-data";

/**
 * /economy/calendar: dated releases and events for the next few months.
 *
 * PONYTAIL: RBI and MoSPI dates are typed in from their published calendars and
 * need a yearly update (see the two lists below). AMFI, NSDL and F&O expiry dates
 * are derived by rule, so they need none (expiry holiday shifts need HOLIDAYS
 * for the new year in supabase/functions/_shared/market-holidays.ts).
 */

export type CalCategory = "rbi" | "mospi" | "amfi" | "nsdl" | "expiry" | "results";
export type CalEvent = { date: string; category: CalCategory; title: string; note?: string; href?: string };

export const CATEGORY_LABEL: Record<CalCategory, string> = {
  rbi: "RBI policy", mospi: "MoSPI data", amfi: "AMFI monthly", nsdl: "NSDL FPI", expiry: "F&O expiry", results: "Results",
};

export const SOURCES: Record<Exclude<CalCategory, "results">, { label: string; url: string }> = {
  rbi: { label: "RBI: MPC schedule 2026-27 (press release, 23 Mar 2026)", url: "https://www.rbi.org.in/scripts/FS_PressRelease.aspx?fn=2752&prid=62422" },
  mospi: { label: "MoSPI: Advance Release Calendar 2026-27", url: "https://www.mospi.gov.in/advance-release-calendar" },
  amfi: { label: "AMFI: monthly data", url: "https://www.amfiindia.com/research-information/amfi-monthly" },
  nsdl: { label: "NSDL: FPI fortnightly reports", url: "https://www.fpi.nsdl.co.in/" },
  expiry: { label: "NSE: F&O expiry rules", url: "https://www.nseindia.com/products-services/equity-derivatives-contract-specifications" },
};

// NEEDS A YEARLY UPDATE. RBI publishes the next year's MPC schedule around March.
// Decision day is the last day of each three-day meeting. FY2027-28 is not published yet.
export const RBI_MPC_DECISIONS = ["2026-12-04", "2027-02-05"];

// NEEDS A YEARLY UPDATE. From MoSPI's Advance Release Calendar 2026-27 (updated to Oct 2026).
// MoSPI: "in case of holidays, reports release on the next working day"; dates can change.
export const MOSPI_RELEASES: { date: string; title: string }[] = [
  { date: "2026-12-12", title: "CPI inflation (November)" },
  { date: "2026-12-28", title: "IIP, industrial output (November)" },
  { date: "2027-01-07", title: "GDP First Advance Estimates, FY 2026-27" },
  { date: "2027-01-12", title: "CPI inflation (December)" },
  { date: "2027-01-28", title: "IIP, industrial output (December)" },
  { date: "2027-02-12", title: "CPI inflation (January)" },
  { date: "2027-02-26", title: "GDP Second Advance Estimates and Q3 estimates, FY 2026-27" },
  { date: "2027-02-28", title: "IIP, industrial output (January)" },
  { date: "2027-03-12", title: "CPI inflation (February)" },
  { date: "2027-03-28", title: "IIP, industrial output (February)" },
];

const WEEKEND_NOTE = "Falls on a weekend; MoSPI releases on the next working day";
const isWeekend = (iso: string) => [0, 6].includes(new Date(`${iso}T00:00:00Z`).getUTCDay());

const monthOf = (iso: string) => iso.slice(0, 7);
const dayMonth = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "UTC" });
const lastDayOf = (ym: string) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).toISOString().slice(0, 10);
const nextMonth = (ym: string) => { const d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 1)); return d.toISOString().slice(0, 7); };

/** Every month (YYYY-MM) touched by the window. */
function monthsIn(from: string, to: string): string[] {
  const out: string[] = [];
  for (let m = monthOf(from); m <= monthOf(to); m = nextMonth(m)) out.push(m);
  return out;
}

/** Events from `from` to `to` inclusive, oldest first. `resultsByDay` maps a date to the number of companies with a results board meeting. */
export function buildCalendar(from: string, to: string, resultsByDay: Map<string, number> = new Map()): CalEvent[] {
  const events: CalEvent[] = [];
  for (const date of RBI_MPC_DECISIONS) events.push({ date, category: "rbi", title: "RBI Monetary Policy Committee decision", note: "Policy rates announced at the close of the three-day meeting" });
  for (const r of MOSPI_RELEASES) events.push({ date: r.date, category: "mospi", title: r.title, note: isWeekend(r.date) ? WEEKEND_NOTE : undefined });
  for (const m of monthsIn(from, to)) {
    // AMFI posts the month's category flows and SIP data around the 8th-10th; there is no fixed date.
    events.push({ date: `${m}-10`, category: "amfi", title: "AMFI monthly data, expected by about this date", note: "Category flows, SIP and AUM for the previous month; published between the 8th and 10th" });
    // NSDL's FPI reports cover fortnights ending on the 15th and the month end.
    for (const date of [`${m}-15`, lastDayOf(m)]) events.push({ date, category: "nsdl", title: "FPI fortnight ends", note: "NSDL's sector-wise fortnightly report follows within days" });
  }
  for (const e of expiryCalendar(from, 400).filter((x) => x.kind === "monthly")) {
    events.push({ date: e.date, category: "expiry", title: `${e.exchange} monthly F&O expiry`, note: e.shifted ? `Moved from ${dayMonth(e.scheduled)} for a holiday` : e.date > HOLIDAYS_THROUGH ? `${e.contracts}. Earlier if an exchange holiday falls on this day: that year's holiday list is not out yet` : e.contracts, href: "/fno" });
  }
  for (const [date, n] of resultsByDay) events.push({ date, category: "results", title: `${n.toLocaleString("en-IN")} ${n === 1 ? "company" : "companies"} with results board meetings`, href: `/results-calendar?day=${date}` });
  return events.filter((e) => e.date >= from && e.date <= to).sort((a, b) => a.date.localeCompare(b.date) || a.category.localeCompare(b.category));
}

/** Companies with a results board meeting, per day, from the corporate calendar. */
export function countResultsByDay(events: CalendarEvent[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of dedupeEvents(events)) if (e.types.includes("results")) out.set(e.event_date, (out.get(e.event_date) ?? 0) + 1);
  return out;
}

export async function fetchResultsByDay(from: string, to: string): Promise<Map<string, number>> {
  const rows = await allPages<CalendarEvent>((a, b) =>
    (supabase.from("corporate_calendar" as never) as ReturnType<typeof supabase.from>)
      .select("*").gte("event_date", from).lte("event_date", to).order("event_key").range(a, b) as unknown as PromiseLike<{ data: CalendarEvent[] | null; error: { message: string } | null }>,
  );
  return countResultsByDay(rows);
}
