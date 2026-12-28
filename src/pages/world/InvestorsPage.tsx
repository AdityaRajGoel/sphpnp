import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { HeaderStat } from "@/components/PageHeader";
import FactsTable, { ReportNotice, type FactRow } from "@/components/world/FactsTable";
import { StockName, useStockLinks } from "@/components/world/StockLinks";
import WorldPage from "@/components/world/WorldPage";
import { shortDate } from "@/lib/market-data";
import { changeIn, getInvestors } from "@/lib/market-reports";
import { bigDollars, plain, signed } from "@/lib/world-instruments";
import { FORM_FAQ, FORM_SOURCE, investorHref } from "@/lib/investor-copy";
import { investorAt } from "../../../supabase/functions/_shared/investors";

const DAY = 24 * 60 * 60_000;

/** /global-markets/investors - what well-known investors told the US regulator they hold. */
export default function InvestorsPage() {
  const found = useQuery({ queryKey: ["investors"], queryFn: getInvestors, staleTime: DAY });
  const lines = (found.data ?? []).flatMap((l) => { const investor = investorAt(l.slug); return investor ? [{ ...l, investor }] : []; });
  const links = useStockLinks("investors", lines.map((l) => l.top?.symbol ?? null));
  const newest = lines.map((l) => l.quarter).sort().at(-1);
  const rows = lines.map((l): FactRow => ({
    key: l.slug,
    name: <><Link to={investorHref(l.slug)} className="font-semibold underline-offset-4 hover:text-secondary hover:underline">{l.investor.name}</Link><span className="block max-w-md text-xs font-normal text-muted-foreground">{l.investor.about}</span></>,
    cells: [bigDollars(l.value), signed(changeIn(l.value, l.valueBefore)), plain(l.count, "", 0), l.top ? <StockName key="top" name={l.top.name} symbol={l.top.symbol} links={links} /> : "—", l.top ? plain((l.top.value / l.value) * 100, "%") : "—"],
  }));
  return (
    <WorldPage
      title="What big investors hold"
      seoTitle="Berkshire, Bridgewater and Other Big Investors' Holdings"
      description={`US shares held by ${lines.length || "well-known"} investors, from Berkshire Hathaway to Bridgewater, as they reported them to the regulator: size, largest holding and the quarter's changes.`}
      crumb="Investors"
      state={found.isLoading ? "loading" : rows.length > 0 ? "ready" : "failed"}
      stats={newest && <HeaderStat label="Holdings on" value={shortDate(newest)} />}
      source={FORM_SOURCE}
      faq={FORM_FAQ}
    >
      {rows.length > 0
        ? <FactsTable caption="Investors by the value of their US shares" head="Investor" columns={["Worth", "In a quarter", "Companies held", "Largest holding", "Its share"]} rows={rows} />
        : <ReportNotice loading={found.isLoading} />}
      <p className="mt-3 text-xs text-muted-foreground">Largest first. The change in a quarter includes both prices and what was bought or sold.</p>
    </WorldPage>
  );
}
