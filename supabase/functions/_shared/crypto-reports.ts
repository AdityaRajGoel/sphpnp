/**
 * What stands behind the crypto pages: the Bitcoin network's own figures (mempool.space) and the
 * listed companies and funds that report holding coins (SEC filings, public domain). Pure parsing.
 */
const MEMPOOL = "https://mempool.space/api";
export const NETWORK_URLS = {
  hashrate: `${MEMPOOL}/v1/mining/hashrate/3y`,
  adjustments: `${MEMPOOL}/v1/mining/difficulty-adjustments/1y`,
  pools: `${MEMPOOL}/v1/mining/pools/1m`,
  height: `${MEMPOOL}/blocks/tip/height`,
} as const;

const HALVING_BLOCKS = 210_000;
const FIRST_REWARD = 50;
const MINUTES_A_BLOCK = 10;
const EXAHASH = 1e18;
const DAYS_PER_POINT = 7;
const POOLS_NAMED = 10;

export type Network = {
  height: number;
  /** Bitcoin issued so far, and what a new block pays its miner. */
  issued: number;
  reward: number;
  halving: { height: number; blocksLeft: number; /** At ten minutes a block. */ about: string; reward: number };
  /** Exahashes a second, a point a week. */
  hashrate: [date: string, value: number][];
  now: number;
  /** Difficulty changes, newest first, in percent. */
  adjustments: { date: string; height: number; change: number }[];
  pools: { month: number; rows: { name: string; blocks: number }[]; others: number };
};

/** Coins issued by the time the chain is this long: 210,000 blocks at 50, the next 210,000 at 25 and so on. */
export function coinsIssued(height: number): number {
  let [left, reward, issued] = [height + 1, FIRST_REWARD, 0];
  while (left > 0 && reward > 0) {
    issued += Math.min(left, HALVING_BLOCKS) * reward;
    left -= HALVING_BLOCKS;
    reward = Math.floor((reward * 1e8) / 2) / 1e8;
  }
  return issued;
}

const dateOf = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10);
const list = (json: unknown, key?: string): Record<string, unknown>[] => {
  const value = key ? (json as Record<string, unknown> | null)?.[key] : json;
  return Array.isArray(value) ? value : [];
};

export function parseNetwork(answers: { height: unknown; hashrate: unknown; adjustments: unknown; pools: unknown }, today: Date): Network | null {
  const height = Number(answers.height);
  const points = list(answers.hashrate, "hashrates").flatMap((h): [string, number][] =>
    (typeof h?.timestamp === "number" && typeof h.avgHashrate === "number" && h.avgHashrate > 0 ? [[dateOf(h.timestamp), Math.round(h.avgHashrate / EXAHASH)]] : []));
  const blocks = list(answers.pools, "pools").flatMap((p) => (typeof p?.name === "string" && typeof p.blockCount === "number" ? [{ name: p.name, blocks: p.blockCount }] : [])).sort((a, b) => b.blocks - a.blocks);
  const current = (answers.hashrate as { currentHashrate?: unknown } | null)?.currentHashrate;
  if (!Number.isInteger(height) || height <= 0 || points.length === 0 || blocks.length === 0 || typeof current !== "number") return null;
  const era = Math.floor(height / HALVING_BLOCKS);
  const next = (era + 1) * HALVING_BLOCKS;
  const reward = FIRST_REWARD / 2 ** era;
  return {
    height,
    issued: Math.round(coinsIssued(height)),
    reward,
    halving: { height: next, blocksLeft: next - height, about: new Date(today.getTime() + (next - height) * MINUTES_A_BLOCK * 60_000).toISOString().slice(0, 7), reward: reward / 2 },
    // Counted back from the newest day, so the line always ends on it.
    hashrate: points.filter((_, i) => (points.length - 1 - i) % DAYS_PER_POINT === 0),
    now: Math.round(current / EXAHASH),
    adjustments: list(answers.adjustments).flatMap((a): Network["adjustments"] => {
      const [time, at, , ratio] = a as unknown as number[];
      return [time, at, ratio].every(Number.isFinite) ? [{ date: dateOf(time), height: at, change: Number(((ratio - 1) * 100).toFixed(2)) }] : [];
    }).sort((a, b) => b.height - a.height),
    pools: { month: blocks.reduce((sum, p) => sum + p.blocks, 0), rows: blocks.slice(0, POOLS_NAMED), others: blocks.slice(POOLS_NAMED).reduce((sum, p) => sum + p.blocks, 0) },
  };
}

// ---------------------------------------------------------------------------
// Companies and funds that hold coins
// ---------------------------------------------------------------------------

const CONCEPTS = ["CryptoAssetFairValue", "CryptoAssetFairValueCurrent", "CryptoAssetFairValueNoncurrent", "CryptoAssetCost"] as const;
export type CryptoConcept = (typeof CONCEPTS)[number];
/** Below this the newest quarter is still being filed, and last quarter's list is the fuller one. */
export const MIN_HOLDERS = 60;
/** Reports what its customers keep with it, not coins of its own. */
const CUSTOMERS_COINS = new Set([1783879]);
const FUND = /\b(ETF|ETP|TRUST|FUND|SHARES|INDEX|GRAYSCALE|BITWISE|FRANKLIN TEMPLETON DIGITAL)\b/i;
const LEGAL_ENDING = /[,.]?\s+(INC|INCORPORATED|CORP|CORPORATION|LTD|LIMITED|LLC|PLC|CO|N\.?V|L\.?P|HOLDINGS?,? INC)\.?$/i;

export const holderUrls = (year: number, quarter: number): Record<CryptoConcept, string> =>
  Object.fromEntries(CONCEPTS.map((c) => [c, `https://data.sec.gov/api/xbrl/frames/us-gaap/${c}/USD/CY${year}Q${quarter}I.json`])) as Record<CryptoConcept, string>;

/** The quarter that ended last before today, and the ones before it, newest first. */
export function recentQuarters(today: Date, count = 3): { year: number; quarter: number }[] {
  const passed = today.getUTCFullYear() * 4 + Math.floor(today.getUTCMonth() / 3) - 1;
  return Array.from({ length: count }, (_, i) => ({ year: Math.floor((passed - i) / 4), quarter: ((passed - i) % 4) + 1 }));
}

export type Holder = { name: string; symbol: string | null; value: number; cost: number | null };
export type Holders = { quarter: string; companies: Holder[]; funds: Holder[] };
type Fact = { cik: number; entityName: string; val: number; end: string };

const facts = (json: unknown): Map<number, Fact> => new Map(list(json, "data").flatMap((d): [number, Fact][] => (typeof d?.cik === "number" && typeof d.val === "number" && typeof d.entityName === "string" ? [[d.cik, d as unknown as Fact]] : [])));

/** Where a company is registered, a class of share or a cut-off ending: no part of its name. */
const FORM_ENDING = /\s+(DEL|MD|NEW|COM|L P|&|\(THE\)|SAB DE CV|DE|SA|AG|JSC|IN|MTN BE)$/i;
/** Written in capitals because they are initials. */
const INITIALS = /\b(Ai|Bnb|Xrp|Etf|Usa|Us|Cvs|Crh|Kkr|Pdd|Ypf|Aes|Acv|Ibm|Amc|Cme|Ge|Td|Sk|Jd|Ii|Iii|S&p|Pg&e)\b/gi;
/** "SPACE EXPLORATION TECHNOLOGIES CORP" to "Space Exploration Technologies"; a name already in mixed case keeps it. */
export function plainName(filed: string): string {
  let bare = filed.replace(/[®™]/g, "").replace(/\s+/g, " ").trim();
  for (let before = ""; before !== bare;) { before = bare; bare = bare.replace(FORM_ENDING, "").replace(LEGAL_ENDING, "").replace(/[,\s]+$/, ""); }
  if (/[a-z]/.test(bare)) return bare;
  return bare.toLowerCase().replace(/(^|[\s\-/&(.])([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase()).replace(INITIALS, (word) => word.toUpperCase()).replace(/\bIshares\b/, "iShares").replace(/\bSpdr\b/, "SPDR").replace(/ Tr$/, " Trust");
}

/**
 * Each filer's coins at fair value. Filers tag the same holding as a total, as current, as
 * non-current or as several of these, so the largest reading counts and equal parts count once.
 */
export function parseHolders(answers: Partial<Record<CryptoConcept, unknown>>, tickers: ReadonlyMap<number, string>): Holders | null {
  const [total, current, later, cost] = CONCEPTS.map((c) => facts(answers[c]));
  const ciks = [...new Set([...total.keys(), ...current.keys(), ...later.keys()])];
  if (ciks.length === 0) return null;
  const holders = ciks.filter((cik) => !CUSTOMERS_COINS.has(cik)).flatMap((cik) => {
    const [now, held] = [current.get(cik)?.val ?? 0, later.get(cik)?.val ?? 0];
    const value = Math.max(total.get(cik)?.val ?? 0, now === held ? now : now + held);
    const filed = (total.get(cik) ?? current.get(cik) ?? later.get(cik))!;
    return value > 0 ? [{ fund: FUND.test(filed.entityName), name: plainName(filed.entityName), symbol: tickers.get(cik) ?? null, value, cost: cost.get(cik)?.val || null }] : [];
  }).sort((a, b) => b.value - a.value);
  const of = (fund: boolean): Holder[] => holders.filter((h) => h.fund === fund).map(({ name, symbol, value, cost: paid }) => ({ name, symbol, value, cost: paid }));
  return { quarter: [...total.values(), ...current.values(), ...later.values()][0].end, companies: of(false), funds: of(true) };
}
