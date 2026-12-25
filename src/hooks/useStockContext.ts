import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { loadBusinessPeers, type BusinessPeers } from "@/lib/business-peers";
import { loadCorporateActions, loadEodHistory } from "@/lib/lite-stock";
import { loadResultDates, resultReactions, type ResultReaction } from "@/lib/result-reactions";
import { onTodaysShares } from "../../supabase/functions/_shared/price-adjust";

const HOUR = 60 * 60_000;
const NONE: ResultReaction[] = [];

/** Companies in the stock's line of business; null while loading, on failure, or when BSE's class for it is not known yet. */
export function useBusinessPeers(symbol: string | undefined, business: string | null | undefined): BusinessPeers | null {
  const { data } = useQuery({
    queryKey: ["business-peers", business, symbol],
    queryFn: () => loadBusinessPeers(symbol!, business!),
    enabled: Boolean(symbol && business),
    staleTime: HOUR,
    retry: 1,
  });
  return data ?? null;
}

/** The price over each of the last few results; empty while loading and on failure. */
export function useResultReactions(symbol: string | undefined): ResultReaction[] {
  const enabled = Boolean(symbol);
  const dates = useQuery({ queryKey: ["result-dates", symbol], queryFn: () => loadResultDates(symbol!), enabled, staleTime: HOUR, retry: 1 });
  // The same keys the smaller-company page uses, so neither is fetched twice there.
  const history = useQuery({ queryKey: ["eod-history", symbol], queryFn: () => loadEodHistory(symbol!), enabled, staleTime: HOUR });
  const actions = useQuery({ queryKey: ["corporate-actions", symbol], queryFn: () => loadCorporateActions(symbol!), enabled, staleTime: HOUR });
  return useMemo(
    // Without the bonuses and splits a halved price would read as a crash: wait for them.
    () => (dates.data && history.data && actions.data ? resultReactions(dates.data, onTodaysShares(history.data, actions.data)) : NONE),
    [dates.data, history.data, actions.data],
  );
}
