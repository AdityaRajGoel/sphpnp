import { useQuery } from "@tanstack/react-query";
import { fetchStockStreaks, STREAK_RULE_NOTE, streakSentences } from "@/lib/holding-streaks";
import { STALE_MS } from "@/lib/screens-shared";

/** One line per holder group whose share has moved one way for three quarter ends or more. Nothing otherwise. */
export default function HoldingStreaks({ symbol, className = "" }: { symbol: string; className?: string }) {
  const { data } = useQuery({ queryKey: ["holding-streaks", symbol], queryFn: () => fetchStockStreaks(symbol), staleTime: STALE_MS });
  const lines = streakSentences(data ?? []);
  if (lines.length === 0) return null;
  return (
    <div className={className}>
      <ul className="space-y-1 text-sm">
        {lines.map((l) => <li key={l.key}>{l.text}</li>)}
      </ul>
      <p className="mt-1 text-xs text-muted-foreground">Source: quarterly shareholding filings, via screener.in</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{STREAK_RULE_NOTE}</p>
    </div>
  );
}
