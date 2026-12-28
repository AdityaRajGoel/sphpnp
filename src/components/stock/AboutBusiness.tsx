import MainBusinesses from "@/components/stock/MainBusinesses";
import TradingPartners from "@/components/stock/TradingPartners";
import WhereItWorks from "@/components/stock/WhereItWorks";
import type { CompanyEvents } from "@/lib/company-events";
import type { PageFinder } from "@/lib/company-links";
import type { FilingFacts } from "@/lib/filing-facts";

/** What the company does, who it deals with and where, on both kinds of stock page. */
export default function AboutBusiness({ facts, events, findPage }: { facts: FilingFacts | null; events: CompanyEvents | null; findPage: PageFinder }) {
  const report = facts?.sustainability ?? null;
  return (
    <>
      <MainBusinesses filing={report} />
      <TradingPartners filing={report} events={events} findPage={findPage} />
      <WhereItWorks filing={report} events={events?.own ?? []} />
    </>
  );
}
