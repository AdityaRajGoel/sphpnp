import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import UpdateList from "@/components/watchlist/UpdateList";
import WhenNear from "@/components/ui/WhenNear";
import type { WatchlistItem } from "@/hooks/useWatchlist";
import { istDay } from "@/lib/ist";
import { MAX_SYMBOLS, loadComing, loadLately, watched } from "@/lib/watchlist-updates";

const STALE_MS = 15 * 60_000;

export default function CompanyUpdates({ items }: { items: readonly WatchlistItem[] }) {
  if (items.length === 0) return null;
  return (
    <section className="mt-10" aria-labelledby="company-updates">
      <h2 id="company-updates" className="text-h3">Your companies: what is coming and what was filed</h2>
      <WhenNear className="min-h-[40rem]">
        <Lists items={items} />
      </WhenNear>
    </section>
  );
}

function Lists({ items }: { items: readonly WatchlistItem[] }) {
  const { symbols, names, more } = useMemo(() => watched(items), [items]);
  const today = istDay(new Date().toISOString());
  const key = [...symbols].sort().join(",");
  const coming = useQuery({ queryKey: ["watchlist-coming", key, today], queryFn: () => loadComing(symbols, names, today), staleTime: STALE_MS });
  const lately = useQuery({ queryKey: ["watchlist-lately", key, today], queryFn: () => loadLately(symbols, names, today), staleTime: STALE_MS });
  return (
    <>
      {more > 0 && <p className="mt-2 text-sm text-muted-foreground">{`Only the first ${MAX_SYMBOLS} companies you follow are covered here.`}</p>}
      <div className={`mt-4 grid items-start gap-4 lg:grid-cols-2 ${coming.isPending || lately.isPending ? "min-h-[40rem]" : ""}`}>
        <UpdateList
          title="Coming up in the next 30 days"
          empty="No results date, dividend, split or bonus date is on record for your companies in the next 30 days."
          source="From board meeting notices and corporate actions filed with NSE and BSE."
          part={coming.data} broken={coming.isError}
        />
        <UpdateList
          title="Filed in the last 30 days"
          empty="No order, deal, credit rating, large holder or results filing is on record for your companies in the last 30 days."
          source="From company and shareholder filings to NSE. The date is the day of filing."
          part={lately.data} broken={lately.isError}
        />
      </div>
    </>
  );
}
