import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useLiveMarket } from "@/hooks/useLiveMarket";
import { marketSnapshots, type MarketStatus, type Snapshot } from "@/lib/market-data";
import { isPrerender } from "@/lib/prerender";
import { signedPercent } from "@/lib/format-market";

type Quote = { label: string; title: string; to: string; value: string | null; change: string | null; up: boolean | null; pending: boolean };

const pct = (v: number | null | undefined) => (v === null || v === undefined ? null : signedPercent(v));
const isFlat = (change: string | null) => !!change && /^[+-]?0(\.0+)?%$/.test(change.trim());
const monthOf = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }) : null);
const timeOf = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }) : null);

/**
 * NIFTY 50, BANK NIFTY, GIFT NIFTY (Nifty futures on NSE IX) and India VIX,
 * pinned at the top of every page. The two indices and VIX come from the live
 * feed the ticker already polls; GIFT NIFTY from the market-status snapshot
 * sync-market-data writes, which is near-live where NSE's own near-month
 * future would only be yesterday's close.
 */
export default function MarketStrip() {
  const { indices, vix, loading } = useLiveMarket();
  const status = useQuery({
    queryKey: ["market-status-strip"],
    queryFn: () => marketSnapshots<MarketStatus>(["market_status"]),
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
    // Never in the build's prerender: ~1,200 captures would each query the database
    // and bake a stale quote into the static HTML (the live feed skips it too).
    enabled: !isPrerender(),
  });
  const gift = (status.data?.[0] as Snapshot<MarketStatus> | undefined)?.payload.gift_nifty ?? null;
  const index = (key: string) => indices.find((i) => i.key === key);
  const nifty = index("NIFTY");
  const bank = index("BANKNIFTY");

  const quotes: Quote[] = [
    { label: "NIFTY 50", title: "NIFTY 50 index", to: "/indices/nifty-50", value: nifty?.price ?? null, change: nifty?.change ?? null, up: nifty?.up ?? null, pending: loading },
    { label: "BANK NIFTY", title: "NIFTY BANK index", to: "/indices/nifty-bank", value: bank?.price ?? null, change: bank?.change ?? null, up: bank?.up ?? null, pending: loading },
    {
      label: `GIFT NIFTY${gift?.expiry ? ` ${monthOf(gift.expiry)}` : ""}`,
      title: `Nifty 50 futures on NSE International Exchange${gift?.expiry ? `, ${monthOf(gift.expiry)} contract` : ""}${gift?.as_of ? `, as of ${timeOf(gift.as_of)} IST` : ""}`,
      to: "/markets/gift-nifty",
      value: gift ? gift.last.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : null,
      change: pct(gift?.change_pct),
      up: gift?.change_pct == null ? null : gift.change_pct >= 0,
      pending: status.isPending,
    },
    { label: "INDIA VIX", title: "India VIX, NSE's volatility index", to: "/market-pulse", value: vix?.price ?? null, change: vix?.change ?? null, up: vix?.up ?? null, pending: loading },
  ];

  return (
    <div className="border-b border-white/10 bg-hero text-primary-foreground">
      <ul aria-label="Market indices" className="container mx-auto flex h-7 items-center gap-5 overflow-x-auto px-4 text-xs [scrollbar-width:none] md:justify-end [&::-webkit-scrollbar]:hidden">
        {quotes.map((q) => (
          <li key={q.title} className="shrink-0">
            <Link to={q.to} title={q.title} className="inline-flex min-h-6 items-center gap-1.5 whitespace-nowrap hover:text-secondary">
              <span className="font-semibold text-primary-foreground/70">{q.label}</span>
              {q.value === null && q.pending ? (
                <span aria-label="loading" className="inline-block h-2.5 w-14 animate-pulse rounded bg-white/15" />
              ) : q.value === null ? (
                // Loaded, and the feed has no quote: say so rather than look like it is still loading.
                // `relative` keeps the hidden text inside the strip's scroll area; without it, it widened every phone page.
                <span className="relative text-primary-foreground/60"><span aria-hidden="true">—</span><span className="sr-only">not available</span></span>
              ) : (
                <>
                  <span className="tabular-nums font-medium">{q.value}</span>
                  {q.change && (
                    <span className={`tabular-nums ${isFlat(q.change) || q.up === null ? "text-primary-foreground/60" : q.up ? "text-emerald-400" : "text-red-400"}`}>{q.change}</span>
                  )}
                </>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
