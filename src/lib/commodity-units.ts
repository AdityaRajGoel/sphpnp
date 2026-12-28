/**
 * What a world commodity price comes to in the units India trades it in. Weights
 * are the contracts' own: a troy ounce is 31.1035 g, a bushel of wheat or
 * soybeans 60 lb and one of corn 56 lb, a US hundredweight 100 lb and a short ton 2,000 lb.
 */
const TROY_OUNCE_G = 31.1034768;
const POUND_KG = 0.45359237;
const GALLON_L = 3.785411784;
const BARREL_L = 158.987294928;

type IndianUnit = { factor: number; unit: string };
const perQuintal = (poundsInBushel: number): IndianUnit => ({ factor: 100 / (poundsInBushel * POUND_KG), unit: "quintal" });
const PER_POUND: IndianUnit = { factor: 1 / POUND_KG, unit: "kg" };
const PER_10_GRAMS: IndianUnit = { factor: 10 / TROY_OUNCE_G, unit: "10 grams" };

const UNITS: Record<string, IndianUnit> = {
  "GC=F": PER_10_GRAMS, "PL=F": PER_10_GRAMS, "PA=F": PER_10_GRAMS,
  "SI=F": { factor: 1000 / TROY_OUNCE_G, unit: "kg" },
  "HG=F": PER_POUND, "SB=F": PER_POUND, "KC=F": PER_POUND, "CT=F": PER_POUND, "ZL=F": PER_POUND, "OJ=F": PER_POUND, "LE=F": PER_POUND,
  "ALI=F": { factor: 1 / 1000, unit: "kg" }, "CC=F": { factor: 1 / 1000, unit: "kg" },
  "ZM=F": { factor: 1 / (2000 * POUND_KG), unit: "kg" }, "ZR=F": { factor: 1 / (100 * POUND_KG), unit: "kg" },
  "ZW=F": perQuintal(60), "ZS=F": perQuintal(60), "ZC=F": perQuintal(56),
  "BZ=F": { factor: 1 / BARREL_L, unit: "litre" }, "CL=F": { factor: 1 / BARREL_L, unit: "litre" },
  "RB=F": { factor: 1 / GALLON_L, unit: "litre" }, "HO=F": { factor: 1 / GALLON_L, unit: "litre" },
};

/** A price in rupees for the contract's own unit, restated for the Indian one: gold per 10 grams, silver per kg. */
export function inIndianUnits(symbol: string, rupees: number): { value: number; unit: string } | null {
  const to = UNITS[symbol];
  return to ? { value: rupees * to.factor, unit: to.unit } : null;
}
