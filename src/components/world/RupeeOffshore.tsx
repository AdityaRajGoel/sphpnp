import { useQuery } from "@tanstack/react-query";
import { SectionHeading } from "@/components/markets/chart-kit";
import TrendChart from "@/components/economy/TrendChart";
import { Card } from "@/components/ui/card";
import FactsTable, { ReportNotice } from "@/components/world/FactsTable";
import { shortDate } from "@/lib/market-data";
import { decimals, dollars, getRupeeOffshore, signed, type RupeeOffshore as Offshore } from "@/lib/market-extras";
import { annualRate } from "../../../supabase/functions/_shared/rupee-offshore";

const rupees = (value: number) => `₹${decimals(value)}`;
const yearly = (value: number | null) => (value === null ? "—" : signed(value));

function Expiries({ data }: { data: Offshore }) {
  const { spot } = data;
  return (
    <FactsTable stack caption={`Rupee forwards dealt on ${shortDate(data.date)}`} head="Settles on"
      columns={["Middle rate", "Most deals between", "Deals", "Total, at least", ...(spot ? ["Against spot, a year"] : [])]}
      rows={data.expiries.map((e) => ({
        key: e.expiry,
        name: shortDate(e.expiry),
        cells: [rupees(e.median), `${decimals(e.low)} to ${decimals(e.high)}`, e.deals.toLocaleString("en-IN"), dollars(e.usd), ...(spot ? [yearly(annualRate(e.median, spot.rate, data.date, e.expiry))] : [])],
      }))} />
  );
}

function History({ history }: { history: Offshore["history"] }) {
  if (history.length < 2) return null;
  return (
    <Card className="mt-4 p-4 sm:p-5">
      <h3 className="mb-2 text-sm font-semibold">About one and three months out</h3>
      <TrendChart label="Middle rate of one-month and three-month rupee forwards, day by day" domain={["auto", "auto"]}
        data={history.map(([x, one, three]) => ({ x, one, three }))}
        series={[{ key: "one", name: "One month" }, { key: "three", name: "Three months" }]}
        formatX={shortDate} formatY={rupees} formatTick={(v) => decimals(v, 1)} />
    </Card>
  );
}

function Report({ data }: { data: Offshore }) {
  return (
    <>
      <Expiries data={data} />
      <History history={data.history} />
      <p className="mt-3 text-xs text-muted-foreground">
        Non-deliverable forwards: contracts on the rupee settled in dollars outside India. The middle rate is the median; "most deals between" leaves out the lowest and highest tenth.
        Only dates with at least 25 new deals are shown. The public file caps large amounts, so totals are a minimum.
        {data.spot ? ` Spot is the reference rate of ${shortDate(data.spot.date)} published by the RBI, ${rupees(data.spot.rate)}. A dash means the date is under 20 days away, too near for a yearly figure.` : ""}{" "}
        These are deals reported in the United States, not Indian exchange prices, and not a forecast of the rupee. Source: DTCC Data Repository, public price dissemination (CFTC foreign exchange file).
      </p>
    </>
  );
}

/** What deals reported in the United States price the rupee at. Shows on the US dollar in rupees only. */
export default function RupeeOffshore({ symbol }: { symbol: string }) {
  const shown = symbol === "INR=X";
  const { data, isLoading, isError } = useQuery({ queryKey: ["rupee-offshore"], queryFn: getRupeeOffshore, enabled: shown, staleTime: 60 * 60_000, retry: 1 });
  if (!shown || (!isLoading && !isError && !data)) return null;
  return (
    <section aria-labelledby="rupee-offshore" className="mt-12 scroll-mt-28">
      <SectionHeading id="rupee-offshore" title="The rupee in offshore forwards" subtitle={data ? `Rupees for a dollar in deals made on ${shortDate(data.date)}, by settlement date.` : "Rupees for a dollar in deals to settle later."} />
      <div className="mt-4">{data ? <Report data={data} /> : <ReportNotice loading={isLoading} />}</div>
    </section>
  );
}
