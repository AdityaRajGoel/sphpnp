import type { ReactNode } from "react";
import { CompanyLogo } from "@/components/CompanyLogo";
import type { StockHeader as Header } from "@/hooks/useStockFundamentals";
import { formatCrore } from "@/lib/fundamentals";
import { inr } from "@/components/stock/QuoteMetrics";
import AnimatedNumber from "@/components/ui/animated-number";
import { useNextBoardMeeting } from "@/hooks/useNextBoardMeeting";
import { shortDay } from "@/lib/ist";
import { AutoTerm } from "@/components/ui/term";
import { changeWhen, closedSession } from "@/lib/price-session";

type Props = { header: Header; isFno: boolean; actions: ReactNode };

const CHIP = "inline-flex items-center rounded-pill bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground";

/** One figure beside the price: a small label over the value, dash when the sync has none. */
const Figure = ({ label, value }: { label: string; value: string | null }) => (
  <div className="min-w-0">
    <dt className="text-xs text-muted-foreground"><AutoTerm>{label}</AutoTerm></dt>
    <dd className={`mt-0.5 text-base font-semibold tabular-nums ${value === null ? "text-muted-foreground" : "text-foreground"}`}>{value ?? "—"}</dd>
  </div>
);

/**
 * Name, chips and the price line. Chips state what the stock is (symbol,
 * sector, whether it trades in F&O), never how it rates. Market cap and P/E sit
 * beside the price, the ranges and volume in QuoteMetrics below.
 */
export default function StockHeader({ header, isFno, actions }: Props) {
  const change = header.change_pct;
  const nextMeeting = useNextBoardMeeting(header.symbol).data;
  const session = header.updated_at ? closedSession(header.updated_at) : null;
  return (
    <div className="surface rounded-surface border bg-card p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-5">
        {/* Under 360px (folded phones) the logo sits above the name: beside it, the name
            had ~136px and broke "Consultancy" mid-word. */}
        <div className="flex min-w-0 items-start gap-4 max-[359px]:flex-col max-[359px]:gap-3 sm:gap-5">
          <CompanyLogo name={header.name || header.symbol} symbol={header.symbol} size="lg" />
          <div className="min-w-0">
            <h1 className="text-h1 break-words text-foreground">{header.name}</h1>
            <ul className="mt-3 flex flex-wrap items-center gap-2" aria-label="About this stock">
              <li className={CHIP}>NSE: {header.symbol}</li>
              {header.sector && <li className={CHIP}>{header.sector}</li>}
              {isFno && <li className={CHIP}>F&amp;O</li>}
              {nextMeeting && <li className={CHIP} title={nextMeeting.detail ?? undefined}>Next board meeting: {shortDay(nextMeeting.date)}, {nextMeeting.purpose}</li>}
            </ul>
          </div>
        </div>
        {header.price !== null && (
          <div className="sm:text-right">
            <p className="font-mono text-[2.5rem] font-medium leading-none tracking-[-0.04em] tabular-nums text-foreground sm:text-[3.25rem]">
              <AnimatedNumber value={header.price} format={(v) => inr(v)} />
            </p>
            {change !== null && (
              <p className={`mt-2 font-mono text-sm font-semibold tabular-nums ${change >= 0 ? "text-gain" : "text-destructive"}`}>
                {change >= 0 ? "+" : "−"}{Math.abs(change).toFixed(2)}% <span className="font-sans font-normal text-muted-foreground">{changeWhen(header.updated_at)}</span>
              </p>
            )}
          </div>
        )}
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 border-t border-border pt-4">
        {/* market_cap arrives in crore; 0 is the ingest's "unknown" sentinel, hence the truthy guard. */}
        <dl className="flex gap-x-8">
          <Figure label="Market cap (company size)" value={header.market_cap ? formatCrore(header.market_cap) : null} />
          <Figure label="P/E (price ÷ earnings)" value={header.pe === null ? null : header.pe > 0 ? header.pe.toFixed(2) : "Loss-making"} />
        </dl>
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      </div>
      {header.updated_at && (
        <p className="mt-3 text-xs text-muted-foreground">
          {session ? `Closing price, ${shortDay(session)} ${session.slice(0, 4)}` : <>
            Price as of{" "}
            {new Date(header.updated_at).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })} IST
          </>}
        </p>
      )}
    </div>
  );
}
