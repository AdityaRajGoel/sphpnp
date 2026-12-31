// The people behind the US companies: what insiders buy and sell, what the chief executive is paid, and who holds more than 5%.
import type { SyncObservation } from "../_shared/observation.ts";
import { isTurnedAway } from "../_shared/sec-filings.ts";
import { dayUrl, daysListed, daysListUrls, formsOfDay, INSIDER_SETS_URL, insiderSets, nextInsiderWork, parseForm4, parseInsiderSet, withoutMistypedPrices, type InsiderMark, type InsiderSet, type InsiderTrade } from "../_shared/sec-insiders.ts";
import { parsePay, payDue } from "../_shared/sec-pay.ts";
import { reportFiles } from "../_shared/sec-sales.ts";
import { currentStakes, parseStake, stakesDue, stakeUrl, type StakeRead } from "../_shared/sec-stakes.ts";
import { allPages, store, type Db, type Outcome } from "../_shared/sync-store.ts";
import { unzipFile } from "../_shared/unzip.ts";
import { chunks } from "../_shared/yahoo-batch.ts";
import { AT_ONCE, paced, read, readBytes, readText } from "./reader.ts";

const COMPANIES = "sec_companies", TRADES = "sec_insider_trades", REPORTS = "market_reports";
const INSIDERS_READ = "insider-forms-read";
const FORMS_PER_RUN = 500;
const PAPERS_PER_RUN = 200;
const COMPANIES_PER_RUN = 60;
/** Saved as it goes: a run that is cut short keeps the groups it finished. */
const PAPERS_PER_SAVE = 40, COMPANIES_PER_SAVE = 10;
/** More unread forms than this in a hundred, and the day is tried again tomorrow. */
const MOST_UNREAD = 0.03;

const textAt = async (url: string): Promise<string> => { const { status, text } = await readText(url); if (text === null) throw new Error(`HTTP ${status}`); return text; };

// ---------------------------------------------------------------------------
// Insiders
// ---------------------------------------------------------------------------

type Company = { symbol: string; cik: number };
/** Companies whose filings are ours for certain, and their last price in dollars. */
async function companies(db: Db): Promise<{ ours: Set<number>; prices: Map<number, number> }> {
  const [held, stocks] = await Promise.all([
    allPages<Company>((from, to) => db.from(COMPANIES).select("symbol,cik").neq("filings", "[]").order("symbol").range(from, to)),
    allPages<{ symbol: string; price: number }>((from, to) => db.from("world_stocks").select("symbol,price").eq("currency", "USD").order("symbol").range(from, to)),
  ]);
  if (held.length === 0) throw new Error("no company has its filings yet");
  const bySymbol = new Map(stocks.map((s) => [s.symbol, Number(s.price)]));
  return { ours: new Set(held.map((c) => c.cik)), prices: new Map(held.flatMap((c) => { const price = bySymbol.get(c.symbol); return price ? [[c.cik, price] as const] : []; })) };
}

async function readSet({ url }: InsiderSet, ours: ReadonlySet<number>): Promise<InsiderTrade[]> {
  const zip = await readBytes(url);
  const [submissions, owners, deals] = await Promise.all(["SUBMISSION", "REPORTINGOWNER", "NONDERIV_TRANS"].map((name) => unzipFile(zip, `${name}.tsv`)));
  return parseInsiderSet({ submissions, owners, deals }, ours);
}

type FormToRead = { accession: string; url: string };
/** The deals on these forms, and the forms that would not open. A 404 is a filing since removed. */
async function readForms(forms: readonly FormToRead[], day: string): Promise<{ trades: InsiderTrade[]; missed: FormToRead[] }> {
  const trades: InsiderTrade[] = [], missed: FormToRead[] = [];
  await paced(forms, async (form) => {
    const { status, text } = await readText(form.url).catch(() => ({ status: 0, text: null }));
    if (text !== null) trades.push(...parseForm4(text, form.accession, day)); else if (status !== 404) missed.push(form);
  });
  return { trades, missed };
}

type DayRead = { trades: InsiderTrade[]; failed: string[]; next: InsiderMark; asked: number };
/** The forms of the days after the mark, as many as one run can read. */
async function readDays(mark: InsiderMark, days: readonly string[], ours: ReadonlySet<number>): Promise<DayRead> {
  const trades: InsiderTrade[] = [], failed: string[] = [];
  let next = mark, asked = 0;
  for (const day of days) {
    if (asked >= FORMS_PER_RUN) break;
    const list = await textAt(dayUrl(day)).catch((err: Error) => { failed.push(`the list of ${day}: ${err.message}`); return null; });
    // The days before it are kept; this one is tried again next time.
    if (list === null) break;
    const after = next.part?.day === day ? next.part.after : "", left = formsOfDay(list, ours).filter((f) => f.accession > after);
    const batch = left.slice(0, FORMS_PER_RUN - asked), once = await readForms(batch, day), twice = await readForms(once.missed, day);
    trades.push(...once.trades, ...twice.trades);
    failed.push(...twice.missed.map((f) => f.accession));
    if (twice.missed.length > batch.length * MOST_UNREAD) break;
    asked += batch.length;
    next = batch.length === left.length ? { sets: next.sets, day } : { ...next, part: { day, after: batch.at(-1)!.accession } };
  }
  return { trades, failed, next, asked };
}

async function saveInsiders(db: Db, trades: readonly InsiderTrade[], prices: ReadonlyMap<number, number>, mark: InsiderMark, observation: SyncObservation): Promise<string[]> {
  const errors = await store(db, TRADES, withoutMistypedPrices(trades, prices), "accession,traded,kind", observation);
  // The mark moves only once the trades are safe, or a failed write would never be tried again.
  return errors.length > 0 ? errors : await store(db, REPORTS, [{ key: INSIDERS_READ, data: mark, source: "sec", as_of: mark.day, fetched_at: new Date().toISOString() }], "key", observation);
}

export async function syncInsiders(db: Db, observation: SyncObservation): Promise<Outcome> {
  const [{ ours, prices }, stored, page] = await Promise.all([
    companies(db),
    allPages<{ data: InsiderMark }>((from, to) => db.from(REPORTS).select("data").eq("key", INSIDERS_READ).order("key").range(from, to)),
    textAt(INSIDER_SETS_URL),
  ]);
  const mark = stored[0]?.data ?? null, work = nextInsiderWork(insiderSets(page), mark);
  if (work.set) {
    const trades = await readSet(work.set, ours);
    if (trades.length === 0) throw new Error(`${work.set.quarter}: no trades of ours in the archive`);
    const errors = await saveInsiders(db, trades, prices, work.next, observation);
    return { written: trades.length, failed: errors, wrapped: false, blocked: errors.length > 0 };
  }
  const today = new Date().toISOString().slice(0, 10);
  const lists = await Promise.all(daysListUrls(work.next.day, today).map(read));
  // 404: the first days of a quarter, before its folder is made. A quarter that is over has one.
  if (lists.some((l, i) => !l.body && !(l.status === 404 && i === lists.length - 1))) throw new Error(`the daily list answered ${lists.map((l) => l.status).join(", ")}`);
  const days = lists.flatMap((l) => daysListed(l.body)).filter((day) => day > work.next.day && day < today);
  const { trades, failed, next } = await readDays(work.next, days, ours);
  const errors = await saveInsiders(db, trades, prices, next, observation);
  return { written: trades.length, failed: [...errors, ...failed], wrapped: days.length === 0 || next.day === days.at(-1), blocked: errors.length > 0 || (days.length > 0 && next === work.next) };
}

// ---------------------------------------------------------------------------
// The chief executive's pay
// ---------------------------------------------------------------------------

type HeldPay = Parameters<typeof payDue>[0][number] & { pay: object | null };
export async function syncPay(db: Db, observation: SyncObservation): Promise<Outcome> {
  const held = await allPages<HeldPay>((from, to) => db.from(COMPANIES).select("symbol,cik,filings,pay,pay_from").order("symbol").range(from, to));
  const before = new Map(held.map((h) => [h.symbol, h.pay])), due = payDue(held), batch = due.slice(0, PAPERS_PER_RUN);
  const errors: string[] = [], failed: string[] = [];
  let written = 0;
  for (const group of chunks(batch, PAPERS_PER_SAVE)) {
    const rows: object[] = [], stamp = new Date().toISOString();
    await paced(group, async ({ symbol, cik, papers }) => {
      const data = reportFiles(papers)?.data;
      const { status, text } = data ? await readText(data).catch(() => ({ status: 0, text: null })) : { status: 404, text: null };
      // 404: papers without tagged data, for a special meeting perhaps. The table of the last yearly meeting stands.
      if (text === null && status !== 404) { failed.push(symbol); return; }
      rows.push({ symbol, cik, pay: (text && parsePay(text)) || before.get(symbol) || null, pay_from: papers, pay_at: stamp });
    });
    errors.push(...await store(db, COMPANIES, rows, "symbol", observation));
    written += rows.length;
  }
  return { written, failed: [...errors, ...failed], wrapped: due.length <= batch.length, blocked: errors.length > 0 || isTurnedAway(written, batch.length) };
}

// ---------------------------------------------------------------------------
// Holders above 5%
// ---------------------------------------------------------------------------

type DueStakes = ReturnType<typeof stakesDue>[number];
/** One group's forms, as rows to store; `failed` gains the companies with a form that would not open. */
async function readStakes(group: readonly DueStakes[], failed: Set<string>): Promise<object[]> {
  const read = new Map<string, StakeRead>(group.map((c) => [c.symbol, c.read]));
  await paced(group.flatMap((c) => c.unread.map((form) => ({ ...c, form }))), async ({ symbol, cik, form }) => {
    const { status, text } = await readText(stakeUrl(cik, form.accession)).catch(() => ({ status: 0, text: null }));
    if (text === null && status !== 404) { failed.add(symbol); return; }
    read.set(symbol, { ...read.get(symbol), [form.accession]: text === null ? null : parseStake(text, cik, form) });
  }, AT_ONCE);
  const stamp = new Date().toISOString();
  // A company with a form still unread is stored too, so that what was read is not read again; its list waits.
  return group.map(({ symbol, cik, stakes }) => { const forms = read.get(symbol)!; return { symbol, cik, stakes_read: forms, stakes: failed.has(symbol) ? stakes : currentStakes(Object.values(forms).filter((s) => s !== null)), stakes_at: stamp }; });
}

export async function syncStakes(db: Db, observation: SyncObservation): Promise<Outcome> {
  const held = await allPages<Parameters<typeof stakesDue>[0][number]>((from, to) => db.from(COMPANIES).select("symbol,cik,stake_forms,stakes_read").not("stake_forms", "is", null).order("symbol").range(from, to));
  const due = stakesDue(held), batch: typeof due = [];
  for (let forms = 0; batch.length < Math.min(due.length, COMPANIES_PER_RUN) && forms < FORMS_PER_RUN; forms += due[batch.length - 1].unread.length) batch.push(due[batch.length]);
  const failed = new Set<string>(), errors: string[] = [];
  for (const group of chunks(batch, COMPANIES_PER_SAVE)) errors.push(...await store(db, COMPANIES, await readStakes(group, failed), "symbol", observation));
  return { written: batch.length - failed.size, failed: [...errors, ...failed], wrapped: due.length <= batch.length, blocked: errors.length > 0 || isTurnedAway(batch.length - failed.size, batch.length) };
}
