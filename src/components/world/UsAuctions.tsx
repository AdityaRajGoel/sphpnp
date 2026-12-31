import { useQuery } from "@tanstack/react-query";
import { SectionHeading } from "@/components/markets/chart-kit";
import FactsTable, { ReportNotice } from "@/components/world/FactsTable";
import { shortDate } from "@/lib/market-data";
import { getProducerReport, type AuctionResult, type Offer } from "@/lib/producers";
import { plain } from "@/lib/world-instruments";

const DAY = 24 * 60 * 60_000;
const SHOWN = 20;
const RATE_NOTES = { yield: "", real: "above inflation", margin: "over the 13-week bill rate" } as const;

const billions = (v: number) => `$${plain(v, "", 0)} billion`;
const under = (text: string) => <span className="block text-xs font-normal text-muted-foreground">{text}</span>;

const comingRow = (o: Offer) => ({ key: `${o.cusip} ${o.date}`, name: o.label, cells: [shortDate(o.date), billions(o.amount)] });

const resultRow = (r: AuctionResult) => ({
  key: `${r.cusip} ${r.date}`,
  name: <>{r.label}{under(shortDate(r.date))}</>,
  cells: [billions(r.amount), <>{plain(r.rate, "%", 3)}{RATE_NOTES[r.rateKind] && under(RATE_NOTES[r.rateKind])}</>, plain(r.cover, "", 2), plain(r.indirect, "%")],
});

/** What the US Treasury is about to sell, and what its recent auctions fetched. Renders nothing until stored. */
export default function UsAuctions() {
  const { data, isError } = useQuery({ queryKey: ["market-report", "us-auctions"], queryFn: () => getProducerReport("us-auctions"), staleTime: DAY });
  if (isError) return <div className="mt-12"><ReportNotice loading={false} /></div>;
  if (!data) return null;
  return (
    <section aria-labelledby="auctions" className="mt-12 scroll-mt-28">
      <SectionHeading id="auctions" title="Bond and bill auctions" subtitle="The US Treasury borrows by selling new securities at auction, several times a week." />
      {data.coming.length > 0 && (
        <>
          <h3 className="mt-6 text-base font-semibold">Announced, still to be sold</h3>
          <div className="mt-3"><FactsTable caption="Coming US Treasury auctions" head="Security" columns={["Auction date", "On offer"]} rows={data.coming.map(comingRow)} /></div>
        </>
      )}
      <h3 className="mt-8 text-base font-semibold">Recent results</h3>
      <div className="mt-3">
        <FactsTable caption="US Treasury auction results" head="Sold" columns={["Amount", "Yield", "Bids for each dollar sold", "Indirect bidders' share"]} rows={data.results.map(resultRow)} limit={SHOWN} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        US Treasury, TreasuryDirect. Indirect bidders buy through a bank or dealer, and the group includes foreign central banks. Their share is of the competitive bids accepted. A bill's yield is its investment rate.
      </p>
    </section>
  );
}
