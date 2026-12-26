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
