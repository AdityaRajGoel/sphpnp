import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { CalendarEvent } from "@/lib/market-data";
import { istDay } from "@/lib/ist";
import { isPrerender } from "@/lib/prerender";

export type NextBoardMeeting = { date: string; purpose: string; detail: string | null; source: "nse" | "bse" };

/** The earliest board meeting today or later, from the exchange calendars; null when none is announced. */
export async function fetchNextBoardMeeting(symbol: string, today = istDay(new Date().toISOString())): Promise<NextBoardMeeting | null> {
  const { data, error } = await (supabase.from("corporate_calendar" as never) as ReturnType<typeof supabase.from>)
    .select("event_date,purpose,detail,source").eq("symbol", symbol).gte("event_date", today).order("event_date").limit(1);
  if (error) throw new Error(error.message);
  const row = ((data ?? []) as unknown as Pick<CalendarEvent, "event_date" | "purpose" | "detail" | "source">[])[0];
  return row ? { date: row.event_date, purpose: row.purpose, detail: row.detail, source: row.source } : null;
}

/** For the stock header's "Next board meeting" chip and the timeline's top row; one cached query serves both. */
export function useNextBoardMeeting(symbol: string | undefined) {
  return useQuery({
    queryKey: ["next-board-meeting", symbol],
    queryFn: () => fetchNextBoardMeeting(symbol!),
    enabled: !!symbol && !isPrerender(),
    staleTime: 30 * 60_000,
  });
}
