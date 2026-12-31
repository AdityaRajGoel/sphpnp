/** Reads for new US listings, rupee forwards abroad and coin futures and options, stored in market_reports. */
import { supabase } from "@/integrations/supabase/client";
import type { Coin, CryptoDerivatives } from "../../supabase/functions/_shared/crypto-derivatives";
import type { RupeeOffshore } from "../../supabase/functions/_shared/rupee-offshore";
import type { UsListing, UsListings } from "../../supabase/functions/_shared/us-listings";

export type { Coin, CryptoDerivatives, RupeeOffshore, UsListing, UsListings };

/** One stored report, or null before its first run. */
async function read<T>(key: string): Promise<T | null> {
  const { data, error } = await supabase.from("market_reports" as never).select("data").eq("key", key).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as { data: T } | null)?.data ?? null;
}

export const getUsListings = () => read<UsListings>("us-listings");
export const getRupeeOffshore = () => read<RupeeOffshore>("rupee-offshore");
export const getCryptoDerivatives = (coin: Coin) => read<CryptoDerivatives>(`crypto-derivatives:${coin}`);

/** "$1.2B". */
export const dollars = (value: number): string => `$${new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(value)}`;
export const decimals = (value: number, places = 2): string => value.toLocaleString("en-IN", { minimumFractionDigits: places, maximumFractionDigits: places });
export const signed = (value: number): string => `${value > 0 ? "+" : ""}${decimals(value)}%`;
