import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { SectionHeading } from "@/components/markets/chart-kit";
import FactsTable, { type FactRow } from "@/components/world/FactsTable";
import { INDIA } from "@/lib/market-reports";
import { getPolicyRates, policyDay, policyPercent, policyRates, type PolicyRate } from "@/lib/policy-rates";
import { signed } from "@/lib/world-instruments";

const DAY = 24 * 60 * 60_000;
const note = "block text-xs font-normal text-muted-foreground";

function toRow(r: PolicyRate): FactRow {
  return {
    key: r.code, marked: r.code === INDIA,
    name: r.href ? <Link to={r.href} className="font-semibold underline-offset-4 hover:text-secondary hover:underline">{r.label}</Link> : r.label,
    cells: [
      <>{policyPercent(r.rate)}<span className={note}>{policyDay(r.date)}</span></>,
      r.changed ? <>{signed(r.changed.size, " pts", 2)}<span className={note}>{policyDay(r.changed.date)}</span></> : "—",
      policyPercent(r.yearAgo),
      policyPercent(r.high),
    ],
    values: [r.rate, r.changed ? Date.parse(r.changed.date) : null, r.yearAgo, r.high],
  };
}

/** The interest rate each central bank sets, for every economy with a recent figure. */
export default function PolicyRates() {
  const { data } = useQuery({ queryKey: ["policy-rates"], queryFn: () => getPolicyRates(), staleTime: DAY });
  const rows = policyRates(data ?? []);
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="policy-rates" className="mt-12 scroll-mt-28">
      <SectionHeading id="policy-rates" title="Central bank policy rates" subtitle="A policy rate is the interest rate a country's central bank sets to steer what borrowing costs. Tap a heading to sort." />
      <div className="mt-4"><FactsTable caption="Central bank policy rates" head="Economy" columns={["Latest rate", "Last change", "A year earlier", "Highest since 2010"]} rows={rows.map(toRow)} /></div>
      <p className="mt-2 text-xs text-muted-foreground">A year earlier is the rate at the end of the same month a year before. A change in points is the new rate less the old one. The US figure is the middle of the Federal Reserve's target range. India's rate is from the Reserve Bank of India.</p>
      <p className="text-xs text-muted-foreground">
        <a href="https://data.bis.org/topics/CBPOL" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-secondary">Source: Bank for International Settlements (BIS), central bank policy rates</a>
      </p>
    </section>
  );
}
