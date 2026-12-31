import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { loadStockLending } from "@/lib/borrowing";
import { shareCount, shortDate } from "@/lib/market-data";
import { isPrerender } from "@/lib/prerender";

/** Shares of this stock lent through the exchange on the last day any were, and what the borrower paid. */
export default function ShareLending({ symbol }: { symbol: string }) {
  const { data } = useQuery({ queryKey: ["share-lending", symbol], queryFn: () => loadStockLending(symbol), staleTime: 60 * 60_000, enabled: !isPrerender() });
  if (!data) return null;
  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <h2 className="text-h3">Shares lent out</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Holders can lend shares through the exchange for a fee. A borrower returns them on a set day, often after selling them in between.
      </p>
      <table className="mt-3 w-full text-sm tabular-nums">
        <caption className="sr-only">{symbol} shares lent on {shortDate(data.as_of)}, by the day they go back</caption>
        <thead><tr className="border-b text-xs text-muted-foreground">
          <th scope="col" className="py-2 text-left font-medium">Go back on</th>
          <th scope="col" className="py-2 text-right font-medium">Shares</th>
          <th scope="col" className="py-2 text-right font-medium">Average fee a share</th>
        </tr></thead>
        <tbody>
          {data.rows.map((r) => (
            <tr key={r.returns_on} className="border-b last:border-0">
              <th scope="row" className="py-2 text-left font-normal">{shortDate(r.returns_on)}</th>
              <td className="py-2 text-right">{shareCount(r.shares)}</td>
              <td className="py-2 text-right">₹{r.fee.toFixed(2)}{r.feePct !== null && <span className="block text-xs text-muted-foreground">{r.feePct.toFixed(2)}% of the price</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-muted-foreground">
        NSE&apos;s lending and borrowing file for {shortDate(data.as_of)}, the last day any were lent.{" "}
        <Link to="/markets/borrowing#lent" className="underline underline-offset-4 hover:text-secondary">See every stock</Link>
      </p>
    </Card>
  );
}
