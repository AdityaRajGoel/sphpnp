// The REIT and InvIT feed: today's prices from NSE's daily file, and each trust's payouts from its corporate actions.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { ddmmyyyy, parseNseBhavdataFull, weekdaysBack, type EodRow } from "../_shared/market-files.ts";
import { parseTrustActions, parseTrustHistory, rowsOfDay, TRUST_SERIES, trustKind, trustPrice, type TrustPrice } from "../_shared/nse-trusts.ts";

type Tools = {
  fetchText: (url: string) => Promise<string>;
  fetchJson: (url: string) => Promise<unknown>;
  upsert: (sb: SupabaseClient, table: string, rows: Record<string, unknown>[], onConflict: string) => Promise<number>;
  isMissing: (e: unknown) => boolean;
};
const ARCHIVE = "https://nsearchives.nseindia.com";
const API = "https://www.nseindia.in/api";
const PAUSE_MS = 400;
const LOOK_BACK_DAYS = 7;
const FILES_PER_RUN = 3;
/** NSE answers at most seventy trading days at once. */
const WINDOW_DAYS = 90;
const DAY_MS = 86_400_000;
const pause = () => new Promise((r) => setTimeout(r, PAUSE_MS));
const dashed = (iso: string) => iso.split("-").reverse().join("-");
const plusDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** The newest daily files there are, newest first: today's is out in the evening, holidays have none of their own, and a day missed is picked up by the next run. */
async function latestDays(today: string, t: Tools): Promise<EodRow[]> {
  const files: EodRow[][] = [];
  for (const date of weekdaysBack(today, LOOK_BACK_DAYS)) {
    if (files.length === FILES_PER_RUN) break;
    try {
      const rows = rowsOfDay(parseNseBhavdataFull(await t.fetchText(`${ARCHIVE}/products/content/sec_bhavdata_full_${ddmmyyyy(date)}.csv`), TRUST_SERIES), date);
      if (rows.length > 0) files.push(rows);
    } catch (e) {
      if (!t.isMissing(e)) throw e;
    }
  }
  return files.flat();
}

/** `from` asks for ninety days of older prices instead of the day's: run once a window to fill the charts. */
export async function syncTrusts(sb: SupabaseClient, today: string, from: string | null, t: Tools) {
  if (from) return await fillPrices(sb, from, t);
  const day = await latestDays(today, t);
  if (day.length === 0) return { rows: 0, note: "no REIT or InvIT in the daily price files - kept what was there" };
  const { data: known, error } = await sb.from("nse_trusts").select("symbol,kind");
  if (error) throw new Error(`nse_trusts: ${error.message}`);
  const kinds = new Map<string, string>([...(known ?? []).map((k) => [k.symbol as string, k.kind as string] as const), ...day.map((r) => [r.symbol, trustKind(r.series)] as const)]);

  const updated_at = new Date().toISOString();
  const failed: string[] = [];
  let payouts = 0;
  for (const [symbol, kind] of kinds) {
    try {
      const found = parseTrustActions(await t.fetchJson(`${API}/corporates-corporateActions?index=equities&symbol=${encodeURIComponent(symbol)}`));
      // A trust that has not paid out yet has no actions, so its name is its symbol until it does.
      const profile = found.profile ?? { symbol, kind, name: symbol, isin: null, face_value: null };
      if (found.profile || !(known ?? []).some((k) => k.symbol === symbol)) await t.upsert(sb, "nse_trusts", [{ ...profile, updated_at }], "symbol");
      if (found.payouts.length > 0) payouts += await t.upsert(sb, "nse_trust_payouts", found.payouts, "symbol,ex_date,subject");
    } catch (e) {
      failed.push(`${symbol}: ${(e as Error).message}`);
    }
    await pause();
  }
  if (failed.length === kinds.size) throw new Error(`every trust failed, first ${failed[0]}`);
  const rows = await t.upsert(sb, "nse_trust_prices", day.map(trustPrice).filter((r) => r.close), "symbol,trade_date");
  return { rows, day: day[0].trade_date, trusts: kinds.size, payouts, ...(failed.length ? { failed } : {}) };
}

async function fillPrices(sb: SupabaseClient, from: string, t: Tools) {
  const { data, error } = await sb.from("nse_trusts").select("symbol,kind").order("symbol");
  if (error) throw new Error(`nse_trusts: ${error.message}`);
  const range = `from=${dashed(from)}&to=${dashed(plusDays(from, WINDOW_DAYS))}`;
  const failed: string[] = [];
  let rows = 0;
  for (const { symbol, kind } of data ?? []) {
    try {
      const prices: TrustPrice[] = parseTrustHistory(await t.fetchJson(`${API}/historicalOR/generateSecurityWiseHistoricalData?${range}&symbol=${encodeURIComponent(symbol)}&type=priceVolumeDeliverable&series=${kind === "reit" ? "RR" : "IV"}`));
      if (prices.length > 0) rows += await t.upsert(sb, "nse_trust_prices", prices, "symbol,trade_date");
    } catch (e) {
      failed.push(`${symbol}: ${(e as Error).message}`);
    }
    await pause();
  }
  return { rows, from, ...(failed.length ? { failed } : {}) };
}
