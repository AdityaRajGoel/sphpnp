import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { instrumentPath, WORLD_HREF } from "@/lib/market-pages";
import { getWorldBoard } from "@/lib/world-markets";
import { signed, signedTone } from "@/lib/world-instruments";

/** What an Indian session opens on. The rest is under /global-markets. */
const CUES = [["^GSPC", "S&P 500"], ["^IXIC", "Nasdaq"], ["^N225", "Nikkei 225"], ["^HSI", "Hang Seng"], ["^FTSE", "FTSE 100"]] as const;

/** Market Pulse's one line about the rest of the world, with the way to it. */
export default function WorldCuesLine({ className = "" }: { className?: string }) {
  const { data, isLoading } = useQuery({ queryKey: ["world-board"], queryFn: getWorldBoard, staleTime: 15 * 60_000, retry: 1 });
  const rows = CUES.flatMap(([symbol, name]) => {
    const row = data?.groups.world.find((r) => r.symbol === symbol);
    return row ? [{ symbol, name, day: row.day }] : [];
  });
  return (
    <div className={`flex min-h-12 flex-wrap items-center gap-x-6 gap-y-2 border-y py-2 text-sm ${className}`}>
      <span className="font-medium">World markets</span>
      {isLoading && <Skeleton className="h-5 w-64" />}
      {rows.map((r) => <Link key={r.symbol} to={instrumentPath(r.symbol) ?? WORLD_HREF} className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline max-md:min-h-9"><span className="text-muted-foreground">{r.name}</span><span className={`tabular-nums ${signedTone(r.day)}`}>{signed(r.day, "%", 2)}</span></Link>)}
      <Link to={WORLD_HREF} className="inline-flex items-center font-medium text-secondary underline-offset-4 hover:underline max-md:min-h-9 md:ml-auto">All global markets</Link>
    </div>
  );
}
