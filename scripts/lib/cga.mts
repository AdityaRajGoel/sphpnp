// The Union government's monthly accounts from the Controller General of Accounts (cga.nic.in), for
// /economy/government. Three pages a month in a folder named by month and year. Closed years do not
// change after the next year's pages restate them, so they are read once and then kept from our own report.
// Parsing and checks: supabase/functions/_shared/government-accounts.ts.

import { accountsMonths, accountsReport, mergeMonths, taxMonths, type AccountsMonth, type AccountsReport, type TaxMonth } from "../../supabase/functions/_shared/government-accounts.ts";

const SITE = "https://cga.nic.in/writereaddata/MonthAccount";
/** The first year whose pages are laid out as today; they also hold 2016-17. */
const FIRST_YEAR = 2017;
const MONTHS_BACK = 5;
const TIMEOUT_MS = 30_000;
const PAUSE_MS = 400;
type Month = { year: number; month: number };
type Page = "DATA" | "DTL1" | "DTL3";

/** The financial year a month belongs to, by the year it began in. */
const financialYear = ({ year, month }: Month) => (month < 4 ? year - 1 : year);
const twoDigits = (year: number) => String(year % 100).padStart(2, "0");

/** One page, or null when the month is not published. */
async function read(page: Page, at: Month): Promise<string | null> {
  const began = financialYear(at);
  const url = `${SITE}/${at.month}${at.year}/${page}${twoDigits(began)}${twoDigits(began + 1)}.${page === "DATA" ? "htm" : "HTM"}`;
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (sphpnp macro collector)" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  await new Promise((r) => setTimeout(r, PAUSE_MS));
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return new TextDecoder("windows-1252").decode(await res.arrayBuffer());
}
async function must(page: Page, at: Month): Promise<string> {
  const markup = await read(page, at);
  if (markup === null) throw new Error(`accounts: no ${page} page for ${at.month}/${at.year}`);
  return markup;
}

/** The report we already hold, so that closed years need no second reading. */
async function stored(): Promise<AccountsReport | null> {
  const key = process.env.SUPABASE_ANON_KEY;
  if (!key) return null;
  const origin = new URL(process.env.SYNC_URL ?? "https://api.sphpnp.com").origin;
  const res = await fetch(`${origin}/rest/v1/market_reports?key=eq.india-accounts&select=data`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for our own stored accounts`);
  return ((await res.json()) as { data: AccountsReport }[])[0]?.data ?? null;
}

async function newest(): Promise<{ at: Month; glance: string }> {
  const now = new Date();
  for (let by = 1; by <= MONTHS_BACK; by++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - by, 1));
    const at = { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
    const glance = await read("DATA", at);
    if (glance) return { at, glance };
  }
  throw new Error(`accounts: nothing published in ${MONTHS_BACK} months`);
}

export async function accounts(): Promise<AccountsReport> {
  const { at, glance } = await newest();
  const year = financialYear(at);
  const [months, taxes]: [AccountsMonth[][], TaxMonth[][]] = [[], []];
  const held = await stored();
  // The newest pages hold this year and last; anything older comes from the store, or is read year by year.
  const whole = held?.months[0]?.period === `${FIRST_YEAR - 1}-04-01` && held.months[held.months.length - 1].period >= `${year}-03-01`;
  if (held && whole) { months.push(held.months); taxes.push(held.taxes); }
  for (let closed = FIRST_YEAR; !whole && closed < year; closed++) {
    const march = { year: closed + 1, month: 3 };
    months.push(accountsMonths(await must("DTL1", march), closed));
    taxes.push(taxMonths(await must("DTL3", march), closed));
  }
  months.push(accountsMonths(await must("DTL1", at), year));
  taxes.push(taxMonths(await must("DTL3", at), year));
  return accountsReport(glance, mergeMonths(...months), mergeMonths(...taxes));
}
