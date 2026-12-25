import { HOLIDAYS, isTradingDay, nseMarketStatus, type Holiday } from "@/lib/market-holidays";
import { istToday } from "@/lib/market-data";

/** "Friday, 25 December 2026", or without the year. */
const longDay = (iso: string, withYear = true): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  const weekday = d.toLocaleDateString("en-IN", { weekday: "long", timeZone: "UTC" });
  const date = d.toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "UTC" });
  return `${weekday}, ${date}${withYear ? ` ${iso.slice(0, 4)}` : ""}`;
};
const dayAndMonth = (iso: string): string => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "UTC" });

/** The answer to "is the stock market open today?", dated so a page built earlier still reads right. */
export function marketDayAnswer(now: Date = new Date(), holidays: Holiday[] = HOLIDAYS): string {
  const today = istToday(now);
  if (isTradingDay(today, "NSE", holidays)) return `Yes. NSE and BSE trade today, ${longDay(today)}, from 9:15 am to 3:30 pm.`;
  const status = nseMarketStatus(now, holidays);
  const next = status.nextMarketOpenISO ? istToday(new Date(status.nextMarketOpenISO)) : null;
  return `No. NSE and BSE are closed today, ${longDay(today)}, for ${status.holiday ?? "the weekend"}.${next ? ` They next open on ${longDay(next, false)} at 9:15 am.` : ""}`;
}

export function holidayFaqs(now: Date, year: number, holidays: Holiday[] = HOLIDAYS): Array<{ q: string; a: string }> {
  const closed = holidays.filter((h) => h.date.startsWith(String(year)) && h.exchanges.includes("NSE"));
  return [
    { q: "Is the stock market open today?", a: marketDayAnswer(now, holidays) },
    {
      q: `How many stock market holidays are there in ${year}?`,
      a: `NSE and BSE are closed on ${closed.length} weekdays in ${year}: ${closed.map((h) => `${h.name} (${dayAndMonth(h.date)})`).join(", ")}. Weekends are extra.`,
    },
    { q: "Is the stock market open on Saturday and Sunday?", a: "No. NSE and BSE trade from Monday to Friday. The exchanges sometimes hold a special weekend session, such as on Budget day or for Muhurat trading, and announce it by circular." },
    { q: "Does MCX close on the same days?", a: "Not always. On many of these days MCX shuts only its morning session and trades in the evening from 5 pm. It is listed here only when both sessions are closed." },
  ];
}
