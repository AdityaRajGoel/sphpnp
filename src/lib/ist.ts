/** India Standard Time helpers: every time on the site's filings pages is IST, whatever the reader's clock says. */

const TZ = "Asia/Kolkata";
const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const timeFmt = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
const longDayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric" });
const shortDayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, day: "numeric", month: "short" });

/** The IST calendar day of an instant, as yyyy-mm-dd. */
export const istDay = (iso: string): string => dayFmt.format(new Date(iso));

/** The IST clock time of an instant, "21:32". */
export const istTime = (iso: string): string => timeFmt.format(new Date(iso));

/** A yyyy-mm-dd day as "Fri, 11 Dec 2026", or Today / Yesterday relative to `now`. */
export function dayHeading(day: string, now = Date.now()): string {
  const today = istDay(new Date(now).toISOString());
  if (day === today) return "Today";
  if (day === istDay(new Date(now - 86_400_000).toISOString())) return "Yesterday";
  return longDayFmt.format(new Date(`${day}T12:00:00+05:30`));
}

/** "22 Dec" for a yyyy-mm-dd day. */
export const shortDay = (day: string): string => shortDayFmt.format(new Date(`${day}T12:00:00+05:30`));

/** An instant as "11 Dec 2026, 21:32 IST", for a title attribute. */
export const istStamp = (iso: string): string => `${longDayFmt.format(new Date(iso))}, ${istTime(iso)} IST`;
