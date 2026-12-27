// The IPO list prints one "Issue Price", so a stored band is often just its top
// ("₹574" for a ₹545-574 issue). NSE's own record has both ends.

type Band = { price_band_min: number | null; price_band_max: number | null };

/**
 * The stored band, with its lower end taken from another source when the stored
 * one is a single price that is the top of that source's range. A different top
 * means a different figure (or a fixed price), so the stored band stands.
 */
export function widerBand<T extends Band>(stored: T, other: Band | null | undefined): Band {
  const { price_band_min, price_band_max } = stored;
  const kept = { price_band_min, price_band_max };
  if (!other || other.price_band_min === null || other.price_band_max === null || price_band_max === null) return kept;
  const single = price_band_min === null || Number(price_band_min) === Number(price_band_max);
  if (!single || Number(other.price_band_max) !== Number(price_band_max)) return kept;
  const low = Number(other.price_band_min);
  return low > 0 && low < Number(price_band_max) ? { price_band_min: low, price_band_max } : kept;
}

type Issue = Band & { open_date: string | null; close_date: string | null; listing_date: string | null };
export type ExchangeRecord = Band & { issue_start: string | null; issue_end: string | null; listing_date: string | null };

/**
 * The stored issue, with what it lacks taken from the exchange's own record: a whole band, the
 * bidding dates, the listing date. A stored figure is never replaced here, only its lower price
 * (see widerBand). One MobiKwik (Dec 2024) had none of them and read "Closed, price band TBA".
 */
export function withExchangeRecord<T extends Issue>(stored: T, nse: ExchangeRecord | null | undefined): T {
  if (!nse) return stored;
  const hasBand = stored.price_band_min !== null || stored.price_band_max !== null;
  return {
    ...stored,
    ...(hasBand ? widerBand(stored, nse) : { price_band_min: nse.price_band_min, price_band_max: nse.price_band_max }),
    open_date: stored.open_date ?? nse.issue_start,
    close_date: stored.close_date ?? nse.issue_end,
    listing_date: stored.listing_date ?? nse.listing_date,
  };
}
