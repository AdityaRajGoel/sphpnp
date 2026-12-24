/**
 * A financial snapshot and "points to check" for one issue, read from the
 * issue page's own tables (financials, KPIs, valuation, anchor, issue details)
 * and the catalogue's columns.
 *
 * Facts only, phrased neutrally: no rating, no subscribe/avoid, no colour that
 * reads as a verdict. Rajat Finance is an Authorised Person, not a SEBI
 * Research Analyst (see commit ee640f2). Every figure is a cell the page
 * printed or plain arithmetic on two of them (growth, dilution, OFS share);
 * a table that is missing or shaped differently just leaves its lines out.
 */
import { decodeEntities, formatDate, formatMinInvestment, type Ipo, type IpoPageSection } from "@/lib/ipo";
import { isFullYearPeriod, parseAmount } from "@/lib/ipo-infographics";

export type KeyFigure = { label: string; value: string; note?: string };
export type IpoInsights = { figures: KeyFigure[]; points: string[] };

type Table = string[][];

const clean = (cell: string | undefined) => decodeEntities(cell ?? "").replace(/\s+/g, " ").trim();
const tableOf = (sections: IpoPageSection[], title: RegExp, index = 0): Table | null =>
  sections.find((s) => title.test(s.title))?.tables.filter((t) => t.length >= 2)[index] ?? null;
const rowOf = (table: Table | null, label: RegExp) => table?.find((r) => label.test(clean(r[0]))) ?? null;
const pct = (v: number, digits = 1) => `${Math.abs(v).toFixed(digits)}%`;
const change = (latest: number | null, prior: number | null) =>
  latest === null || prior === null || prior <= 0 ? null : ((latest - prior) / prior) * 100;
const grouped = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

/** The first full-year column, else the first figure column. */
const latestYearColumn = (header: string[]) => {
  const full = header.findIndex((cell, i) => i > 0 && isFullYearPeriod(clean(cell)));
  return full > 0 ? full : 1;
};

function financials(sections: IpoPageSection[]) {
  const table = tableOf(sections, /financial/i);
  if (!table) return null;
  const header = table[0];
  const years = header.map((cell, i) => (i > 0 && isFullYearPeriod(clean(cell)) ? i : -1)).filter((i) => i > 0);
  const [latest, prior] = years.length > 0 ? years : [1, 2];
  const unitRow = table.find((r) => r.length === 1 && /amount in/i.test(clean(r[0])));
  const unit = /lakh/i.test(clean(unitRow?.[0])) ? "lakh" : /crore/i.test(clean(unitRow?.[0])) ? "Cr" : null;
  const read = (label: RegExp) => {
    const row = rowOf(table, label);
    return { now: parseAmount(row?.[latest]), before: parseAmount(row?.[prior]) };
  };
  return {
    period: clean(header[latest]),
    // A stub column ("30 Jun 2026") ahead of the first full year.
    stub: latest > 1 ? clean(header[1]) : null,
    money: (v: number | null) => (v === null || unit === null ? null : `₹${grouped(v)} ${unit}`),
    revenue: read(/^(total income|revenue)/i),
    pat: read(/^profit after tax/i),
    netWorth: read(/^net ?worth/i),
    borrowing: read(/^total borrowing/i),
  };
}

function kpis(sections: IpoPageSection[]) {
  const table = tableOf(sections, /key performance|\bkpi\b/i);
  if (!table) return null;
  const col = latestYearColumn(table[0]);
  const get = (label: RegExp) => clean(rowOf(table, label)?.[col]) || null;
  return { period: clean(table[0][col]), roe: get(/^roe$/i), ronw: get(/^ronw$/i), roce: get(/^roce$/i), debtEquity: get(/^debt\s*\/\s*equity/i), patMargin: get(/^pat margin/i), pb: get(/^price to book/i) };
}

function valuation(sections: IpoPageSection[]) {
  const table = tableOf(sections, /valuation/i);
  if (!table) return null;
  const post = table[0].findIndex((cell) => /post/i.test(clean(cell)));
  if (post < 1) return null;
  // A P/E only when it is a positive figure: the page prints "-ve" for negative earnings.
  const pe = clean(rowOf(table, /^p\s*\/\s*e/i)?.[post]);
  return { pe: (parseAmount(pe) ?? 0) > 0 ? pe : null, negativeEarnings: /-\s*ve/i.test(pe), marketCap: clean(rowOf(table, /^market cap/i)?.[post]).replace(/\.$/, "") || null };
}

function anchor(sections: IpoPageSection[]) {
  const table = tableOf(sections, /anchor/i);
  if (!table) return null;
  const value = (label: RegExp) => clean(rowOf(table, label)?.[1]) || null;
  return { amount: parseAmount(value(/anchor portion/i) ?? undefined), half: value(/lock-?in.*50%/i), rest: value(/lock-?in.*remaining/i) };
}

/** Pre- and post-issue share counts from the issue's own details table. */
function shareCounts(sections: IpoPageSection[]) {
  const rows = sections.find((s) => /^IPO Details$/i.test(s.title))?.tables.flat() ?? [];
  const count = (label: RegExp) => {
    const digits = clean(rows.find((r) => label.test(clean(r[0])))?.[1]).match(/^[\d,]+/)?.[0];
    return digits ? Number(digits.replace(/,/g, "")) : null;
  };
  return { pre: count(/holding pre issue/i), post: count(/holding post issue/i) };
}

export type IssueSplit = { fresh: number; ofs: number; wholeOfs: boolean };

/**
 * Who receives the money, in ₹ crore (0 when not known). Many issue pages publish the offer
 * for sale but not the fresh issue: the rest of the issue size is then the fresh part. An issue
 * is all offer for sale only when its own sale type says so - a missing fresh figure was read
 * as "raises no new money" on 31 issues that did raise some (Dec 2026).
 */
export function issueSplit(ipo: Pick<Ipo, "sale_type" | "issue_size_crore" | "fresh_issue_crore" | "ofs_crore">): IssueSplit {
  const ofs = ipo.ofs_crore ?? 0;
  const type = ipo.sale_type ?? "";
  const mixed = /fresh/i.test(type) && /ofs|offer for sale/i.test(type);
  const rest = mixed && ofs > 0 && ipo.issue_size_crore !== null && ipo.issue_size_crore > ofs
    ? Math.round((ipo.issue_size_crore - ofs) * 100) / 100
    : 0;
  return { fresh: ipo.fresh_issue_crore ?? rest, ofs, wholeOfs: ofs > 0 && /ofs|offer for sale/i.test(type) && !mixed };
}

const moved = (v: number) => (v >= 0 ? `rose ${pct(v)}` : `fell ${pct(v)}`);

export function ipoInsights(ipo: Ipo): IpoInsights {
  const sections = ipo.details?.sections ?? [];
  const fin = financials(sections);
  const kpi = kpis(sections);
  const val = valuation(sections);
  const anc = anchor(sections);
  const shares = shareCounts(sections);
  const figures: KeyFigure[] = [];
  const points: string[] = [];

  if (fin) {
    const revenueGrowth = change(fin.revenue.now, fin.revenue.before);
    const patGrowth = change(fin.pat.now, fin.pat.before);
    const note = (g: number | null) => (g === null ? `Year to ${fin.period}` : `${g >= 0 ? "+" : "−"}${pct(g)} on the year before`);
    const add = (label: string, v: number | null, g: number | null) => {
      const value = fin.money(v);
      if (value) figures.push({ label, value, note: note(g) });
    };
    add("Revenue (total income)", fin.revenue.now, revenueGrowth);
    add("Profit after tax", fin.pat.now, patGrowth);
    add("Net worth", fin.netWorth.now, change(fin.netWorth.now, fin.netWorth.before));
    add("Total borrowing", fin.borrowing.now, change(fin.borrowing.now, fin.borrowing.before));

    if (fin.pat.now !== null && fin.pat.now < 0) points.push(`The company reported a loss after tax in the year to ${fin.period}.`);
    else if (revenueGrowth !== null && patGrowth !== null) points.push(`In the year to ${fin.period}, revenue ${moved(revenueGrowth)} and profit after tax ${moved(patGrowth)}.`);
    if (fin.stub) points.push(`The newest figures (${fin.stub}) cover part of a year; the comparisons here use full years.`);
  }

  if (val?.pe) figures.push({ label: "P/E after the issue", value: `${val.pe}x`, note: "At the upper price band" });
  if (val?.marketCap) figures.push({ label: "Market cap after the issue", value: val.marketCap, note: "At the upper price band" });
  if (kpi?.ronw ?? kpi?.roe) figures.push({ label: kpi?.ronw ? "Return on net worth" : "Return on equity", value: (kpi?.ronw ?? kpi?.roe)!, note: kpi!.period });
  if (kpi?.roce) figures.push({ label: "ROCE", value: kpi.roce, note: kpi.period });
  if (kpi?.patMargin) figures.push({ label: "PAT margin", value: kpi.patMargin, note: kpi.period });
  if (kpi?.debtEquity) figures.push({ label: "Debt to equity", value: kpi.debtEquity, note: kpi.period });
  if (kpi?.pb) figures.push({ label: "Price to book", value: kpi.pb, note: kpi.period });

  // How the issue splits: who receives the money.
  const { fresh, ofs, wholeOfs } = issueSplit(ipo);
  if (ofs > 0 && fresh > 0) {
    points.push(`₹${grouped(ofs)} Cr of the issue (${pct((ofs / (ofs + fresh)) * 100, 0)}) is an offer for sale: that money goes to the selling shareholders, not the company. The ₹${grouped(fresh)} Cr fresh issue goes to the company.`);
  } else if (wholeOfs) {
    points.push("The whole issue is an offer for sale: the company itself raises no new money.");
  } else if (ofs > 0) {
    points.push(`₹${grouped(ofs)} Cr of the issue is an offer for sale: that money goes to the selling shareholders, not the company.`);
  } else if (fresh > 0 && /fresh capital only/i.test(ipo.sale_type ?? "")) {
    points.push("The whole issue is fresh capital: the money raised goes to the company.");
  }

  if (ipo.promoter_holding_pre !== null && ipo.promoter_holding_post !== null) {
    points.push(`Promoter holding goes from ${ipo.promoter_holding_pre}% before the issue to ${ipo.promoter_holding_post}% after it.`);
  }
  if (shares.pre !== null && shares.post !== null && shares.post > shares.pre) {
    const added = shares.post - shares.pre;
    points.push(`The issue adds ${grouped(added)} new shares, ${pct((added / shares.post) * 100)} of the post-issue share count.`);
  }
  if (val?.pe && val.marketCap) points.push(`At the upper band the issue is priced at ${val.pe} times post-issue earnings, a market value of ${val.marketCap}.`);
  else if (val?.marketCap) points.push(`At the upper band the issue values the company at ${val.marketCap}${val.negativeEarnings ? "; post-issue earnings per share are negative, so there is no P/E" : ""}.`);
  const debt = fin?.money(fin.borrowing.now);
  if (debt && kpi?.debtEquity) points.push(`Total borrowing was ${debt} at ${fin!.period}, a debt-to-equity ratio of ${kpi.debtEquity}.`);
  if (anc?.amount) {
    const lockIn = anc.half && anc.rest ? ` Their lock-in ends on ${anc.half} for half their shares and ${anc.rest} for the rest.` : "";
    points.push(`Anchor investors took ₹${grouped(anc.amount)} Cr of the issue before it opened.${lockIn}`);
  }
  const min = formatMinInvestment(ipo);
  if (ipo.board === "sme" && min) {
    points.push(`SME issue: the smallest application is ${min.amount}${min.basis ? ` (${min.basis})` : ""}, and the shares trade in lots on the exchange's SME platform after listing.`);
  }
  if (ipo.listing_date && ipo.status !== "listed") points.push(`Listing is expected on ${formatDate(ipo.listing_date)}; the timetable can move.`);

  return { figures, points };
}

export type IssueStep = { label: string; date: string; state: "done" | "today" | "next" | "later" };

/** The issue's own timetable, each step marked against today (an ISO date in IST). */
export function issueSteps(ipo: Ipo, today: string): IssueStep[] {
  const all: [string, string | null][] = [
    ["Bidding opens", ipo.open_date],
    ["Bidding closes", ipo.close_date],
    ["Allotment", ipo.allotment_date],
    ["Refunds", ipo.refund_date],
    ["Shares credited", ipo.credit_date],
    ["Listing", ipo.listing_date],
  ];
  const steps = all.filter((s): s is [string, string] => s[1] !== null);
  let nextMarked = false;
  return steps.map(([label, date]) => {
    if (date < today) return { label, date, state: "done" };
    if (date === today) { nextMarked = true; return { label, date, state: "today" }; }
    if (!nextMarked) { nextMarked = true; return { label, date, state: "next" }; }
    return { label, date, state: "later" };
  });
}
