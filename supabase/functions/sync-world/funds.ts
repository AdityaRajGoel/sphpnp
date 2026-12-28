// The cost, size and holdings of every exchange-traded fund in the catalog, kept in world_instruments.extra.fund.
import { INSTRUMENTS, isFund } from "../_shared/market-catalog.ts";
import type { SyncObservation } from "../_shared/observation.ts";
import { store, type Db, type Outcome } from "../_shared/sync-store.ts";
import { FUND_MODULES, parseFund } from "../_shared/world-fund.ts";
import { fetchQuoteSummary } from "../_shared/yahoo.ts";
import { chunks } from "../_shared/yahoo-batch.ts";

const TABLE = "world_instruments";
const FUNDS_AT_ONCE = 4;
const PAUSE_MS = 400;

export async function syncFunds(db: Db, observation: SyncObservation): Promise<Outcome> {
  const funds = INSTRUMENTS.filter(isFund);
  // A fund's row can carry other reports, so its figures are laid over what is there.
  const { data, error } = await db.from(TABLE).select("symbol,extra").in("symbol", funds.map((f) => f.item.symbol));
  if (error) throw new Error(error.message);
  const held = new Map(((data ?? []) as { symbol: string; extra: object | null }[]).map((r) => [r.symbol, r.extra]));
  const stamp = new Date().toISOString();
  const rows: object[] = [];
  const failed: string[] = [];
  for (const group of chunks(funds, FUNDS_AT_ONCE)) {
    const answers = await Promise.all(group.map(({ item }) => fetchQuoteSummary(item.symbol, FUND_MODULES).catch(() => null)));
    group.forEach(({ item, market, slug }, i) => {
      const fund = parseFund(answers[i]);
      if (fund) rows.push({ symbol: item.symbol, market: market.slug, slug, name: item.name, extra: { ...held.get(item.symbol), fund }, extra_at: stamp });
      else failed.push(item.symbol);
    });
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  }
  if (rows.length === 0) return { written: 0, failed: ["Yahoo answered for no fund"], blocked: true };
  const errors = await store(db, TABLE, rows, "symbol", observation);
  return { written: errors.length > 0 ? 0 : rows.length, failed: [...errors, ...failed], blocked: errors.length > 0 };
}
