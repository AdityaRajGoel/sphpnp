import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionHeading } from "@/components/markets/chart-kit";
import { mcxName, mcxUnit } from "@/lib/mcx-data";
import { daysBetween, mcxIndexBoard, mcxNextExpiries, mcxSpotBoard } from "@/lib/mcx-options";
import { shortDate } from "@/lib/market-data";
import { signedPercent } from "@/lib/format-market";

const tone = (v: number | null) => (v === null || v === 0 ? "text-muted-foreground" : v > 0 ? "text-gain" : "text-destructive");
const pct = (v: number | null) => (v === null ? "—" : signedPercent(v));
const level = (v: number) => v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const todayIst = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
/** "NA" is MCX's centre for crude oil and natural gas, whose spot is derived rather than polled somewhere. */
const centre = (c: string) => (c === "NA" ? "Derived" : c.charAt(0) + c.slice(1).toLowerCase());
const quoteTime = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/**
 * The MCX iCOMDEX indices, the exchange's spot prices and each commodity's next
 * futures expiry with its delivery (tender) window, all from MCX.
 */
export default function McxSpotIndices() {
  const indices = useQuery({ queryKey: ["mcx-indices"], queryFn: mcxIndexBoard, staleTime: 5 * 60_000, refetchInterval: 5 * 60_000 });
  const spot = useQuery({ queryKey: ["mcx-spot"], queryFn: mcxSpotBoard, staleTime: 5 * 60_000, refetchInterval: 5 * 60_000 });
  const expiries = useQuery({ queryKey: ["mcx-expiries"], queryFn: () => mcxNextExpiries(todayIst()), staleTime: 6 * 3_600_000 });
  const levels = indices.data ?? [];
  const spots = spot.data ?? [];
  const next = expiries.data ?? [];

  if (!indices.isLoading && !spot.isLoading && !expiries.isLoading && levels.length + spots.length + next.length === 0) return null;
  return (
    <section aria-labelledby="mcx-spot" className="mt-10">
      <SectionHeading
        id="mcx-spot"
        title="MCX indices, spot prices and expiries"
        subtitle={levels[0] ? `MCX iCOMDEX as on ${shortDate(levels[0].trade_date)}; spot as polled by MCX; expiry and delivery dates from MCX's contract list.` : "MCX iCOMDEX, spot prices and contract expiries."}
      />
      {indices.isLoading ? <Skeleton className="mt-4 h-24 w-full" /> : levels.length === 0 ? null : (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6" aria-label="MCX iCOMDEX indices">
          {levels.map((i) => (
            <li key={i.code}>
              <Card className="h-full p-3">
                <p className="text-xs font-semibold text-muted-foreground">{i.name.replace(/^MCX iCOMDEX /, "")}</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">{level(i.ltp)}</p>
                <p className={`text-sm font-medium tabular-nums ${tone(i.change_pct)}`}>{pct(i.change_pct)}</p>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="min-w-0 overflow-x-auto p-0">
          <table className="w-full text-sm">
            <caption className="sr-only">MCX spot prices</caption>
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2.5 text-left font-medium">Spot</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Price</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Change</th>
                <th scope="col" className="hidden px-3 py-2.5 text-right font-medium sm:table-cell">Time</th>
              </tr>
            </thead>
            <tbody>
              {spot.isLoading ? <tr><td colSpan={4} className="p-3"><Skeleton className="h-40 w-full" /></td></tr> : spots.length === 0 ? (
                <tr><td colSpan={4} className="p-4 text-center text-muted-foreground">MCX spot prices are not available right now.</td></tr>
              ) : spots.map((s) => (
                <tr key={`${s.symbol}|${s.location}`} className="border-t">
                  <th scope="row" className="px-3 py-2 text-left font-normal">
                    <span className="block font-medium">{mcxName(s.symbol)}</span>
                    <span className="block text-xs text-muted-foreground">{centre(s.location)} · {mcxUnit(s.unit) || s.unit}</span>
                  </th>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums">₹{level(s.price)}</td>
                  <td className={`whitespace-nowrap px-3 py-2 text-right tabular-nums ${tone(s.change_pct)}`}>{pct(s.change_pct)}</td>
                  <td className="hidden whitespace-nowrap px-3 py-2 text-right tabular-nums text-muted-foreground sm:table-cell">{quoteTime(s.quoted_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card className="min-w-0 overflow-x-auto p-0">
          <table className="w-full text-sm">
            <caption className="sr-only">Next futures expiry and delivery window per commodity</caption>
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2.5 text-left font-medium">Next expiry</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Date</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">Days</th>
                <th scope="col" className="hidden px-3 py-2.5 text-right font-medium sm:table-cell">Delivery window</th>
              </tr>
            </thead>
            <tbody>
              {expiries.isLoading ? <tr><td colSpan={4} className="p-3"><Skeleton className="h-40 w-full" /></td></tr> : next.length === 0 ? (
                <tr><td colSpan={4} className="p-4 text-center text-muted-foreground">The contract calendar fills in after MCX's nightly file.</td></tr>
              ) : next.map((e) => (
                <tr key={e.symbol} className="border-t">
                  <th scope="row" className="px-3 py-2 text-left font-medium">{mcxName(e.symbol)}</th>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{shortDate(e.expiry)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-muted-foreground">{daysBetween(todayIst(), e.expiry)}</td>
                  <td className="hidden whitespace-nowrap px-3 py-2 text-right tabular-nums text-muted-foreground sm:table-cell">{e.tender_from && e.tender_to ? `${day(e.tender_from)} – ${day(e.tender_to)}` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </section>
  );
}
