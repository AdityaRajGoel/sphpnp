/**
 * Old symbol -> the symbol the same company trades under now. Both stay in stock_profiles with one BSE code, so a
 * list of codes must leave the old ones out, or a filing lands under whichever symbol comes last.
 */
type Rpc = { rpc: (name: string) => PromiseLike<{ data: unknown; error: { message: string } | null }> };

export async function renamedSymbols(sb: unknown): Promise<Map<string, string>> {
  const { data, error } = await (sb as Rpc).rpc("renamed_stock_symbols");
  if (error) throw new Error(`renamed symbols: ${error.message}`);
  return new Map(Object.entries((data ?? {}) as Record<string, string>));
}

/** The profiles of symbols still in use. */
export const currentOnly = <T extends { symbol: string }>(profiles: readonly T[], renamed: ReadonlyMap<string, string>): T[] =>
  profiles.filter((p) => !renamed.has(p.symbol));
