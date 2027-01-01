import { Link } from "react-router-dom";
import IndiaPage from "@/components/economy/India";
import TrendChart from "@/components/economy/TrendChart";
import { DataCard, Section } from "@/components/economy/parts";
import FactsTable from "@/components/world/FactsTable";
import Figures from "@/components/world/Figures";
import { rolling, soFar, sumOf, taxLines, wholeYears, yearBegan, yearName, type TaxLine } from "@/lib/government-finances";
import { monthName } from "@/lib/market-reports";
import { plain, signed } from "@/lib/world-instruments";
import type { AccountsReport, BudgetKey } from "../../supabase/functions/_shared/government-accounts";

/** GST began in July 2017, so twelve whole months of it end here. */
const GST_YEAR = "2018-06-01";
const CGA = "Controller General of Accounts, Ministry of Finance";
const LAKH_CRORE = 100_000;
const inLakh = (crore: number) => crore / LAKH_CRORE;
/** Whole crores, grouped the Indian way. */
const crores = (v: number) => Math.round(v).toLocaleString("en-IN").replace("-", "−");
const rupees = (crore: number) => (Math.abs(crore) < LAKH_CRORE ? `₹${crores(crore)} crore` : `₹${plain(inLakh(crore), "", 2)} lakh crore`);
const short = (lakhCrore: number) => plain(lakhCrore, "", 0);
const growth = (now: number, before: number) => (before > 0 ? signed((now / before - 1) * 100) : "—");
/** "How many of every ₹100": whole rupees. */
const ofHundred = (part: number, whole: number) => ((part / whole) * 100 < 1 ? "Under ₹1" : `₹${plain((part / whole) * 100, "", 0)}`);

const BUDGET: Record<BudgetKey, string> = { received: "Received, without borrowing", tax: "Tax kept by the centre", nonTax: "Dividends, fees and other income", spent: "Spent", interest: "Interest on past borrowing", capital: "Roads, railways, defence equipment and other assets", deficit: "Fiscal deficit" };
/** The order of the table: money in, money out, the gap. */
const ORDER: BudgetKey[] = ["received", "tax", "nonTax", "spent", "interest", "capital", "deficit"];
const TAX: Record<TaxLine["key"], string> = { income: "Income tax", corporate: "Tax on company profits", gst: "GST", excise: "Excise, mostly on fuel", customs: "Customs duty on imports", trading: "Securities transaction tax", other: "Everything else" };
const FAQ_ITEMS = [
  { q: "What is the fiscal deficit?", a: "What the government spends above what it receives in a year, not counting loans it takes. It borrows that amount, mostly by selling government bonds." },
  { q: "Why does the deficit sometimes fall during the year?", a: "Companies and people pay advance tax in June, September, December and March, and the Reserve Bank pays its yearly dividend around May. In those months receipts can be larger than spending." },
  { q: "Why is the tax collected larger than the tax received?", a: "A fixed part of most central taxes belongs to the states. The centre collects all of it and passes that part on, so it keeps less than it collects." },
  { q: "Is this all the GST paid in India?", a: "No. It is the centre's part: central GST, integrated GST not yet settled, and the compensation cess. State GST goes to the states and is not in these accounts." },
  { q: "What is the securities transaction tax?", a: "A small tax on buying or selling shares, equity funds, futures and options on an exchange. The accounts have shown it on its own line since April 2023." },
  { q: "When do the figures come out?", a: "Around the last working day of each month, for the month before. They are unaudited, and the figures for March stay provisional for some time." },
];

function Report({ data }: { data: AccountsReport }) {
  const month = monthName(data.period);
  const year = yearBegan(data.period);
  const { now, before } = soFar(data.months);
  const taxed = soFar(data.taxes);
  const [received, spent, interest, capital, deficit] = (["received", "spent", "interest", "capital", "deficit"] as const).map((key) => sumOf(now, key));
  const gross = sumOf(taxed.now, "gross");
  const span = now.length === 1 ? month : `April to ${month}`;
  const goal = data.budget.find((b) => b.key === "deficit")!;
  const trend = rolling(data.months, ["received", "spent", "capital", "interest", "deficit"]).map((m) => ({ ...m, received: inLakh(Number(m.received)), spent: inLakh(Number(m.spent)), capital: inLakh(Number(m.capital)), interest: inLakh(Number(m.interest)) }));
  const taxTrend = rolling(data.taxes, ["income", "corporate", "gst"]).filter((m) => m.x >= GST_YEAR).map((m) => ({ x: m.x, income: inLakh(Number(m.income)), corporate: inLakh(Number(m.corporate)), gst: inLakh(Number(m.gst)) }));
  const trading = data.taxes.flatMap((t) => (t.trading === null ? [] : [{ x: t.period, trading: t.trading }]));
  const chart = { formatX: monthName, formatY: (v: number) => `₹${plain(v, "", 1)} lakh crore`, formatTick: short };
  const yearly = "Twelve months to each month, in ₹ lakh crore";
  const lines = taxLines(data.taxes);
  const years = wholeYears(data.months);
  return (
    <>
      <Figures label="The government's year so far" figures={[
        { label: `Received, ${span}`, value: rupees(received), note: `${growth(received, sumOf(before, "received"))} on a year earlier` },
        { label: "Spent", value: rupees(spent), note: `${growth(spent, sumOf(before, "spent"))} on a year earlier` },
        { label: "Fiscal deficit", value: rupees(deficit), note: `${plain((goal.soFar / goal.year) * 100, "%", 0)} of the year's ${data.revised ? "revised estimate" : "Budget"}` },
        { label: "Interest, of every ₹100 spent", value: ofHundred(interest, spent), note: `${rupees(interest)} so far` },
      ]} />
      <Section id="budget" title="Against the Budget" subtitle={`How much of the ${yearName(year)} ${data.revised ? "revised estimate" : "Budget"} was reached by the end of ${month}, and how far the year before had got.`}>
        <FactsTable
          caption={`The ${yearName(year)} Budget and the amount so far`} head="₹ crore" columns={["For the year", "So far", "Reached", "A year earlier"]}
          rows={ORDER.flatMap((key) => data.budget.filter((b) => b.key === key)).map((b) => { const reached = (b.soFar / b.year) * 100; return { key: b.key, name: BUDGET[b.key], share: reached, marked: b.key === "deficit", cells: [crores(b.year), crores(b.soFar), plain(reached, "%", 1), plain(b.before, "%", 1)] }; })}
        />
      </Section>
      <Section id="taxes" title="Where the tax comes from" subtitle={`Tax collected from ${span}, before the states' share of ${rupees(sumOf(taxed.now, "states"))} is passed on.`}>
        <FactsTable
          caption={`Central taxes collected, ${span}`} head="Tax" columns={["Collected", "Of every ₹100", "Change in a year"]}
          rows={[...lines.map((t) => ({ key: t.key, name: TAX[t.key], share: t.share, cells: [rupees(t.now), ofHundred(t.now, gross), t.change === null || t.key === "other" ? "—" : signed(t.change)] })),
            { key: "all", name: "All central taxes", marked: true, cells: [rupees(gross), "₹100", growth(gross, sumOf(taxed.before, "gross"))] }]}
        />
      </Section>
      <Section id="trend" title="Year by year" subtitle="Each point adds up the twelve months before it, because tax dates make single months jump.">
        <div className="grid gap-5 lg:grid-cols-2">
          <DataCard title="Received and spent" measure={yearly} source={CGA} asOf={month}><TrendChart data={trend} series={[{ key: "spent", name: "Spent" }, { key: "received", name: "Received" }]} label="Government spending and receipts over twelve months" {...chart} /></DataCard>
          <DataCard title="Interest and building" measure={yearly} source={CGA} asOf={month}><TrendChart data={trend} series={[{ key: "interest", name: "Interest" }, { key: "capital", name: "Capital spending" }]} label={`Interest and capital spending over twelve months; ${rupees(capital)} of capital spending so far this year`} {...chart} /></DataCard>
          <DataCard title="The three largest taxes" measure={yearly} source={CGA} asOf={month}><TrendChart data={taxTrend} series={[{ key: "income", name: "Income tax" }, { key: "corporate", name: "Company profits" }, { key: "gst", name: "GST" }]} label="Income tax, company tax and GST over twelve months" {...chart} /></DataCard>
          {trading.length > 0 && <DataCard title="Securities transaction tax" measure="Collected each month, in ₹ crore" source={CGA} asOf={month}><TrendChart kind="bar" data={trading} series={[{ key: "trading", name: "Collected" }]} label={`Securities transaction tax by month, ${rupees(trading[trading.length - 1].trading)} in ${month}`} formatX={monthName} formatY={(v) => `₹${crores(v)} crore`} formatTick={crores} /></DataCard>}
        </div>
      </Section>
      <Section id="years" title="Whole years" subtitle="April to March.">
        <FactsTable
          caption="The government's accounts by year" head="₹ crore" columns={["Received", "Spent", "Capital spending", "Interest", "Fiscal deficit"]}
          rows={years.map((y) => { const values = [y.received, y.spent, y.capital, y.interest, y.deficit]; return { key: y.year, name: y.year, cells: values.map(crores), values }; })}
        />
      </Section>
    </>
  );
}

/** /economy/government - what the Union government receives, spends and borrows, from its monthly accounts. */
export default function GovernmentFinancesPage() {
  return (
    <IndiaPage
      report="india-accounts" path="/economy/government" crumb="Government finances" title="Government finances" source={CGA} sourceUrl="https://cga.nic.in"
      seoTitle="India's Fiscal Deficit, Tax Collection and Spending by Month" seoDescription="What the Indian government receives, spends and borrows: the fiscal deficit against the Budget, income tax, GST, company tax and STT collected, each month since 2016."
      description="What the central government receives, spends and borrows, from its monthly accounts."
      faq={FAQ_ITEMS} ours="Shares, changes, twelve-month sums and yearly totals are worked out by Rajat Finance from the monthly figures and are not official statistics. The amounts are unaudited."
    >{(data) => <><Report data={data} /><p className="mt-6 text-sm text-muted-foreground">The deficit is met by borrowing: see <Link to="/bonds" className="underline underline-offset-2">government bonds</Link> and <Link to="/economy/rates" className="underline underline-offset-2">interest rates</Link>.</p></>}</IndiaPage>
  );
}
