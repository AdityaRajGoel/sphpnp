import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { HeaderStat } from "@/components/PageHeader";
import { SectionHeading } from "@/components/markets/chart-kit";
import FactsTable, { ReportNotice, type FactRow } from "@/components/world/FactsTable";
import WorldPage, { stateOf } from "@/components/world/WorldPage";
import { shortDate } from "@/lib/market-data";
import { instrumentPath, marketBySlug, marketItems } from "@/lib/market-pages";
import { getPositions, positionLine } from "@/lib/market-reports";
import { plain } from "@/lib/world-instruments";
import { CFTC_CONTRACTS, FUTURES_NAMES } from "../../../supabase/functions/_shared/world-reports";

const HOUR = 60 * 60_000;
const count = (v: number, sign = false) => `${v < 0 ? "−" : sign && v > 0 ? "+" : ""}${Math.abs(v).toLocaleString("en-US")}`;
const COPY = {
  commodities: { title: "Who holds commodity futures", seo: "Commodity Futures Positions: Gold, Oil, Wheat (COT Report)", what: "gold, silver, crude oil, natural gas, wheat and other commodities" },
  currencies: { title: "Who holds currency futures", seo: "Currency Futures Positions: Euro, Yen, Pound (COT Report)", what: "the euro, yen, pound and other major currencies" },
} as const;

/** /global-markets/{commodities,currencies}/positions - speculators' net position in every US future the site follows. */
export default function PositionsPage({ market: slug }: { market: keyof typeof COPY }) {
  const market = marketBySlug(slug)!;
  const copy = COPY[slug];
  const items = marketItems(market).filter((i) => CFTC_CONTRACTS[i.symbol]);
  const found = useQuery({ queryKey: ["positions", slug], queryFn: () => getPositions(items.map((i) => i.symbol)), staleTime: HOUR });
  const lines = items.flatMap((item) => { const line = positionLine(found.data?.get(item.symbol) ?? []); return line ? [{ item, line }] : []; });
  const week = lines.map((l) => l.line.week).sort().at(-1);
  const rows = lines.map(({ item, line }): FactRow => ({
    key: item.symbol,
    name: <Link to={`${instrumentPath(item.symbol)}#positions`} className="font-semibold underline-offset-4 hover:text-secondary hover:underline">{FUTURES_NAMES[item.symbol] ?? item.name}</Link>,
    cells: [count(line.net, true), line.change === null ? "—" : count(line.change, true), plain(line.ofOpen, "%"), count(line.low, true), count(line.high, true)],
    values: [line.net, line.change, line.ofOpen, line.low, line.high],
  }));
  return (
    <WorldPage
      title={copy.title}
      seoTitle={copy.seo}
      description={`How funds and other speculators are placed in US futures on ${copy.what}: net position, the week's change and the two-year range.`}
      market={market}
      crumb="Futures positions"
      state={found.isLoading ? "loading" : rows.length > 0 ? "ready" : "failed"}
      stats={week && <HeaderStat label="Positions on" value={shortDate(week)} />}
      source="Figures from the weekly Commitments of Traders report of the US Commodity Futures Trading Commission."
      faq={[
        { q: "What is a net position?", a: "Contracts that gain when the price rises, less contracts that gain when it falls. A plus means speculators together hold more of the first kind." },
        { q: "Who counts as a speculator?", a: "The US regulator splits large traders into those who use futures to protect a business, such as miners, farmers and airlines, and everyone else. Everyone else is what this page calls speculators, mostly funds." },
        { q: "Does this say where the price will go?", a: "No. It records where traders stood on one day, usually a Tuesday, and comes out about three days later. Positions often move together with the price, and an extreme one can last for months." },
        ...(slug === "currencies" ? [{ q: "Why does the yen rise when the dollar falls?", a: "These futures are on the currency itself. A plus for the yen means bets on a stronger yen, though the usual quote, yen for a dollar, would then fall." }] : []),
      ]}
    >
      {rows.length > 0 ? (
        <section aria-labelledby="net" className="scroll-mt-28">
          <SectionHeading id="net" title="Speculators' net position" subtitle="Contracts held to gain from a rise, less those held to gain from a fall. Tap a heading to sort." />
          <div className="mt-4"><FactsTable caption={copy.title} head="Futures on" columns={["Net contracts", "In a week", "Of all open contracts", "Two-year low", "Two-year high"]} rows={rows} /></div>
          <p className="mt-2 text-xs text-muted-foreground">Futures traded in the United States only. Each name leads to its two-year chart.</p>
        </section>
      ) : <ReportNotice loading={found.isLoading} />}
    </WorldPage>
  );
}
