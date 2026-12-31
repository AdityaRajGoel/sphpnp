import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useScreenerUniverse } from "@/hooks/useScreenerUniverse";
import { istToday } from "@/lib/market-data";
import { withCompanies, type CompanyFact } from "@/lib/market-calendar";
import { loadCalendar } from "@/lib/market-calendar-load";

const STALE_MS = 10 * 60_000;

/** The calendar with company names and sizes filled in, from today in Indian time. */
export function useMarketCalendar() {
  const today = istToday();
  const calendar = useQuery({ queryKey: ["market-calendar", today], queryFn: () => loadCalendar(today), staleTime: STALE_MS });
  const universe = useScreenerUniverse();
  const entries = useMemo(() => {
    const facts = new Map<string, CompanyFact>([...(universe.data ?? [])].flatMap(([symbol, row]) => (row.quote ? [[symbol, { name: row.quote.name, cap: row.quote.market_cap }]] : [])));
    // A page built earlier in the day can hold yesterday's rows, which never show.
    return withCompanies((calendar.data?.entries ?? []).filter((e) => e.date >= today), facts);
  }, [calendar.data, universe.data, today]);
  return { today, entries, calendar, loading: calendar.isPending || universe.isPending };
}
