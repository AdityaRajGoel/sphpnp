/**
 * Up to eighteen years of a US company's accounts, from the figures it filed with the SEC. The
 * "frames" service gives one concept for one year for every company in one answer, so the whole
 * market takes about 200 small requests. Pure; sync-sec does the network.
 *
 * Companies name the same thing differently and changed names over the years (sales moved to a new
 * concept in 2018), so each series is checked against the four years already held from Yahoo, and
 * left out where the two do not agree. Only whole amounts: a figure per share would jump at every
 * split, because old filings are never restated for one.
 */
const REVENUE = ["Revenues", "RevenuesNetOfInterestExpense", "RevenueFromContractWithCustomerExcludingAssessedTax", "RevenueFromContractWithCustomerIncludingAssessedTax", "SalesRevenueNet", "SalesRevenueGoodsNet"];
/** For each figure, the orders of concepts to try: in each year the first that a company used counts. */
const CONCEPTS = {
  revenue: [REVENUE, [...REVENUE.slice(2), ...REVENUE.slice(0, 2)]],
  net: [["NetIncomeLoss", "ProfitLoss"], ["NetIncomeLossAvailableToCommonStockholdersBasic", "NetIncomeLoss"]],
  operating_cash: [["NetCashProvidedByUsedInOperatingActivities", "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations"]],
  research: [["ResearchAndDevelopmentExpense", "ResearchAndDevelopmentExpenseExcludingAcquiredInProcessCost"]],
  dividends: [["PaymentsOfDividendsCommonStock", "PaymentsOfDividends", "PaymentsOfOrdinaryDividends"]],
  buybacks: [["PaymentsForRepurchaseOfCommonStock", "PaymentsForRepurchaseOfEquity"]],
} as const;
type Figure = keyof typeof CONCEPTS;
const FIGURES = Object.keys(CONCEPTS) as Figure[];

export type RecordYear = { end: string } & Record<Figure, number | null>;
/** The figures Yahoo's accounts also have, to check against. */
type HeldYear = { end: string; revenue: number | null; net: number | null; operating_cash: number | null };
export type Listed = { cik: number; annual: readonly HeldYear[] };
export type Frame = { tag: string; values: Map<number, { end: string; val: number }> };
export type LongRecord = { symbol: string; years: RecordYear[] };

/**
 * The same company under an earlier number, from before it put a new holding company on top:
 * ExxonMobil, Alphabet, Disney, Medtronic, Bunge. A merger or a spin-off is not on this list,
 * because the years before it are another company's.
 */
const EARLIER: Record<number, number> = { 2115436: 34088, 1652044: 1288776, 1744489: 1001039, 1613103: 64670, 1996862: 1144519 };
/** Every number a company's figures can be filed under, the current one first. */
export const allNumbers = (cik: number): number[] => (EARLIER[cik] ? [cik, EARLIER[cik]] : [cik]);

/** Filings with machine-readable figures began in 2009 and carry the two years before. */
export const FIRST_YEAR = 2008;
const FEWEST_YEARS = 3;
const SAME_YEAR_END_DAYS = 20;
/** Some companies also file the twelve months to each quarter; two year ends are never this close. */
const SHORTEST_GAP_DAYS = 300;
/** Yahoo's profit is after preference dividends, so close is as good as it gets. */
const AGREE_WITHIN = 0.05;
/** How far sales may move in a year in which the concept changed too. */
const NEAR = 3;
const DAY_MS = 86_400_000;

export function frameUrls(from: number, to: number): { tag: string; url: string }[] {
  const tags = [...new Set(FIGURES.flatMap((f) => CONCEPTS[f].flat()))];
  return Array.from({ length: to - from + 1 }, (_, i) => from + i)
    .flatMap((year) => tags.map((tag) => ({ tag, url: `https://data.sec.gov/api/xbrl/frames/us-gaap/${tag}/USD/CY${year}.json` })));
}

/** One answer, cut down to the companies wanted. */
export function parseFrame(tag: string, body: unknown, wanted: ReadonlySet<number>): Frame {
  const data = (body as { data?: unknown } | null)?.data;
  const rows = Array.isArray(data) ? data as { cik?: unknown; end?: unknown; val?: unknown }[] : [];
  return { tag, values: new Map(rows.flatMap((r) => (typeof r.cik === "number" && wanted.has(r.cik) && typeof r.end === "string" && typeof r.val === "number" && Number.isFinite(r.val)
    ? [[r.cik, { end: r.end, val: r.val }] as const] : []))) };
}

type Series = Map<string, number>;
const daysApart = (a: string, b: string): number => Math.abs(Date.parse(a) - Date.parse(b)) / DAY_MS;
const sameYearEnd = (a: string, b: string): boolean => daysApart(a, b) <= SAME_YEAR_END_DAYS;
/** Year ends without those a few days from one already there. */
const distinct = (ends: Iterable<string>): string[] => [...ends].reduce<string[]>((all, end) => (all.some((e) => sameYearEnd(e, end)) ? all : [...all, end]), []);
const valueAt = (series: Series, end: string): number | undefined => series.get(end) ?? [...series].find(([e]) => sameYearEnd(e, end))?.[1];

/**
 * By year end, the first concept in the order that has the year, from the newest year back. With
 * `steady`, a change of concept must land near the year after it: "Revenues" alone in an old
 * filing is sometimes one small line of the sales. A real jump stays, because the concept does.
 * In a year we hold from Yahoo, the concept that says the same as it goes first.
 */
function seriesOf(byTag: Map<string, Series>, order: readonly string[], steady: boolean, held: (end: string) => number | null): Series {
  const series = new Map<string, number>();
  let after: { tag: string; val: number } | null = null;
  for (const end of distinct(order.flatMap((tag) => [...(byTag.get(tag)?.keys() ?? [])])).sort().reverse()) {
    const found = order.flatMap((tag) => { const val = valueAt(byTag.get(tag) ?? new Map(), end); return val === undefined ? [] : [{ tag, val }]; });
    const known = held(end);
    const same = known === null ? undefined : found.find((f) => isSame(f.val, known));
    const pick: { tag: string; val: number } | undefined = same ?? found.find((f) => !steady || !after || f.tag === after.tag || isNear(f.val, after.val));
    if (!pick) continue;
    series.set(end, pick.val);
    after = pick;
  }
  return series;
}
const isSame = (value: number, held: number): boolean => Math.abs(value - held) <= Math.abs(held) * AGREE_WITHIN;
const isNear = (a: number, b: number): boolean => a > 0 && b > 0 && a / b < NEAR && b / a < NEAR;

/** Most of the years both have must be the same. With none in common there is nothing to doubt the filing on. */
function agrees(series: Series, figure: Figure, annual: readonly HeldYear[]): boolean {
  if (figure !== "revenue" && figure !== "net" && figure !== "operating_cash") return true;
  const pairs = annual.flatMap((held) => {
    const other = held[figure];
    const found = valueAt(series, held.end);
    return found !== undefined && other ? [isSame(found, other)] : [];
  });
  return pairs.length === 0 || pairs.filter(Boolean).length * 2 > pairs.length;
}

/** Without the ends that fall between two of the company's year ends, told by the month most of its years end in. */
function yearEnds(ends: string[]): string[] {
  const month = (end: string): string => end.slice(5, 7);
  const usual = commonest(ends.map(month));
  return ends.filter((end, i) => {
    const isClose = [ends[i - 1], ends[i + 1]].some((other) => other !== undefined && daysApart(other, end) < SHORTEST_GAP_DAYS);
    return !isClose || month(end) === usual;
  });
}
const commonest = (values: string[]): string | undefined => {
  const times = (value: string): number => values.filter((v) => v === value).length;
  return [...new Set(values)].sort((a, b) => times(b) - times(a))[0];
};

/** One set of series from every number the company filed under; its current number wins where both have a year. */
function joined(parts: (Map<string, Series> | undefined)[]): Map<string, Series> {
  const all = new Map<string, Series>();
  for (const part of parts) {
    for (const [tag, series] of part ?? []) {
      const held = all.get(tag) ?? new Map<string, number>();
      all.set(tag, new Map([...held, ...[...series].filter(([end]) => valueAt(held, end) === undefined)]));
    }
  }
  return all;
}

/** Sales twice as large or half as large, or a profit three times off by a tenth of the sales: one of the two is misread. */
const SALES_APART = 2;
const PROFIT_APART = 3;
const SHARE_OF_SALES = 0.1;
function contradicts(figure: Figure, value: number, year: HeldYear | undefined): boolean {
  if (figure === "revenue") return !!year?.revenue && !(value < year.revenue * SALES_APART && value > year.revenue / SALES_APART);
  const held = figure === "net" || figure === "operating_cash" ? year?.[figure] : null;
  if (!held || !year?.revenue) return false;
  const isFar = value / held > PROFIT_APART || value / held < 1 / PROFIT_APART;
  return isFar && Math.abs(value - held) > year.revenue * SHARE_OF_SALES;
}

/**
 * A figure this many times smaller than the years on both sides was filed in thousands or millions as if in
 * dollars (Medtronic's 5,039 for 2022). Real ones come close: AIG's loss of 6 million in 2018 is 1 in 560.
 */
const SPECK = 700;
function withoutSpecks(series: Series): Series {
  const years = [...series].sort(([a], [b]) => a.localeCompare(b));
  return new Map(years.filter(([, value], i) => {
    const beside = [years[i - 1], years[i + 1]].map((y) => Math.abs(y?.[1] ?? 0));
    return beside.some((other) => other <= Math.abs(value) * SPECK);
  }));
}

function recordOf(byTag: Map<string, Series>, annual: readonly HeldYear[]): RecordYear[] {
  const yearOf = (end: string): HeldYear | undefined => annual.find((y) => sameYearEnd(y.end, end));
  const chosen = FIGURES.map((figure): [Figure, Series] => {
    const held = (end: string): number | null => (figure === "revenue" || figure === "net" || figure === "operating_cash" ? yearOf(end)?.[figure] ?? null : null);
    const tries = CONCEPTS[figure].map((order) => seriesOf(byTag, order, figure === "revenue", held));
    const series = tries.find((s) => s.size > 0 && agrees(s, figure, annual)) ?? new Map<string, number>();
    const sound = new Map([...series].filter(([end, value]) => !contradicts(figure, value, yearOf(end))));
    // Dividends and buybacks really do stop for a year.
    return [figure, figure === "dividends" || figure === "buybacks" ? sound : withoutSpecks(sound)];
  });
  const [, revenue] = chosen[0], [, net] = chosen[1];
  const ends = yearEnds(distinct([...revenue.keys(), ...net.keys()]).sort());
  return ends.map((end) => ({ end, ...Object.fromEntries(chosen.map(([figure, series]) => [figure, valueAt(series, end) ?? null])) as Record<Figure, number | null> }));
}

/** Every listed company's record, for those with enough years to be one. */
export function longRecords(frames: readonly Frame[], companies: ReadonlyMap<string, Listed>): LongRecord[] {
  const byCompany = new Map<number, Map<string, Series>>();
  for (const { tag, values } of frames) {
    for (const [cik, { end, val }] of values) {
      const tags = byCompany.get(cik) ?? new Map<string, Series>();
      byCompany.set(cik, tags.set(tag, (tags.get(tag) ?? new Map<string, number>()).set(end, val)));
    }
  }
  return [...companies].flatMap(([symbol, { cik, annual }]) => {
    const years = recordOf(joined(allNumbers(cik).map((n) => byCompany.get(n))), annual);
    return years.length >= FEWEST_YEARS ? [{ symbol, years }] : [];
  });
}
