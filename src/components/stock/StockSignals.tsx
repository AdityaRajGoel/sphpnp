import { AlertTriangle, CalendarClock, Lock, ShieldAlert } from "lucide-react";
import { Card } from "@/components/ui/card";
import RangeBar from "@/components/stock/RangeBar";
import { useStockMarketData } from "@/hooks/useStockMarketData";
import { SURVEILLANCE_LABEL, shortDate } from "@/lib/market-data";

// showRange: the header already draws the 52-week bar when the quote carries one; this adjusted card is the fallback.
type Props = { symbol: string; price: number | null; showRange: boolean };

/**
 * What a trader should know before anything else: exchange surveillance, F&O
 * ban, promoter pledges, index membership, lot size, the 52-week range
 * adjusted for corporate actions, and board meetings coming up.
 */
export default function StockSignals({ symbol, price, showRange }: Props) {
  const { data } = useStockMarketData(symbol);
  if (!data) return null;
  const { flags, pledge, events } = data;
  const week52 = showRange ? data.week52 : null;
  const pledged = pledge?.pledged_pct_of_promoter ?? 0;
  // Index membership and the F&O lot are StockIndexLinks' job, as links, further down the page.
  const hasAnything = flags.length > 0 || pledged > 0 || week52 || events.length > 0;
  if (!hasAnything) return null;

  return (
    <section aria-label="Key signals" className="space-y-3">
      {(flags.length > 0 || pledged > 0) && (
        <div className="flex flex-wrap gap-2">
          {flags.map((f) => (
            <span key={f.flag} title={f.detail ?? undefined}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${f.flag === "fo_ban" ? "border-destructive/40 bg-destructive/10 text-destructive" : "border-brand-orange/40 bg-brand-orange/10 text-brand-orange"}`}>
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
              {SURVEILLANCE_LABEL[f.flag]}{f.stage ? ` · ${f.stage}` : ""}
            </span>
          ))}
          {pledged > 0 && (
            <span title={`As of ${shortDate(pledge!.shp_date)} (shareholding pattern filed with NSE)`}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${pledged >= 10 ? "border-destructive/40 bg-destructive/10 text-destructive" : "border-brand-orange/40 bg-brand-orange/10 text-brand-orange"}`}>
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              Promoters pledged {pledged.toFixed(1)}% of their shares
            </span>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-flow-col md:auto-cols-fr">
        {week52?.adj_high && week52.adj_low && (
          <Card className="min-w-0 p-3">
            <div className="text-xs text-muted-foreground mb-2">52-week range, adjusted for splits and bonuses</div>
            <div className="flex items-center gap-2 text-xs tabular-nums">
              <span className="font-semibold">₹{week52.adj_low.toLocaleString("en-IN")}</span>
              <RangeBar low={week52.adj_low} high={week52.adj_high} value={price} label="52-week range, adjusted" />
              <span className="font-semibold">₹{week52.adj_high.toLocaleString("en-IN")}</span>
            </div>
            <div className="mt-1 flex justify-between text-xs text-muted-foreground"><span>{shortDate(week52.low_date)}</span><span>{shortDate(week52.high_date)}</span></div>
          </Card>
        )}
        {events.length > 0 && (
          <Card className="min-w-0 p-3">
            <div className="text-xs text-muted-foreground mb-2 flex items-center gap-1.5"><CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />Coming up</div>
            <ul className="space-y-1">
              {events.slice(0, 3).map((e) => (
                <li key={e.event_key} className="text-sm"><span className="font-semibold tabular-nums">{shortDate(e.event_date)}</span> · {e.purpose}</li>
              ))}
            </ul>
          </Card>
        )}
      </div>
      {flags.some((f) => f.flag === "fo_ban") && (
        <p className="flex items-start gap-2 text-xs text-destructive"><AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />In the F&amp;O ban period: open interest crossed 95% of the market-wide limit, so only positions that reduce exposure may be taken.</p>
      )}
    </section>
  );
}
