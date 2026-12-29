import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { useStockMembership } from "@/components/stock/StockIndexLinks";
import { etfName, etfPath, loadEtfs } from "@/lib/etf-page";
import { stockEtfs } from "@/lib/index-followers";
import { indexTitle, listSlug } from "@/lib/market-lists";

const STALE_MS = 60 * 60_000;

/** ETFs on the indices the company is in. Nothing when there are none. */
export default function StockEtfs({ symbol }: { symbol: string }) {
  const indices = useStockMembership(symbol).data?.indices ?? [];
  const etfs = useQuery({ queryKey: ["nse-etfs"], queryFn: loadEtfs, staleTime: STALE_MS, enabled: indices.length > 0 });
  const rows = stockEtfs(indices, etfs.data ?? []);
  if (rows.length === 0) return null;

  return (
    <section aria-labelledby="stock-etfs">
      <SectionHeader compact id="stock-etfs" title="ETFs on its indices" className="mb-3"
        description="These funds follow an index that includes the company. Up to two are shown for each index, the most traded first." />
      <Card className="p-0">
        <ul>
          {rows.map(({ etf, index }) => (
            <li key={etf.symbol} className="flex flex-col gap-x-4 border-b border-border px-4 py-2.5 text-sm last:border-0 sm:flex-row sm:items-baseline sm:justify-between">
              <Link to={etfPath(etf.symbol)} translate="no" className="py-1 font-medium underline-offset-2 hover:text-secondary hover:underline">{etfName(etf)}</Link>
              <span className="text-xs text-muted-foreground sm:text-right">
                Follows <Link to={`/indices/${listSlug(index)}`} className="underline underline-offset-4 hover:text-secondary">{indexTitle(index)}</Link>
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <p className="mt-2 text-xs text-muted-foreground">Source: NSE's list of ETFs and NSE Indices' constituent lists. Not investment advice.</p>
    </section>
  );
}
