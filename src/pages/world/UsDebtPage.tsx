import { useQuery } from "@tanstack/react-query";
import { ReportNotice } from "@/components/world/FactsTable";
import UsAuctions from "@/components/world/UsAuctions";
import UsDebt from "@/components/world/UsDebt";
import WorldPage, { stateOf } from "@/components/world/WorldPage";
import { marketBySlug } from "@/lib/market-pages";
import { getUsDebt } from "@/lib/us-debt";

const DAY = 24 * 60 * 60_000;

/** /global-markets/bonds/us-debt - the debt behind the world's most traded bonds, its cost, and who abroad holds it. */
export default function UsDebtPage() {
  const debt = useQuery({ queryKey: ["us-debt"], queryFn: getUsDebt, staleTime: DAY });
  return (
    <WorldPage
      title="US government debt"
      seoTitle="US National Debt, Its Interest and Who Holds It"
      description="How much the US government owes, what the interest costs, and which countries hold its bonds, with India's holding and how it has changed in a year."
      market={marketBySlug("bonds")}
      crumb="US debt"
      state={stateOf(debt)}
      source="Figures from the US Department of the Treasury; auctions from TreasuryDirect."
      faq={[
        { q: "Why does US debt matter to an Indian investor?", a: "US government bonds are what most of the world's savings are measured against. When the US has to pay more to borrow, money tends to leave markets such as India's for its bonds, which weighs on shares and the rupee." },
        { q: "Why does India hold US bonds?", a: "The Reserve Bank keeps most of the country's foreign exchange reserves in assets that can be sold quickly, and US government bonds are the largest market of that kind." },
        { q: "Does the total include what the government owes itself?", a: "Yes. The total debt counts bonds held by the public and bonds held by government funds such as Social Security." },
      ]}
    >
      <div className="[&>section:first-child]:mt-0">{debt.data ? <UsDebt /> : <ReportNotice loading={debt.isLoading} />}</div>
      <UsAuctions />
    </WorldPage>
  );
}
