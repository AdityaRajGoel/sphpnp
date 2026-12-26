type EventLike = { symbol: string | null; company: string; event_date: string; purpose: string; detail?: string | null };

const lettersOnly = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
/** "Financial Results" and "Results" are the same filing from two sources. */
const purposeKey = (purpose: string) => lettersOnly(purpose.replace(/financial/gi, ""));
const companyKey = (company: string) => lettersOnly(company.replace(/\b(limited|ltd|and)\b|&/gi, " "));

/**
 * The same filing often arrives from both NSE (with a symbol) and BSE (a name only), or twice from one
 * feed. Keep one row per day, purpose and company, preferring the row that carries a symbol.
 */
export function dedupeCalendarEvents<T extends EventLike>(events: T[]): T[] {
  // The row that says most is kept: NSE often gives the agenda where BSE gives only the purpose.
  const ordered = [...events].sort((a, b) => Number(b.symbol !== null) - Number(a.symbol !== null) || Number(Boolean(b.detail)) - Number(Boolean(a.detail)));
  const seen = new Set<string>();
  const companiesByDayPurpose = new Map<string, string[]>();
  const kept = new Set<T>();
  for (const e of ordered) {
    const base = `${e.event_date}|${purposeKey(e.purpose)}`;
    const name = companyKey(e.company);
    const keys = [e.symbol ? `${base}|sym:${e.symbol}` : null, name ? `${base}|co:${name}` : null].filter((k): k is string => k !== null);
    const prefixMatch = name.length >= 8 && (companiesByDayPurpose.get(base) ?? []).some((c) => c.startsWith(name) || name.startsWith(c));
    if (prefixMatch || keys.some((k) => seen.has(k))) continue;
    keys.forEach((k) => seen.add(k));
    if (name.length >= 8) companiesByDayPurpose.set(base, [...(companiesByDayPurpose.get(base) ?? []), name]);
    kept.add(e);
  }
  return events.filter((e) => kept.has(e));
}
