/**
 * Notable price-move days for one stock, and the dated public events that fall
 * in the same window. Events are matched by date only: nothing here says an
 * event caused a move.
 */

export type Bar = { date: string; close: number; volume: number | null };
export type MoveDay = {
  date: string;
  close: number;
  changePct: number;
  /** Volume divided by the mean of the previous 20 sessions; null when unknown. */
  volumeRatio: number | null;
  /** True when the move cleared the threshold; the latest session is always listed. */
  unusual: boolean;
};
export type EventKind = "filing" | "deal" | "insider" | "calendar" | "news";
export type MoveEvent = {
  id: string;
  kind: EventKind;
  /** ISO timestamp, or a plain YYYY-MM-DD when the source has no time of day. */
  at: string;
  title: string;
  href?: string;
};

export const SESSIONS_WINDOW = 30;
export const MIN_MOVE_PCT = 3;
export const MOVE_MULTIPLE = 2;
const BASELINE_SESSIONS = 60;
const VOLUME_SESSIONS = 20;
/** NSE closes at 15:30 IST; later filings are read the next session. */
const CLOSE_MINUTES = 15 * 60 + 30;
const IST_OFFSET_MS = 330 * 60_000;

const median = (xs: number[]): number => {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** One bar per date, oldest first; rows without a usable close are dropped. */
export function cleanBars(bars: readonly (Bar | { date: string; close: number | null; volume: number | null })[]): Bar[] {
  const byDate = new Map<string, Bar>();
  for (const b of bars) {
    if (b.close === null || !Number.isFinite(b.close) || b.close <= 0) continue;
    byDate.set(b.date, { date: b.date, close: b.close, volume: b.volume });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Move days among the last `SESSIONS_WINDOW` sessions, newest first, plus the latest session. */
export function findMoves(bars: readonly Bar[]): MoveDay[] {
  if (bars.length < 2) return [];
  const changes = bars.slice(1).map((b, i) => ((b.close - bars[i].close) / bars[i].close) * 100);
  const typical = median(changes.slice(-BASELINE_SESSIONS).map(Math.abs));
  const threshold = Math.max(MIN_MOVE_PCT, MOVE_MULTIPLE * typical);
  const firstIdx = Math.max(1, bars.length - SESSIONS_WINDOW);
  const out: MoveDay[] = [];
  for (let i = bars.length - 1; i >= firstIdx; i--) {
    const changePct = changes[i - 1];
    const unusual = Math.abs(changePct) >= threshold;
    if (!unusual && i !== bars.length - 1) continue;
    const prior = bars.slice(Math.max(0, i - VOLUME_SESSIONS), i).map((b) => b.volume).filter((v): v is number => v !== null && v > 0);
    const avg = prior.length >= 5 ? prior.reduce((a, b) => a + b, 0) / prior.length : null;
    const v = bars[i].volume;
    out.push({ date: bars[i].date, close: bars[i].close, changePct, volumeRatio: avg && v !== null ? v / avg : null, unusual });
  }
  return out;
}

/** The IST calendar date and minute of day for an ISO timestamp; null minute for a plain date. */
function istParts(at: string): { date: string; minutes: number | null } {
  if (at.length <= 10) return { date: at, minutes: null };
  const t = Date.parse(at);
  if (Number.isNaN(t)) return { date: at.slice(0, 10), minutes: null };
  const d = new Date(t + IST_OFFSET_MS);
  return { date: d.toISOString().slice(0, 10), minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
}

/** The session an event is read against: its own day before the close, otherwise the next session. */
export function sessionFor(at: string, sessions: readonly string[]): string | null {
  const { date, minutes } = istParts(at);
  const afterClose = minutes !== null && minutes >= CLOSE_MINUTES;
  return sessions.find((s) => (afterClose ? s > date : s >= date)) ?? null;
}

/** Groups events under the move day they fall on; unmatched events are dropped. Newest first within a day. */
export function eventsByMove(moves: readonly MoveDay[], events: readonly MoveEvent[], sessions: readonly string[]): Map<string, MoveEvent[]> {
  const wanted = new Set(moves.map((m) => m.date));
  const out = new Map<string, MoveEvent[]>(moves.map((m) => [m.date, []]));
  const seen = new Set<string>();
  for (const e of events) {
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    const s = sessionFor(e.at, sessions);
    if (s && wanted.has(s)) out.get(s)!.push(e);
  }
  for (const list of out.values()) list.sort((a, b) => b.at.localeCompare(a.at));
  return out;
}

/** Clock time in IST for an event that has one, else null. */
export function eventTime(at: string): string | null {
  const { minutes } = istParts(at);
  if (minutes === null) return null;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
