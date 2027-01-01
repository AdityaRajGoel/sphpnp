import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import DownloadCsv from "@/components/DownloadCsv";
import { Loaded, Section } from "@/components/economy/parts";
import FactsTable from "@/components/world/FactsTable";
import Figures from "@/components/world/Figures";
import { signedPercent } from "@/lib/format-market";
import { formatCrore } from "@/lib/fundamentals";
import { furthest, industryName, loadIndustryCompanies, loadIndustryMoves, type IndustryMove } from "@/lib/industry-moves";
import { shortDate } from "@/lib/market-data";
import { PERIODS } from "@/lib/periods";
import { isPrerender } from "@/lib/prerender";

const PATH = "/markets/industries";
const STALE_MS = 30 * 60_000;
const SHOWN = 30;
const COMPANIES_SHOWN = 25;
const link = "font-medium underline-offset-4 hover:text-secondary hover:underline";
const pct = (v: number | null) => (v === null ? "—" : signedPercent(v, 1));
const ratio = (v: number | null) => (v === null ? "—" : v.toFixed(1));
const crore = (v: number | null) => (v === null ? "—" : formatCrore(v));
const openHref = (industry: string) => `${PATH}?industry=${encodeURIComponent(industry)}#companies`;

const FAQ = [
  { q: "What does the figure for an industry mean?", a: "It is the change of the middle company: line up every company in the business by its change, and take the one in the centre. Half did better and half did worse." },
  { q: "Why not use an average?", a: "One small share that doubles can pull an average up while most of the business falls. The middle company does not move because of one share." },
  { q: "How is this different from a sector index?", a: "A sector index such as Nifty Pharma follows a few large companies, weighted by size. Here every listed company in the business counts the same, so small companies matter as much as large ones." },
  { q: "Who decides which industry a company is in?", a: "BSE does, and names each company's line of business. We show those with five listed companies or more on NSE." },
];

function Companies({ industry, live }: { industry: string; live: boolean }) {
  const query = useQuery({ queryKey: ["industry-companies", industry], queryFn: () => loadIndustryCompanies(industry), staleTime: STALE_MS, retry: 1, enabled: live });
  const rows = query.data ?? [];
  return (
    <Section id="companies" title={`Companies: ${industryName(industry)}`} subtitle="Largest first. Select a heading to sort by it.">
      <Loaded live={live} query={query} empty={rows.length === 0} emptyText="There is no line of business with this name." height="h-96">
        <FactsTable
          key={industry} caption={`Companies in ${industryName(industry)}`} head="Company" columns={["Price", "1 day", "1 month", "1 year", "Market value", "P/E"]} limit={COMPANIES_SHOWN}
          rows={rows.map((c) => ({
            key: c.symbol, name: <Link to={`/stock/${encodeURIComponent(c.symbol)}`} className={link}>{c.name}</Link>,
            cells: [`₹${c.close.toLocaleString("en-IN")}`, pct(c.change_pct), pct(c.change_1m), pct(c.change_1y), crore(c.market_cap_cr), ratio(c.pe)],
            values: [c.close, c.change_pct, c.change_1m, c.change_1y, c.market_cap_cr, c.pe],
          }))}
        />
      </Loaded>
    </Section>
  );
}

function Industries({ rows }: { rows: IndustryMove[] }) {
  const month = furthest(rows, "1m");
  const names = (list: IndustryMove[]) => list.map((r) => `${industryName(r.industry)} ${pct(r.change_1m)}`).join(", ");
  const rising = rows.filter((r) => (r.change_1d ?? 0) > 0).length;
  return (
    <>
      <Figures label="Industries at a glance" figures={[
        { label: "Rose most in a month", value: month.up[0] ? industryName(month.up[0].industry) : "—", note: pct(month.up[0]?.change_1m ?? null) },
        { label: "Fell most in a month", value: month.down[0] ? industryName(month.down[0].industry) : "—", note: pct(month.down[0]?.change_1m ?? null) },
        { label: "Up on the last day", value: `${rising} of ${rows.length}`, note: `Prices of ${shortDate(rows[0].trade_date)}` },
      ]} />
      <p className="my-4 max-w-3xl text-sm text-muted-foreground">Over the past month the furthest up were {names(month.up)}. The furthest down were {names(month.down)}.</p>
      <FactsTable
        caption="Industries by market value, with the change of the middle company" head="Industry" columns={["Companies", ...PERIODS.map((p) => p.label), "P/E"]} limit={SHOWN}
        rows={rows.map((r) => ({
          key: r.industry, name: <Link to={openHref(r.industry)} className={link}>{industryName(r.industry)}</Link>,
          cells: [r.companies, ...PERIODS.map((p) => pct(r[`change_${p.id}`])), ratio(r.pe)],
          values: [r.companies, ...PERIODS.map((p) => r[`change_${p.id}`]), r.pe],
        }))}
      />
    </>
  );
}

/** /markets/industries - about 120 lines of business over a day to a year, and the companies in each (?industry=). */
export default function IndustriesPage() {
  const live = !isPrerender();
  const [params] = useSearchParams();
  const industry = params.get("industry");
  const query = useQuery({ queryKey: ["industry-moves"], queryFn: loadIndustryMoves, staleTime: STALE_MS, retry: 1 });
  const rows = query.data ?? [];
  const columns = [
    { header: "Industry", value: (r: IndustryMove) => industryName(r.industry) }, { header: "Companies", value: (r: IndustryMove) => r.companies }, { header: "Rising on the day", value: (r: IndustryMove) => r.rising },
    ...PERIODS.map((p) => ({ header: `${p.label} %`, value: (r: IndustryMove) => r[`change_${p.id}`] })),
    { header: "P/E", value: (r: IndustryMove) => r.pe }, { header: "Market value, Rs crore", value: (r: IndustryMove) => (r.market_cap_cr === null ? null : Math.round(r.market_cap_cr)) },
  ];
  return (
    <DataPageShell
      seoTitle="Indian Industries Compared: Which Rose and Fell This Month"
      seoDescription="About 120 lines of business on NSE side by side: how the middle company in each moved over a day, week, month, quarter and year, its P/E, and every company in it."
      path={PATH} title="Industries compared" crumb="Industries"
      description="How about 120 lines of business moved, from a day to a year, and the companies in each."
      faq={FAQ}
      actions={<DownloadCsv rows={rows} filename="industries" columns={columns} />}
    >
      {industry && <Companies industry={industry} live={live} />}
      <Section id="industries" title="Every industry" subtitle="Each figure is for the middle company of the business. Largest by market value first; select a heading to sort by it.">
        <Loaded query={query} empty={rows.length === 0} emptyText="The industry figures are not available right now." height="h-[40rem]">
          {rows.length > 0 && <Industries rows={rows} />}
        </Loaded>
      </Section>
      <p className="mt-4 text-xs text-muted-foreground">
        Worked out from NSE closing prices, changed for splits and bonus shares but not for dividends. Lines of business are BSE's. Also see <Link to="/indices" className="underline underline-offset-2">indices and sectors</Link> and{" "}
        <Link to="/themes" className="underline underline-offset-2">themes</Link>. These are past figures and not investment advice.
      </p>
    </DataPageShell>
  );
}
