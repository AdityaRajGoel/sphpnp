import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Term } from "@/components/ui/term";
import { GmpNote } from "@/components/ipo/GmpNotice";
import { formatGmp, formatGmpPercent, formatMinInvestment, formatRupees, gmpPercent, type Ipo } from "@/lib/ipo";
import { impliedListingPrice } from "@/lib/ipo-sections";
import { shortDate } from "@/lib/market-data";

/**
 * Every row of figure cards uses this one grid, so a card is the same width in
 * the issue row and the listing row, and each card spans three subgrid rows
 * (label, figure, note): a label that wraps to two lines moves the figures in
 * its whole row down together, and cards in a row share one height.
 *
 * The grid has no row gap; cards carry a bottom margin instead (cancelled under
 * the last row by the section's negative margin). A row gap would be inherited
 * by the subgrid as the gap between label, figure and note, and a smaller one
 * set on the card left the difference as dead space at the foot of cards with
 * no note.
 */
const FIGURE_GRID = "grid grid-cols-2 gap-x-3 -mb-3 md:gap-x-4 md:-mb-4 lg:grid-cols-5";
/** Full width on phones, one column from lg: the featured card of each row. */
const WIDE = "col-span-2 lg:col-span-1";

type FigureCardProps = {
  label: ReactNode;
  value: string;
  note?: ReactNode;
  tone?: "up" | "down";
  className?: string;
};

const FigureCard = ({ label, value, note, tone, className = "" }: FigureCardProps) => (
  <Card className={`row-span-3 mb-3 grid min-w-0 grid-rows-subgrid gap-y-1 p-3 md:mb-4 md:p-4 ${className}`}>
    <p className="text-xs text-muted-foreground">{label}</p>
    <p className={`font-heading text-lg font-bold tabular-nums break-words md:text-xl ${tone === "up" ? "text-gain" : tone === "down" ? "text-destructive" : ""}`}>{value}</p>
    {note && <div className="text-xs text-muted-foreground">{note}</div>}
  </Card>
);

const signedPct = (v: number | null) => (v === null ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`);
const toneOf = (v: number | null | undefined): "up" | "down" | undefined => (v == null ? undefined : v >= 0 ? "up" : "down");

/** Where the listing price comes from: NSE's special pre-open price, or the exchange's opening price on a BSE-only listing. */
function listingPriceNote(ipo: Ipo): string | undefined {
  if (ipo.nse_symbol) return `NSE ${ipo.nse_symbol}, special pre-open price`;
  if (ipo.listing_exchange && ipo.listing_price !== null) return `${ipo.listing_exchange} opening price`;
  return undefined;
}

/** "₹69.20 last traded, 12 Dec 2026": a close from NSE bars, the last traded price from an issue page. */
function latestPriceNote(ipo: Ipo): string | undefined {
  if (!ipo.latest_close) return undefined;
  const price = formatRupees(ipo.latest_close, 2);
  const kind = ipo.nse_symbol ? "close" : "last traded";
  const on = ipo.latest_close_date ? `, ${shortDate(ipo.latest_close_date)}` : "";
  return `${price} ${kind}${on}`;
}

/**
 * The issue's headline figures: the smallest application, the band, the size
 * and the grey-market pair. Minimum investment is as the issue page publishes
 * it - for an SME issue that is two lots, which lot size x price would halve -
 * and absent until the page has been read, said so rather than computed.
 */
export function IpoIssueFigures({ ipo }: { ipo: Ipo }) {
  const min = formatMinInvestment(ipo);
  const listed = ipo.status === "listed";
  const pct = gmpPercent(ipo);
  // A listed issue's grey market has closed: "not yet" would promise a quote that cannot come.
  const gmpValue = listed && ipo.gmp === null ? "Not recorded" : formatGmp(ipo.gmp);
  return (
    <section aria-label="Key figures" className={`${FIGURE_GRID} mt-8`}>
      <FigureCard
        className={`${WIDE} border-secondary/40 bg-secondary/5`}
        label={<>Minimum investment{ipo.min_investment_category ? ` (${ipo.min_investment_category})` : ""}</>}
        value={min ? min.amount : "Not yet published"}
        note={min?.basis ? `${min.basis} at the upper price band` : undefined}
      />
      <FigureCard label={<Term id="ipo-price-band">Price band</Term>} value={ipo.price} />
      <FigureCard label="Issue size" value={ipo.size} />
      {/* Neutral ink (no tone): GMP is an unofficial indication, not a verdict. */}
      <FigureCard
        label={<>{listed ? "Last " : "Latest "}<Term id="gmp">GMP</Term>{listed ? " before listing" : ""}</>}
        value={gmpValue}
        note={<>{pct !== null && <span className="mb-1 block">{formatGmpPercent(pct)} of the ₹{ipo.price_band_max} upper band</span>}<GmpNote /></>}
      />
      <FigureCard label={<><Term id="gmp">GMP</Term>-implied listing price</>} value={formatRupees(impliedListingPrice(ipo))} note={<GmpNote />} />
    </section>
  );
}

/** How the issue listed and has traded since; nothing until it has listed. */
export function IpoListingFigures({ ipo }: { ipo: Ipo }) {
  if (ipo.listing_gain_pct === null && ipo.listing_day_close == null) return null;
  return (
    <section aria-label="Listing performance" className={`${FIGURE_GRID} mt-3 md:mt-4`}>
      {ipo.listing_date && (
        <FigureCard className={WIDE} label="Listed on" value={shortDate(ipo.listing_date)} note={ipo.listing_exchanges ?? ipo.listing_exchange ?? undefined} />
      )}
      {/* Without a published opening price (a BSE listing read from peers tables) the two cards would only say "—". */}
      {ipo.listing_price !== null && (
        <>
          <FigureCard label="Listing price" value={formatRupees(ipo.listing_price, 2)} note={listingPriceNote(ipo)} />
          <FigureCard label={<Term id="listing-gain">Listing gain</Term>} value={signedPct(ipo.listing_gain_pct)} note="Listing price against the issue price" tone={toneOf(ipo.listing_gain_pct)} />
        </>
      )}
      <FigureCard
        label="First-day close"
        value={formatRupees(ipo.listing_day_close ?? null, 2)}
        note={ipo.listing_day_close_gain_pct == null ? undefined : `${signedPct(ipo.listing_day_close_gain_pct)} on the issue price`}
      />
      <FigureCard label="Since issue" value={signedPct(ipo.gain_since_issue_pct ?? null)} note={latestPriceNote(ipo)} tone={toneOf(ipo.gain_since_issue_pct)} />
    </section>
  );
}
