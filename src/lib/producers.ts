/** Oil by country, US bond auctions and crops by country, as stored by the sync-world producers. */
import { supabase } from "@/integrations/supabase/client";
import type { CropCountries, CropsByCountry } from "../../supabase/functions/_shared/crop-countries";
import type { OilByCountry, OilCountry } from "../../supabase/functions/_shared/oil-countries";
import type { AuctionResult, Offer, UsAuctions } from "../../supabase/functions/_shared/us-auctions";

export type { AuctionResult, CropCountries, CropsByCountry, Offer, OilByCountry, OilCountry, UsAuctions };
type Reports = { "oil-by-country": OilByCountry; "us-auctions": UsAuctions; "crops-by-country": CropsByCountry };

/** One stored report, or null before its first run. */
export async function getProducerReport<K extends keyof Reports>(key: K): Promise<Reports[K] | null> {
  const { data, error } = await supabase.from("market_reports" as never).select("data").eq("key", key).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as { data: Reports[K] } | null)?.data ?? null;
}
