import MainBusinesses from "@/components/stock/MainBusinesses";
import TradingPartners from "@/components/stock/TradingPartners";
import WhereItWorks from "@/components/stock/WhereItWorks";
import { useAnnualFacts } from "@/hooks/useAnnualFacts";
import type { CompanyEvents } from "@/lib/company-events";
import type { PageFinder } from "@/lib/company-links";
import type { FilingFacts } from "@/lib/filing-facts";

/** What the company does, who it deals with and where, on both kinds of stock page. */
export default function AboutBusiness({ symbol, facts, events, findPage }: { symbol: string; facts: FilingFacts | null; events: CompanyEvents | null; findPage: PageFinder }) {
  const report = facts?.sustainability ?? null;
  const annual = useAnnualFacts(symbol);
  return (
    <>
      <MainBusinesses filing={report} annual={annual} />
      <TradingPartners filing={report} annual={annual} events={events} findPage={findPage} />
      <WhereItWorks filing={report} annual={annual} events={events?.own ?? []} />
    </>
  );
}
