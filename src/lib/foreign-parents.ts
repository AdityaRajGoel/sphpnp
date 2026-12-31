import { FOREIGN_PARENTS, type ForeignParentPair } from "@/data/foreign-parents";

export const foreignParentOf = (symbol: string): ForeignParentPair | null =>
  FOREIGN_PARENTS.find((p) => p.symbol === symbol.toUpperCase()) ?? null;

export const listedInIndia = (foreignSymbol: string): ForeignParentPair[] => FOREIGN_PARENTS.filter((p) => p.foreign.includes(foreignSymbol));
