import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * PostgREST answers at most 1,000 rows and says nothing about the rest, so a table past that size
 * must be read in pages or for named rows. On 28 Dec 2026 four jobs were found working on 1,000 of
 * 3,275 companies, and /economy had lost India's inflation to foreign rates in the same table.
 */
const LARGE = [
  "bse_announcements", "company_directors", "company_profiles", "corporate_calendar", "deal_history", "deals_once", "eq_eod", "fundamentals_balance", "fundamentals_cashflow",
  "fundamentals_corporate_actions", "fundamentals_filings", "fundamentals_income", "index_month_closes", "index_months", "macro_monthly", "mcx_futures_daily", "mf_schemes", "nps_navs", "nse_52wk",
  "nse_announcements", "nse_insider_trades", "nse_securities", "nse_shareholding_filings", "option_chain_eod", "related_party_links", "stock_filing_facts",
  "stock_filings", "stock_fundamental_scores", "stock_fundamentals_summary", "stock_period_returns", "stock_price_analytics", "stock_profiles", "stock_statements", "week52_levels", "world_instruments", "world_stocks",
];
/** What makes a read bounded: named rows, a page, a small limit (a parameter named limit counts), or a count without rows. A `.not(…)` or a date does not. */
const BOUNDED = /\.(eq|in|match|range|maybeSingle|single)\(|\.limit\(\s*(\d{1,3}|1000|1_000|limit|[A-Z][A-Z_0-9]*)\s*\)|head:\s*true/;

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const path = join(dir, e.name);
  if (e.isDirectory()) return e.name === "test" || e.name === "node_modules" ? [] : files(path);
  return /\.(ts|tsx|mts)$/.test(e.name) ? [path] : [];
});

/** Each `.from("table")…` chain up to the end of its statement, if it reads rows. */
function reads(source: string): { table: string; chain: string; line: number }[] {
  return [...source.matchAll(/(?:from|table)\(\s*"([a-z0-9_]+)"(?:\s+as never)?\s*\)/g)].flatMap((m) => {
    const rest = source.slice(m.index);
    const end = rest.search(/;|,\n\s*(?:supabase|sb|db|table)\b|\n\s*\]\)/);
    const chain = rest.slice(0, end === -1 ? 600 : end);
    return /\.select\(/.test(chain) && !/\.(upsert|insert|update|delete)\(/.test(chain) ? [{ table: m[1], chain, line: source.slice(0, m.index).split("\n").length }] : [];
  });
}

describe("reads of large tables", () => {
  it("are paged or ask for named rows", () => {
    const whole = ["src", "supabase/functions", "scripts"].flatMap(files).flatMap((path) =>
      reads(readFileSync(path, "utf8")).filter((r) => LARGE.includes(r.table) && !BOUNDED.test(r.chain)).map((r) => `${path}:${r.line} ${r.table}`));
    expect(whole).toEqual([]);
  });

  it("never name a limit above the 1,000 rows the server gives", () => {
    const over = ["src", "supabase/functions"].flatMap(files).flatMap((path) =>
      [...readFileSync(path, "utf8").replace(/^\s*(\/\/|\*).*$/gm, "").matchAll(/\.limit\((\d[\d_]*)\)/g)].filter((m) => Number(m[1].replaceAll("_", "")) > 1000).map((m) => `${path} ${m[0]}`));
    expect(over).toEqual([]);
  });
});
