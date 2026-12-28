import { useQuery } from "@tanstack/react-query";
import { HeaderStat } from "@/components/PageHeader";
import { SectionHeading } from "@/components/markets/chart-kit";
import { CryptoNotice } from "@/components/world/CryptoRules";
import FactsTable, { ReportNotice } from "@/components/world/FactsTable";
import { StockName, useStockLinks, type StockLink } from "@/components/world/StockLinks";
import WorldPage, { stateOf } from "@/components/world/WorldPage";
import { shortDate } from "@/lib/market-data";
import { marketBySlug } from "@/lib/market-pages";
import { changeIn, getReport, type Holders } from "@/lib/market-reports";
import { bigDollars, signed } from "@/lib/world-instruments";

const DAY = 24 * 60 * 60_000;
const SHOWN = 25;
/** Below this a holding is a rounding error in a long list. */
const SMALLEST = 1e6;

function HolderTable({ caption, holders, links, withCost }: { caption: string; holders: Holders["companies"]; links: Map<string, StockLink>; withCost: boolean }) {
  const listed = holders.filter((h) => h.value >= SMALLEST);
  return (
    <FactsTable
      caption={caption} head={withCost ? "Company" : "Fund"} columns={withCost ? ["Worth", "Paid", "Against cost"] : ["Worth"]} limit={SHOWN} stack={withCost}
      rows={listed.map((h, i) => ({ key: `${h.name}-${i}`, name: <StockName name={h.name} symbol={h.symbol} links={links} />, cells: withCost ? [bigDollars(h.value), bigDollars(h.cost), signed(changeIn(h.value, h.cost))] : [bigDollars(h.value)] }))}
    />
  );
}

/** /global-markets/crypto/holders - companies and funds that report crypto to the US regulator, by what it was worth. */
export default function CryptoHoldersPage() {
  const report = useQuery({ queryKey: ["market-report", "crypto-holders"], queryFn: () => getReport("crypto-holders"), staleTime: DAY });
  const held = report.data;
  const links = useStockLinks("crypto-holders", (held?.companies ?? []).filter((h) => h.value >= SMALLEST).map((h) => h.symbol));
  const total = (list: Holders["companies"]) => list.reduce((sum, h) => sum + h.value, 0);
  return (
    <WorldPage
      title="Companies and funds that hold crypto"
      seoTitle="Companies and ETFs Holding Bitcoin and Crypto, Ranked"
      description="US-listed companies and funds that hold Bitcoin and other crypto, ranked by what they reported to the US regulator, with what the companies paid for it."
      market={marketBySlug("crypto")}
      crumb="Who holds it"
      state={stateOf(report)}
      stats={held && <><HeaderStat label={`${held.companies.length} companies hold`} value={bigDollars(total(held.companies))} /><HeaderStat label={`${held.funds.length} funds hold`} value={bigDollars(total(held.funds))} /></>}
      source="Figures from companies' and funds' own quarterly reports to the US Securities and Exchange Commission."
      faq={[
        { q: "Which coins are counted?", a: "All of them together. The reports give one figure for crypto assets, so a company that holds Ether or Solana is listed beside one that holds Bitcoin." },
        { q: "Why is a fund or company missing?", a: "The list covers reports that mark crypto at fair value in the regulator's standard form. A fund that files under its own heading, a company listed only outside the US, or one whose year ends in another month may not be in it." },
        { q: "Does a company's share move with its coins?", a: "Often, where the coins are most of what it owns. The share can also trade well above or below what the coins are worth, and the company may have borrowed to buy them." },
        { q: "Can I buy these from India?", a: "US shares can be bought under the RBI's Liberalised Remittance Scheme. Whether a crypto fund is allowed depends on the platform and on the rules at the time, so check before sending money." },
      ]}
    >
      <CryptoNotice />
      <div className="mt-8">
        {held ? (
          <div className="grid gap-x-8 gap-y-12 lg:grid-cols-[1.5fr_1fr] [&>*]:min-w-0">
            <section aria-labelledby="companies" className="scroll-mt-28">
              <SectionHeading id="companies" title="Companies" subtitle={`Crypto of their own on ${shortDate(held.quarter)}, at that day's prices.`} />
              <div className="mt-4"><HolderTable caption="Companies that hold crypto" holders={held.companies} links={links} withCost /></div>
              <p className="mt-2 text-xs text-muted-foreground">A dash means the company does not report what it paid. Holdings under $1 million are counted above but not listed.</p>
            </section>
            <section aria-labelledby="funds" className="scroll-mt-28">
              <SectionHeading id="funds" title="Funds" subtitle="Held for their investors, on the same day." />
              <div className="mt-4"><HolderTable caption="Funds that hold crypto" holders={held.funds} links={links} withCost={false} /></div>
            </section>
          </div>
        ) : <ReportNotice loading={report.isLoading} />}
      </div>
    </WorldPage>
  );
}
