// MCX data for sync-mcx, read from MCX's own pages. MCX's CDN answers 403 to plain HTTP
// clients and to Playwright's headless shell (tested 2026-10-03 from this Mac and the
// VPS), but serves full Chromium in its newer headless mode with the automation flag
// hidden. So: open a page once in that browser and call the same JSON endpoints the
// pages themselves call. MCX_MODE picks the job (one page load per run):
//   (default)  every few minutes in MCX hours: futures market watch, spot prices, iCOMDEX
//   eod        nightly: the last few days' bhavcopy (futures and options), the contract calendar, spot and iCOMDEX
//   backfill   MCX_BACKFILL_FROM=2016-01-01 [MCX_BACKFILL_TO=...] [MCX_BACKFILL_KINDS=FUTCOM,OPTFUT]
// Since December 2026 the date-wise bhavcopy 404s without the X-Requested-With header
// that jQuery adds; the market watch does not care. The session allows ~2,700 calls.
import { chromium, type Page } from "@playwright/test";

const SYNC_URL = process.env.SYNC_URL ?? "http://127.0.0.1:8000/functions/v1/sync-mcx";
const ANON_KEY = process.env.SUPABASE_ANON_KEY ?? "";
const SYNC_SECRET = process.env.MARKET_SYNC_SECRET ?? "";
const PAGE = "https://www.mcxindia.com/market-data/market-watch";
const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";

// MCX_CHANNEL=chrome runs the installed Chrome instead (a dev Mac without the Playwright download).
const MODE = process.env.MCX_MODE ?? "live";
const BACKFILL_DELAY_MS = 1_500;
const DAY_MS = 86_400_000;
const EOD_WEEKDAYS = Number(process.env.MCX_EOD_DAYS ?? 4);

const postRows = (body: Record<string, unknown>) =>
  fetch(SYNC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${ANON_KEY}`, "x-sync-secret": SYNC_SECRET },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });

/** One JSON endpoint of mcxindia.com, called from inside the loaded page; null on any failure. */
const getJson = (page: Page, path: string) =>
  page.evaluate(async (p) => {
    const r = await fetch(p, { headers: { Accept: "application/json, text/javascript, */*; q=0.01", "X-Requested-With": "XMLHttpRequest" } });
    return r.ok ? ((await r.json()) as unknown) : null;
  }, path).catch(() => null);

const ddmmyyyy = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
const isWeekend = (d: Date) => d.getUTCDay() === 0 || d.getUTCDay() === 6;

/** A day's bhavcopy rows for one instrument; options without open interest or trades are dropped here to keep the post small. */
async function bhavcopy(page: Page, day: Date, kind: string): Promise<unknown[]> {
  const body = (await getJson(page, `/market-data/bhavcopy/GetDateWiseBhavCopy?InstrumentName=${kind}&fromDate=${encodeURIComponent(ddmmyyyy(day))}`)) as { Data?: Record<string, unknown>[] } | null;
  const data = body?.Data ?? [];
  return kind === "OPTFUT" ? data.filter((r) => Number(r.OpenInterest) > 0 || Number(r.Volume) > 0) : data;
}

/** Posts one day's bhavcopy of each kind; returns how many kinds had data. */
async function postDay(page: Page, day: Date, kinds: string[]): Promise<number> {
  let stored = 0;
  for (const kind of kinds) {
    const rows = await bhavcopy(page, day, kind);
    if (rows.length === 0) continue;
    const post = await postRows(kind === "OPTFUT" ? { options: rows } : { bhavcopy: rows });
    if (post.ok) stored += 1;
    else console.log(`${ddmmyyyy(day)} ${kind}: ${post.status} ${(await post.text()).slice(0, 120)}`);
    await page.waitForTimeout(BACKFILL_DELAY_MS);
  }
  return stored;
}

/** Spot prices and the iCOMDEX indices; either missing must not lose the rest of a post. */
async function spotAndIndices(page: Page) {
  const spot = ((await getJson(page, "/GetSpotMarketPrice?culture=en")) as { Data?: { Data?: unknown } } | null)?.Data?.Data;
  const indices = ((await getJson(page, "/market-data/mcx-icomdex-indices/GetMCXIComdexIndexDetailsFilter?instrument_Identifier=0")) as { Data?: unknown } | null)?.Data;
  return { spot, indices };
}

const browser = await chromium.launch({ headless: true, channel: process.env.MCX_CHANNEL ?? "chromium", args: ["--disable-blink-features=AutomationControlled"] });
try {
  const ctx = await browser.newContext({ userAgent: USER_AGENT, locale: "en-IN", viewport: { width: 1366, height: 900 } });
  await ctx.addInitScript(() => Object.defineProperty(navigator, "webdriver", { get: () => undefined }));
  const page = await ctx.newPage();
  const res = await page.goto(PAGE, { waitUntil: "domcontentloaded", timeout: 60_000 });
  if (!res || res.status() !== 200) throw new Error(`market watch page answered ${res?.status() ?? "nothing"}`);

  if (process.env.MCX_BACKFILL_FROM) {
    const from = process.env.MCX_BACKFILL_FROM;
    const to = process.env.MCX_BACKFILL_TO ?? new Date(Date.now() - DAY_MS).toISOString().slice(0, 10);
    const kinds = (process.env.MCX_BACKFILL_KINDS ?? "FUTCOM").split(",");
    let stored = 0, empty = 0;
    for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += DAY_MS) {
      const day = new Date(t);
      if (isWeekend(day)) continue;
      const n = await postDay(page, day, kinds);
      if (n === 0) empty += 1; else stored += 1;
    }
    console.log(`backfill ${from}..${to} (${kinds.join("+")}): ${stored} days stored, ${empty} without data`);
  } else if (MODE === "eod") {
    // The last few weekdays, newest last: a missed night heals on the next one (upserts).
    const days: Date[] = [];
    for (let t = Date.now() - DAY_MS; days.length < EOD_WEEKDAYS; t -= DAY_MS) if (!isWeekend(new Date(t))) days.unshift(new Date(t));
    let stored = 0;
    for (const day of days) stored += await postDay(page, day, ["FUTCOM", "OPTFUT"]);
    const calendar = ((await getJson(page, "/market-data/contractavailablefortrading/StaggeredProductDetailsCurrent?InstrumentName=FUTCOM&Product=&ProductMonth=ALL&OptionType=ALL&StrikePrice=")) as { Data?: unknown } | null)?.Data;
    const post = calendar ? await postRows({ calendar }) : null;
    // Nightly too, so spot and the indices heal even when no live run happened (weekend, outage).
    const { spot, indices } = await spotAndIndices(page);
    const extras = spot || indices ? await postRows({ spot, indices }) : null;
    console.log(`eod ${days.map(ddmmyyyy).join(",")}: ${stored} bhavcopy posts, calendar ${post ? post.status : "unavailable"}, spot/indices ${extras ? extras.status : "unavailable"}`);
    if (stored === 0) throw new Error("no bhavcopy day carried data");
  } else {
    const watch = (await getJson(page, "/market-data/market-watch/GetMarketWatch?culture=en")) as { data?: { Data?: { InstrumentName?: string }[] } } | null;
    const rows = (watch?.data?.Data ?? []).filter((x) => x.InstrumentName === "FUTCOM");
    if (rows.length === 0) throw new Error("GetMarketWatch carried no FUTCOM rows");
    // Spot and the indices ride along; either missing must not lose the futures.
    const { spot, indices } = await spotAndIndices(page);
    const post = await postRows({ rows, spot, indices });
    console.log(`posted ${rows.length} futures, spot ${Array.isArray(spot) ? spot.length : "missing"}, indices ${indices ? "ok" : "missing"} -> ${post.status} ${(await post.text()).slice(0, 200)}`);
  }
} finally {
  await browser.close();
}
