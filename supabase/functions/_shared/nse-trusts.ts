/**
 * REITs and InvITs on NSE: trusts that own offices, malls, roads or power lines and pay out most
 * of what they collect. Their units trade in series of their own (RR and IV), which the equity
 * price table leaves out. Prices come from NSE's daily file, payouts from its corporate actions.
 * Pure: no I/O. sync-market-data does the fetching and writing.
 */
import { isoDate, num, type EodRow } from "./market-files.ts";

export type TrustKind = "reit" | "invit";
export const TRUST_SERIES = new Set(["RR", "IV"]);
const str = (v: unknown): string | null => { const t = typeof v === "string" ? v.replace(/\s+/g, " ").trim() : ""; return t && t !== "-" ? t : null; };
/** For a holiday NSE answers with the file of the trading day before, so only rows dated the day asked for count. */
export const rowsOfDay = <T extends { trade_date: string }>(rows: readonly T[], day: string): T[] => rows.filter((r) => r.trade_date === day);
export const trustKind = (series: string): TrustKind => (series === "RR" ? "reit" : "invit");

/** What one unit was paid, in rupees, and what it was made of. The parts are null when the filing does not say or they do not add up. */
export type Payout = { amount: number; interest: number | null; dividend: number | null; capital: number | null; other: number | null };
export type PayoutRow = Payout & { symbol: string; ex_date: string; record_date: string | null; subject: string };
export type TrustProfile = { symbol: string; kind: TrustKind; name: string; isin: string | null; face_value: number | null };
export type TrustPrice = Pick<EodRow, "symbol" | "trade_date" | "prev_close" | "high" | "low" | "close" | "volume" | "turnover_lacs" | "trades" | "deliv_pct">;

const AMOUNT = /(?:R[es]\.?\s*)?(\d+(?:\.\d+)?)/i;
const MONEY = /R[es]\.?\s*\d+(?:\.\d+)?/gi;
/** Rounding in the filings: "Rs 2.45" beside parts of 2.41 and 0.0358. */
const TOLERANCE = 0.03;
const round4 = (v: number): number => Math.round(v * 1e4) / 1e4;

/** Interest a trust earned on its own deposits is other income, not the interest its projects paid. */
function partOf(words: string): "interest" | "dividend" | "capital" | "other" {
  if (/fixed deposit|\bfd\b|treasury|tresury|other income|surplus/i.test(words)) return "other";
  if (/dividend/i.test(words)) return "dividend";
  // "Return on capital" is a typing slip for "return of capital" in some filings and not in others, so it is not guessed at.
  if (/return on capit|return on captial/i.test(words)) return "other";
  if (/interest on capital/i.test(words)) return "interest";
  if (/capital|captial|repay|principal|debt|loan|amorti[sz]ation|\bncds?\b/i.test(words)) return "capital";
  if (/terest|interst/i.test(words)) return "interest";
  return "other";
}

/** "Distribution - Rs 2 Per Unit Consisting Of Interest Rs 1.70 Per Unit/ Exempt Dividend Re 0.30 Per Unit" as figures; null for anything that is not a payout. */
export function parsePayout(subject: string): Payout | null {
  const text = subject.replace(/\s+/g, " ").trim();
  if (!/distribution|interest|interst|dividend|return o[nf] cap/i.test(text) || /\brights?\b|\bbonus\b|\bsplit\b/i.test(text)) return null;
  const headed = /^distribution/i.test(text);
  const [head, ...rest] = headed ? text.split(/(?:consist(?:s|ing)?|compris(?:es|ing)?)(?: of)?|in the form of/i) : ["", text];
  const total = headed ? Number(AMOUNT.exec(head)?.[1] ?? NaN) : NaN;
  // "In the form of" also stands inside the parts, so whatever followed the head is put back together.
  const body = headed ? text.slice(head.length) : rest.join(" ");
  // A slash or an ampersand ends a part; "and" does so only where each side has an amount of its own.
  const amounts = (p: string) => p.match(MONEY) ?? p.match(/\d+\.\d+/g) ?? [];
  const pieces = body.split(/[/&]/)
    .flatMap((p) => (amounts(p).length > 1 ? p.split(/\band\b/i) : [p]))
    // "Interest - Rs 1.74 Per Unit Principal Payment - Re 0.67 Per Unit": the label comes first, so each "per unit" ends a part.
    .flatMap((p) => (amounts(p).length > 1 && /^[^\d]*[a-z]{4}[^\d]*R[es]/i.test(p.replace(/^.*\bof\b(?=.*-)/i, "")) ? p.split(/per unit/i) : [p]));
  const listed = pieces.flatMap((p) => { const m = amounts(p); return m.length === 1 ? [{ kind: partOf(p), amount: Number(AMOUNT.exec(m[0])![1]) }] : []; });
  // "Rs 1.99 Per Unit In The Form Of Interest": one part, and no second amount.
  const whole = listed.length === 0 && Number.isFinite(total) && /in the form of/i.test(body) ? [{ kind: partOf(body), amount: total }] : [];
  const parts = listed.length > 0 ? listed : whole;
  const sum = parts.reduce((s, p) => s + p.amount, 0);
  const amount = Number.isFinite(total) ? total : sum;
  if (!(amount > 0)) return null;
  const complete = parts.length > 0 && Math.abs(sum - amount) <= TOLERANCE;
  const of = (kind: string): number | null => (complete ? round4(parts.filter((p) => p.kind === kind).reduce((s, p) => s + p.amount, 0)) : null);
  return { amount: round4(amount), interest: of("interest"), dividend: of("dividend"), capital: of("capital"), other: of("other") };
}

type ActionRow = { symbol?: unknown; series?: unknown; comp?: unknown; isin?: unknown; faceVal?: unknown; exDate?: unknown; recDate?: unknown; subject?: unknown };

/** NSE's corporate actions for one trust: who it is, and every payout it lists (the last twenty actions). */
export function parseTrustActions(raw: unknown): { profile: TrustProfile | null; payouts: PayoutRow[] } {
  const rows = (Array.isArray(raw) ? raw : []) as ActionRow[];
  const own = rows.filter((r) => TRUST_SERIES.has(str(r.series) ?? "") && str(r.symbol));
  if (own.length === 0) return { profile: null, payouts: [] };
  const latest = own[0];
  const payouts = own.flatMap((r) => {
    const ex_date = isoDate(r.exDate);
    const subject = str(r.subject);
    const payout = subject ? parsePayout(subject) : null;
    return ex_date && subject && payout ? [{ symbol: str(r.symbol)!, ex_date, record_date: isoDate(r.recDate), subject, ...payout }] : [];
  });
  return {
    profile: { symbol: str(latest.symbol)!, kind: trustKind(str(latest.series)!), name: str(latest.comp) ?? str(latest.symbol)!, isin: str(latest.isin), face_value: num(latest.faceVal) },
    // One upsert may not name the same payout twice.
    payouts: [...new Map(payouts.map((p) => [`${p.ex_date}|${p.subject}`, p])).values()],
  };
}

/** The day's rows of NSE's price file, in the columns the trust table keeps. */
export const trustPrice = (r: EodRow): TrustPrice =>
  ({ symbol: r.symbol, trade_date: r.trade_date, prev_close: r.prev_close, high: r.high, low: r.low, close: r.close, volume: r.volume, turnover_lacs: r.turnover_lacs, trades: r.trades, deliv_pct: r.deliv_pct });

/** NSE's price history for one trust: at most seventy days an answer. */
export function parseTrustHistory(raw: unknown): TrustPrice[] {
  const rows = ((raw as { data?: unknown })?.data ?? []) as Record<string, unknown>[];
  return (Array.isArray(rows) ? rows : []).flatMap((r) => {
    const symbol = str(r.CH_SYMBOL), trade_date = isoDate(r.mTIMESTAMP), close = num(r.CH_CLOSING_PRICE), value = num(r.CH_TOT_TRADED_VAL);
    if (!symbol || !trade_date || !close || !TRUST_SERIES.has(str(r.CH_SERIES) ?? "")) return [];
    return [{ symbol, trade_date, prev_close: num(r.CH_PREVIOUS_CLS_PRICE), high: num(r.CH_TRADE_HIGH_PRICE), low: num(r.CH_TRADE_LOW_PRICE), close, volume: num(r.CH_TOT_TRADED_QTY),
      turnover_lacs: value === null ? null : round4(value / 1e5), trades: num(r.CH_TOTAL_TRADES), deliv_pct: num(r.COP_DELIV_PERC) }];
  });
}
