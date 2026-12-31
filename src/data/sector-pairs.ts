import type { WorldSector } from "../../supabase/functions/_shared/world-stocks";

/**
 * Our Indian sectors matched by hand to the world's sectors, only where the two
 * hold the same kind of business. Left out on purpose, because a match would mix
 * unlike companies: Auto, Consumer, Defence, Diversified, Energy (ours also
 * holds power companies), Infra, Tech and Telecom.
 */
export type SectorPair = { india: string; world: WorldSector; note?: string };

const WIDE_FINANCE = "The world's financial sector holds banks, insurers and other finance companies together.";
const WIDE_MATERIALS = "The world's materials sector holds chemicals, metals and building materials together.";

export const SECTOR_PAIRS: readonly SectorPair[] = [
  { india: "IT", world: "technology", note: "The world's technology sector also holds makers of chips and devices." },
  { india: "Banking", world: "financials", note: WIDE_FINANCE },
  { india: "NBFC", world: "financials", note: WIDE_FINANCE },
  { india: "Insurance", world: "financials", note: WIDE_FINANCE },
  { india: "Pharma", world: "health-care", note: "The world's health care sector also holds hospitals, insurers and device makers." },
  { india: "FMCG", world: "consumer-staples" },
  { india: "Metals", world: "materials", note: WIDE_MATERIALS },
  { india: "Chemicals", world: "materials", note: WIDE_MATERIALS },
];
