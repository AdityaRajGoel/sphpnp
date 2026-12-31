import { motion } from "motion/react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { revealSection } from "@/lib/motion";
import { fetchStockFilings, sastQuantity, SIDE_LABEL, type StockFilings } from "@/lib/nse-filings";
import { webHref } from "@/lib/stock-disclosures";

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const pct = (v: number | null) => (v === null ? "—" : `${v.toLocaleString("en-IN", { maximumFractionDigits: 2 })}%`);
const STALE_MS = 10 * 60_000;

function Sast({ rows }: { rows: StockFilings["sast"] }) {
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="sast-heading">
      <h2 id="sast-heading" className="mb-4 text-h3">Substantial acquisitions and sales</h2>
      <Card tabIndex={0} className="overflow-x-auto p-0">
        <table className="data-table w-full min-w-[640px] text-sm">
          <caption className="sr-only">Takeover-code Regulation 29 disclosures for this stock</caption>
          <thead><tr className="border-b text-left text-muted-foreground">
            <th scope="col" className="p-3 font-medium">Filed</th><th scope="col" className="p-3 font-medium">Holder</th><th scope="col" className="p-3 font-medium">Action</th>
            <th scope="col" className="p-3 text-right font-medium">Shares</th><th scope="col" className="p-3 text-right font-medium">Holding after</th>
          </tr></thead>
          <tbody>
            {rows.map((f) => {
              const href = webHref(f.attachment_url);
              const qty = sastQuantity(f);
              return (
                <tr key={`${f.application_no}-${f.acquirer_name}`} className="border-b last:border-0">
                  <td className="whitespace-nowrap p-3 text-muted-foreground">{day(f.disclosed_at)}</td>
                  <td className="p-3">{href ? <a href={href} target="_blank" rel="noopener noreferrer" className="hover:underline">{f.acquirer_name}</a> : f.acquirer_name}{f.promoter && <span className="ml-2 text-xs text-muted-foreground">Promoter group</span>}</td>
                  <td className="whitespace-nowrap p-3">{SIDE_LABEL[f.side]}{f.mode ? ` · ${f.mode}` : ""}</td>
                  <td className="p-3 text-right tabular-nums">{qty === null ? "—" : qty.toLocaleString("en-IN")}</td>
                  <td className="p-3 text-right tabular-nums">{pct(f.pct_after)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      <p className="mt-3 text-xs text-muted-foreground">Disclosures under Regulation 29 of SEBI&apos;s takeover code, filed with NSE by anyone whose holding crosses 5% or moves by 2%. Holding is a share of paid-up capital.</p>
      <Link to="/large-holders" className="mt-1 inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4 hover:text-secondary">Every company&apos;s filings</Link>
    </section>
  );
}

function Ratings({ rows }: { rows: StockFilings["ratings"] }) {
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="ratings-heading">
      <h2 id="ratings-heading" className="mb-4 text-h3">Credit ratings</h2>
      <Card className="p-0">
        <ul>
          {rows.map((r) => {
            const href = webHref(r.xbrl_url);
            return (
              <li key={`${r.app_id}-${r.isin}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b p-3 text-sm last:border-0">
                <span>
                  <strong className="font-semibold">{r.rating}</strong>
                  {r.outlook && <span className="text-muted-foreground"> · {r.outlook} outlook</span>}
                  <span className="text-muted-foreground"> · {r.action}{r.prev_rating && r.prev_rating !== r.rating ? ` (was ${r.prev_rating})` : ""}</span>
                </span>
                <span className="text-xs text-muted-foreground">
                  {r.agency ?? "Agency not stated"} · {day(r.rating_date)}{href && <> · <a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">filing</a></>}
                </span>
              </li>
            );
          })}
        </ul>
      </Card>
      <p className="mt-3 text-xs text-muted-foreground">Ratings of the company&apos;s debt instruments as disclosed to NSE by the company. A rating is the agency&apos;s opinion, not ours.</p>
      <Link to="/credit-ratings" className="mt-1 inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4 hover:text-secondary">Every company&apos;s ratings</Link>
    </section>
  );
}

/** Exchange filings the company made against its own symbol: Reg 29 holdings, credit ratings. Announcements live in the News and filings timeline. */
export default function StockExchangeFilings({ symbol }: { symbol: string }) {
  const { data } = useQuery({ queryKey: ["stock-filings", symbol], queryFn: () => fetchStockFilings(symbol), staleTime: STALE_MS });
  if (!data || (data.sast.length === 0 && data.ratings.length === 0)) return null;
  return (
    <motion.div {...revealSection} className="space-y-10">
      <Sast rows={data.sast} />
      <Ratings rows={data.ratings} />
    </motion.div>
  );
}
