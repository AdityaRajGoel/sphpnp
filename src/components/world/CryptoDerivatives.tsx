import { useQuery } from "@tanstack/react-query";
import { SectionHeading } from "@/components/markets/chart-kit";
import FactsTable, { ReportNotice } from "@/components/world/FactsTable";
import { shortDate } from "@/lib/market-data";
import { decimals, dollars, getCryptoDerivatives, signed, type Coin, type CryptoDerivatives as Data } from "@/lib/market-extras";

const COIN_OF: Record<string, Coin> = { "BTC-USD": "BTC", "ETH-USD": "ETH" };
const NAMES: Record<Coin, string> = { BTC: "Bitcoin", ETH: "Ether" };
const usd = (value: number) => `$${value.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const coins = (value: number) => value.toLocaleString("en-IN", { maximumFractionDigits: 0 });
const takenAt = (iso: string) => `${shortDate(iso.slice(0, 10))}, ${iso.slice(11, 16)} UTC`;

function Futures({ data }: { data: Data }) {
  return (
    <FactsTable stack caption={`${NAMES[data.coin]} futures by expiry`} head="Expires" columns={["Price", "Against index", "A year", "Open interest"]}
      rows={[
        { key: "perpetual", name: "No expiry (perpetual)", cells: [usd(data.perpetual.price), signed((data.perpetual.price / data.index - 1) * 100), "—", dollars(data.perpetual.openInterest)] },
        ...data.futures.map((f) => ({ key: f.expiry, name: shortDate(f.expiry), cells: [usd(f.price), signed(f.premium), f.yearly === null ? "—" : signed(f.yearly), dollars(f.openInterest)] })),
      ]} />
  );
}

function Options({ data }: { data: Data }) {
  return (
    <FactsTable stack caption={`${NAMES[data.coin]} options by expiry`} head="Expires" columns={[`Calls, ${data.coin}`, `Puts, ${data.coin}`, "Puts per call", "Implied volatility"]}
      rows={data.options.map((o) => ({ key: o.expiry, name: shortDate(o.expiry), cells: [coins(o.calls), coins(o.puts), o.ratio === null ? "—" : decimals(o.ratio), o.iv === null ? "—" : `${decimals(o.iv, 1)}%`] }))} />
  );
}

function Report({ data }: { data: Data }) {
  return (
    <div className="space-y-6 [&>*]:min-w-0">
      <p className="text-sm text-muted-foreground">Index price {usd(data.index)}, taken {takenAt(data.at)}.</p>
      <div>
        <h3 className="mb-2 text-base font-semibold">Futures</h3>
        <Futures data={data} />
      </div>
      <div>
        <h3 className="mb-2 text-base font-semibold">Options</h3>
        <Options data={data} />
      </div>
      <p className="text-xs text-muted-foreground">
        Open interest is what is still outstanding. A call is a right to buy, a put a right to sell. Implied volatility is the yearly swing that option prices assume, read at the strike nearest the price.
        "A year" spreads the gap from the index over twelve months. Source: Deribit, one exchange's public figures, not the whole market. For information only, not a forecast or advice.
      </p>
    </div>
  );
}

/** Deribit's futures and options, on the Bitcoin and Ether pages only. */
export default function CryptoDerivatives({ symbol }: { symbol: string }) {
  const coin = COIN_OF[symbol];
  const { data, isLoading, isError } = useQuery({ queryKey: ["crypto-derivatives", coin], queryFn: () => getCryptoDerivatives(coin), enabled: !!coin, staleTime: 60 * 60_000, retry: 1 });
  if (!coin || (!isLoading && !isError && !data)) return null;
  return (
    <section aria-labelledby="derivatives" className="mt-12 scroll-mt-28">
      <SectionHeading id="derivatives" title="Futures and options" subtitle={`${NAMES[coin]} contracts on the Deribit exchange, once a day.`} />
      <div className="mt-4">{data ? <Report data={data} /> : <ReportNotice loading={isLoading} />}</div>
    </section>
  );
}
