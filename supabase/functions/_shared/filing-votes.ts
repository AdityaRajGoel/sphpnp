/** How shareholders voted: NSE's voting results, one entry per meeting. Pure: no I/O. */
import { nseDate, nseTimestamp } from "./nse-disclosures.ts";
import { clip, decodeFact, toNumber } from "./xbrl-facts.ts";

export type Resolution = { text: string; kind: string | null; for_pct: number; against_pct: number };
export type ShareholderVote = { date: string; meeting: string; url: string | null; resolutions: Resolution[] };
export type CompanyVote = ShareholderVote & { symbol: string };

const TEXT_MAX = 260;
/** NSE stores curly quotes and dashes as runs of U+FFFD: nothing is left to recover, so they go. */
const text = (value: unknown): string => (typeof value === "string" ? decodeFact(value).replace(/\uFFFD+/g, " ").replace(/\s+/g, " ").trim() : "");
/** Director numbers add nothing to a resolution's text. */
const withoutDin = (value: string) => value.replace(/\s*[([]?\s*DIN\s*[:.-]*\s*\d{7,8}\s*[)\]]?/gi, "");

function resolution(raw: unknown): Resolution[] {
  const a = (raw ?? {}) as Record<string, unknown>;
  const [forPct, againstPct] = [toNumber(text(a.vrTotPercFor)), toNumber(text(a.vrTotPercAgainst))];
  const label = clip(withoutDin(text(a.vrResolution)), TEXT_MAX);
  // 0 for and 0 against is a withdrawn or unfilled item, not a result.
  if (!label || forPct === null || againstPct === null || forPct + againstPct === 0) return [];
  return [{ text: label, kind: text(a.vrResReq) || null, for_pct: forPct, against_pct: againstPct }];
}

/**
 * Every company's meetings in a voting-results list, newest first. A company often files one
 * meeting in parts, or again with a correction, so a day's filings are joined and the later
 * one wins for a resolution in both. Meetings dated after `today` are typing errors.
 */
export function parseVotes(payload: unknown, today: string): CompanyVote[] {
  if (!Array.isArray(payload)) return [];
  const filed = payload.map((item) => ((item as { metadata?: unknown } | null)?.metadata ?? {}) as Record<string, unknown>)
    .sort((a, b) => (nseTimestamp(a.vrbroadcastDt) ?? "").localeCompare(nseTimestamp(b.vrbroadcastDt) ?? ""));
  const meetings = new Map<string, CompanyVote>();
  for (const m of filed) {
    const symbol = text(m.vrSymbol).toUpperCase();
    const date = nseDate(text(m.vrTimestamp));
    const resolutions = (Array.isArray(m.agendas) ? m.agendas : []).flatMap(resolution);
    if (!symbol || !date || date > today || resolutions.length === 0) continue;
    const key = `${symbol}|${date}`;
    const known = meetings.get(key);
    const url = text(m.vrAttachment);
    meetings.set(key, {
      symbol, date,
      meeting: text(m.vrMeetingType) || known?.meeting || "Meeting",
      url: /^https:\/\/nsearchives\.nseindia\.(in|com)\/.+\.\w{3,4}$/.test(url) ? url : known?.url ?? null,
      resolutions: [...new Map([...(known?.resolutions ?? []), ...resolutions].map((r) => [r.text, r])).values()],
    });
  }
  return [...meetings.values()].sort((a, b) => b.date.localeCompare(a.date) || a.symbol.localeCompare(b.symbol));
}
