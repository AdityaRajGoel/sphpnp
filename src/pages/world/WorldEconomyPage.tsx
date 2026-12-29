import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { HeaderStat } from "@/components/PageHeader";
import { SectionHeading } from "@/components/markets/chart-kit";
import FactsTable, { ReportNotice, type FactRow } from "@/components/world/FactsTable";
import PolicyRates from "@/components/world/PolicyRates";
import RateDecisions from "@/components/world/RateDecisions";
import WorldPage, { stateOf } from "@/components/world/WorldPage";
import { INDIA, getEconomies, type Economy } from "@/lib/market-reports";
import { bigDollars, plain } from "@/lib/world-instruments";

const DAY = 24 * 60 * 60_000;
const people = (v: number) => (v >= 1e9 ? `${plain(v / 1e9, "", 2)} billion` : `${plain(v / 1e6, "", 1)} million`);
const percent = (v: number) => plain(v, "%");
/** In the order of COUNTRY_INDICATORS. */
const COLUMNS: { label: string; show: (v: number) => string }[] = [
  { label: "Size (GDP)", show: bigDollars }, { label: "Growth", show: percent }, { label: "GDP per person", show: (v) => `$${plain(v, "", 0)}` }, { label: "Inflation", show: percent },
  { label: "Unemployment", show: percent }, { label: "Population", show: people }, { label: "Exports, % of GDP", show: percent }, { label: "Current account, % of GDP", show: percent },
];

/** The year most of the figures are for; any other is written beside its figure. */
function usualYear(rows: Economy[]): number {
  const counts = new Map<number, number>();
  for (const f of rows.flatMap((r) => r.figures)) if (f) counts.set(f.year, (counts.get(f.year) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}

function toRow(e: Economy, usual: number): FactRow {
  return {
    key: e.code, marked: e.code === INDIA,
    name: <Link to={e.href} className="font-semibold underline-offset-4 hover:text-secondary hover:underline">{e.label}</Link>,
    cells: COLUMNS.map((c, i) => { const f = e.figures[i]; return f ? <>{c.show(f.value)}{f.year !== usual && <span className="block text-xs font-normal text-muted-foreground max-sm:ml-1 max-sm:inline">{f.year}</span>}</> : "—"; }),
    values: COLUMNS.map((_, i) => e.figures[i]?.value ?? null),
  };
}

/** /global-markets/economy - the economies behind the markets, India's among them. */
export default function WorldEconomyPage() {
  const found = useQuery({ queryKey: ["world-economies"], queryFn: getEconomies, staleTime: DAY });
  const rows = found.data ?? [];
  const usual = usualYear(rows);
  const rank = rows.findIndex((r) => r.code === INDIA) + 1;
  return (
    <WorldPage
      title="The world's economies compared"
      seoTitle="World Economies Compared: GDP, Growth and Inflation"
      description="India beside thirty other economies: size, growth, income per person, inflation, unemployment, population, exports and the current account."
      crumb="Economies"
      state={found.isLoading ? "loading" : rows.length > 0 ? "ready" : "failed"}
      stats={rank > 0 && <HeaderStat label="India's size" value={`Number ${rank} of the ${rows.length} here`} />}
      source="Yearly figures from the World Bank, World Development Indicators, CC BY 4.0."
      faq={[
        { q: "Why are the figures from last year or earlier?", a: "The World Bank collects each country's yearly accounts, which take months to close. For newer numbers on India, see the economy page, which follows the monthly releases." },
        { q: "Is a bigger economy a better stock market?", a: "Not on its own. Over many years, fast-growing economies have often given investors less than slower ones, because of the price paid, new share issues and how much of the growth reached listed companies." },
        { q: "What is the current account?", a: "What a country earns from the rest of the world, from trade, services, investments and money sent home, less what it pays. A minus has to be paid for by borrowing or by foreign investment." },
        { q: "Why is Taiwan missing?", a: "The World Bank does not publish figures for it." },
      ]}
    >
      {rows.length > 0 ? (
        <section aria-labelledby="economies" className="scroll-mt-28">
          <SectionHeading id="economies" title="Largest economy first" subtitle={`Figures for ${usual} unless another year is written beside them. Tap a heading to sort.`} />
          <div className="mt-4"><FactsTable caption="Economies compared" head="Country" columns={COLUMNS.map((c) => c.label)} rows={rows.map((r) => toRow(r, usual))} /></div>
        </section>
      ) : <ReportNotice loading={found.isLoading} />}
      <RateDecisions />
      <PolicyRates />
      <p className="mt-8 text-sm text-muted-foreground">
        How their stock markets did: <Link to="/global-markets/compare" className="underline underline-offset-4 hover:text-secondary">world markets compared</Link>. What their governments pay to borrow:{" "}
        <Link to="/global-markets/bonds/world-yields" className="underline underline-offset-4 hover:text-secondary">world yields</Link>.
      </p>
    </WorldPage>
  );
}
