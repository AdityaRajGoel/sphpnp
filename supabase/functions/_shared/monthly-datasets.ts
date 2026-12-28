// Parsers for four official monthly datasets. The host script (scripts/host-monthly-data.mts)
// only fetches and decodes; everything below turns untrusted text into rows, so the edge
// function (sync-monthly-data) and the tests share one set of rules.
//
//   AMFI monthly report (xls, decoded to a grid by the host)   -> amfi_mf_monthly
//   AMFI mutual-fund page (SIP contribution, accounts, AUM)    -> amfi_sip_monthly
//   NSDL FPI Yearwise page (monthly net investment by class)   -> fpi_monthly
//   CDSL "Our Business" page (investor accounts)               -> depository_accounts
//
// AMFI's workbook layout shifts month to month (sheet names, column counts, the October
// 2025 recategorisation), so the report is read by header text and row labels, never cells.

export type Grid = unknown[][];

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
export const monthIndex = (name: string): number => MONTHS.indexOf(name.trim().slice(0, 3).toLowerCase());
export const firstOfMonth = (year: number, month0: number) => `${year}-${String(month0 + 1).padStart(2, "0")}-01`;

const clean = (v: unknown): string => String(v ?? "").replace(/\s+/g, " ").trim();

/** "1,07,946", "(1,234.5)", "-35962" -> number; anything else -> null. */
export function num(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = clean(v).replace(/,/g, "");
  if (!/^\(?-?\d+(\.\d+)?\)?$/.test(s)) return null;
  const n = Number(s.replace(/[()]/g, ""));
  return s.startsWith("(") ? -n : n;
}

// ---------------------------------------------------------------------------
// AMFI monthly report
// ---------------------------------------------------------------------------

export type AmfiGroup = "Equity" | "Debt" | "Hybrid" | "Solution" | "Passive" | "Other";
export type AmfiMfRow = {
  month: string; part: string; section: string; category: string; kind: "category" | "subtotal" | "total";
  grp: AmfiGroup | null;
  schemes: number | null; folios: number | null; mobilised_cr: number | null; redeemed_cr: number | null;
  net_cr: number | null; aum_cr: number | null; avg_aum_cr: number | null;
};

/** The workbook for a month: https://portal.amfiindia.com/spages/am<mon><year>repo.xls */
export function amfiReportUrl(year: number, month0: number): string {
  return `https://portal.amfiindia.com/spages/am${MONTHS[month0]}${year}repo.xls`;
}

/** Index/ETF funds are one "Passive" bar whichever way AMFI files them (own sections since Oct 2025, "Other Schemes" before). */
export function amfiGroup(section: string, category: string): AmfiGroup {
  if (/index|etf|exchange traded/i.test(section)) return "Passive";
  if (/debt|income/i.test(section)) return "Debt";
  if (/equity|growth/i.test(section)) return "Equity";
  if (/hybrid/i.test(section)) return "Hybrid";
  if (/solution|life cycle/i.test(section)) return "Solution";
  return /index|etf/i.test(category) ? "Passive" : "Other";
}

const ROMAN = /^[IVX]+$/;

/** Reads the first sheet of one month's workbook (as rows of cells). Returns [] when it is not that report. */
export function parseAmfiMonthlyGrid(grid: Grid): AmfiMfRow[] {
  const headerAt = grid.findIndex((r) => /scheme name/i.test(clean(r?.[1])));
  if (headerAt < 0) return [];
  const header = (grid[headerAt] ?? []).map(clean);
  const col = (re: RegExp) => header.findIndex((h, i) => i >= 2 && re.test(h));
  const c = {
    schemes: col(/no\. of schemes/i), folios: col(/no\. of folios/i), mobilised: col(/funds mobili[sz]ed/i),
    redeemed: col(/repurchase|redemption/i), net: col(/net inflow/i), aum: col(/^net assets under management/i), avg: col(/^average net assets/i),
  };
  if (Object.values(c).some((i) => i < 0)) return [];
  const named = header.map((h) => /for the month of\s+([A-Za-z]+)\s*,?\s*(\d{4})/i.exec(h)).find(Boolean)
    ?? clean(grid[headerAt - 1]?.[0]).match(/month of\s+([A-Za-z]+)\s*-?\s*(\d{4})/i);
  const m0 = named ? monthIndex(named[1]) : -1;
  if (!named || m0 < 0) return [];
  const month = firstOfMonth(Number(named[2]), m0);

  const out = new Map<string, AmfiMfRow>();
  let part = "";
  let section = "";
  for (const raw of grid.slice(headerAt + 1)) {
    const sr = clean(raw?.[0]);
    const name = clean(raw?.[1]).replace(/\s*\*+$/, "");
    if (name.startsWith("**") || name.startsWith("##")) break; // footnotes after the Grand Total
    const values = {
      schemes: num(raw[c.schemes]), folios: num(raw[c.folios]), mobilised_cr: num(raw[c.mobilised]), redeemed_cr: num(raw[c.redeemed]),
      net_cr: num(raw[c.net]), aum_cr: num(raw[c.aum]), avg_aum_cr: num(raw[c.avg]),
    };
    const hasData = values.aum_cr !== null || values.net_cr !== null;
    const push = (r: Omit<AmfiMfRow, "month" | keyof typeof values>) => {
      out.set(`${r.part}|${r.section}|${r.category}`, { month, ...r, ...values });
    };

    if (/^(sub[\s-]*total)/i.test(name)) {
      if (hasData) push({ part, section, category: "Sub total", kind: "subtotal", grp: null });
    } else if (/^(grand )?total/i.test(name)) {
      if (hasData) push({ part: /^grand/i.test(name) ? "" : part, section: "", category: name.replace(/\s*\(.*\)$/, ""), kind: "total", grp: null });
    } else if (/^[ABC]$/.test(sr)) {
      part = /open/i.test(name) ? "open" : /close/i.test(name) ? "close" : /interval/i.test(name) ? "interval" : name.toLowerCase();
      section = "";
    } else if (ROMAN.test(sr)) {
      section = name;
      // Close-ended and interval schemes put their numbers on the heading row itself.
      if (hasData) push({ part, section, category: name, kind: "category", grp: null });
    } else if (sr && name && hasData) {
      // Any other serial is a category; AMFI's August 2025 file has a scheme name typed in place of "xii".
      push({ part, section, category: name, kind: "category", grp: part === "open" ? amfiGroup(section, name) : null });
    }
  }
  return [...out.values()];
}

// ---------------------------------------------------------------------------
// HTML helpers (tables with unclosed rows, as NSDL serves them)
// ---------------------------------------------------------------------------

const decode = (s: string) =>
  s.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'").replace(/&#x20B9;|&#8377;/g, "₹").replace(/&amp;/g, "&");
const cellText = (html: string) => clean(decode(html.replace(/<[^>]+>/g, " ")));
const textOf = (html: string) =>
  clean(decode(html.replace(/<script[\s\S]*?<\/script[^>]*>|<style[\s\S]*?<\/style[^>]*>/gi, " ").replace(/<[^>]+>/g, " ")));

export function tableRows(tableHtml: string): string[][] {
  return (tableHtml.match(/<tr[\s\S]*?(?=<tr|<\/table)/gi) ?? [])
    .map((tr) => (tr.match(/<t[hd][\s\S]*?<\/t[hd]>/gi) ?? []).map(cellText))
    .filter((r) => r.length > 0);
}

// ---------------------------------------------------------------------------
// AMFI SIP page
// ---------------------------------------------------------------------------

export type AmfiSipRow = {
  month: string; contribution_cr: number | null; outstanding_accounts_lakh: number | null; new_sips_lakh: number | null;
  discontinued_lakh: number | null; contributing_accounts_lakh: number | null; sip_aum_cr: number | null;
};

/** https://www.amfiindia.com/mutual-fund: a month x financial-year grid of contributions, and the current year's account counts. */
export function parseAmfiSip(html: string): AmfiSipRow[] {
  const byMonth = new Map<string, AmfiSipRow>();
  const row = (month: string) => {
    const existing = byMonth.get(month);
    if (existing) return existing;
    const fresh: AmfiSipRow = { month, contribution_cr: null, outstanding_accounts_lakh: null, new_sips_lakh: null, discontinued_lakh: null, contributing_accounts_lakh: null, sip_aum_cr: null };
    byMonth.set(month, fresh);
    return fresh;
  };
  for (const table of html.match(/<table[\s\S]*?<\/table>/gi) ?? []) {
    const rows = tableRows(table);
    const fyHeader = rows.find((r) => r.filter((c) => /^FY \d{4}-\d{2}$/.test(c)).length >= 2);
    if (fyHeader) {
      for (const r of rows) {
        const m0 = monthIndex(r[0] ?? "");
        if (m0 < 0 || !/^[A-Za-z]+$/.test(r[0])) continue;
        fyHeader.forEach((fy, i) => {
          const start = Number(/^FY (\d{4})/.exec(fy)?.[1]);
          const value = num(r[i + 1]);
          if (!start || value === null) return;
          row(firstOfMonth(m0 >= 3 ? start : start + 1, m0)).contribution_cr = value;
        });
      }
      continue;
    }
    const head = rows.find((r) => /outstanding SIP accounts/i.test(r.join(" ")));
    if (!head) continue;
    const idx = (re: RegExp) => head.findIndex((h) => re.test(h));
    const c = { out: idx(/outstanding/i), added: idx(/new SIPs/i), gone: idx(/discontinued/i), live: idx(/contributing SIP/i), amt: idx(/SIP contribution/i), aum: idx(/SIP AUM/i) };
    for (const r of rows) {
      const m = /^([A-Za-z]+)\s*-\s*(\d{2})$/.exec(r[0] ?? "");
      const m0 = m ? monthIndex(m[1]) : -1;
      if (!m || m0 < 0) continue; // "Apr 26- Nov 26" and "Apr 25 – Mar 26" are year totals
      const out = row(firstOfMonth(2000 + Number(m[2]), m0));
      out.outstanding_accounts_lakh = num(r[c.out]); out.new_sips_lakh = num(r[c.added]); out.discontinued_lakh = num(r[c.gone]);
      out.contributing_accounts_lakh = num(r[c.live]); out.sip_aum_cr = num(r[c.aum]);
      out.contribution_cr = num(r[c.amt]) ?? out.contribution_cr;
    }
  }
  return [...byMonth.values()].filter((r) => r.contribution_cr !== null || r.outstanding_accounts_lakh !== null).sort((a, b) => a.month.localeCompare(b.month));
}

// ---------------------------------------------------------------------------
// NSDL FPI monthly net investment (Yearwise.aspx?RptType=6, one calendar year)
// ---------------------------------------------------------------------------

export type FpiMonthlyRow = {
  month: string; partial: boolean;
  equity_cr: number | null; debt_general_cr: number | null; debt_vrr_cr: number | null; debt_far_cr: number | null; hybrid_cr: number | null;
  mf_equity_cr: number | null; mf_debt_cr: number | null; mf_hybrid_cr: number | null; mf_solution_cr: number | null; mf_other_cr: number | null;
  aif_cr: number | null; total_cr: number | null;
};

const FPI_FIELDS = ["equity_cr", "debt_general_cr", "debt_vrr_cr", "debt_far_cr", "hybrid_cr", "mf_equity_cr", "mf_debt_cr", "mf_hybrid_cr", "mf_solution_cr", "mf_other_cr", "aif_cr", "total_cr"] as const;

/** Each month is a row of 12 INR-crore figures; NSDL leaves the <tr> unclosed, so rows are found by their month label. */
export function parseFpiMonthly(html: string): FpiMonthlyRow[] {
  // A re-labelled column would silently shift every figure, so the header order is checked first.
  const header = textOf(html.slice(0, html.search(/<td>January<\/td>/i) + 1 || undefined));
  const order = ["Equity", "Debt-General Limit", "Debt-VRR", "Debt-FAR", "Hybrid", "Solution Oriented", "AIF"];
  let at = header.indexOf("Debt-General Limit");
  if (at < 0) return [];
  for (const label of order.slice(1)) {
    const next = header.indexOf(label, at);
    if (next < 0) return [];
    at = next;
  }
  const year = Number(/Calendar Year\s*-\s*(\d{4})/i.exec(html)?.[1]);
  if (!year) return [];
  const out: FpiMonthlyRow[] = [];
  const rowRe = /<td>\s*([A-Za-z]+)\s*(\*+)?\s*<\/td>((?:\s*<td[^>]*>[^<]*<\/td>){12})/gi;
  for (const m of html.matchAll(rowRe)) {
    const m0 = monthIndex(m[1]);
    if (m0 < 0 || MONTHS[m0] !== m[1].slice(0, 3).toLowerCase()) continue;
    const cells = (m[3].match(/<td[^>]*>([^<]*)<\/td>/gi) ?? []).map(cellText).map(num);
    if (cells.length !== 12) continue;
    out.push({ month: firstOfMonth(year, m0), partial: !!m[2], ...(Object.fromEntries(FPI_FIELDS.map((f, i) => [f, cells[i]])) as Record<(typeof FPI_FIELDS)[number], number | null>) });
  }
  return out;
}

// ---------------------------------------------------------------------------
// CDSL investor accounts
// ---------------------------------------------------------------------------

export type DepositoryAccountsRow = { depository: "CDSL"; as_of: string; accounts: number };

/** https://www.cdslindia.com/About/OurBusiness.aspx: "CDSL Update Date : 30-Nov-2026 ... Investor accounts (Excluding closed accounts) 19,84,25,004". */
export function parseCdslAccounts(html: string): DepositoryAccountsRow | null {
  const text = textOf(html);
  const m = /CDSL Update Date\s*:\s*(\d{1,2})-([A-Za-z]{3})-(\d{4}).*?Investor accounts\s*\([^)]*\)\s*([\d,]{6,})/i.exec(text);
  if (!m) return null;
  const m0 = monthIndex(m[2]);
  const accounts = num(m[4]);
  if (m0 < 0 || accounts === null || accounts < 1_000_000) return null;
  return { depository: "CDSL", as_of: `${m[3]}-${String(m0 + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`, accounts };
}
