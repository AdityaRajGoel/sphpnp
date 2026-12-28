import { useQuery } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { CHART, SectionHeading, axisTick, tooltipStyle } from "@/components/markets/chart-kit";
import { croreCount, loadDematAccounts, loadMfTotals, loadSip, monthLabel, monthTick } from "@/lib/monthly-datasets";

const STALE_MS = 6 * 60 * 60_000;
const lakh = (v: number) => `${v.toLocaleString("en-IN", { maximumFractionDigits: 1 })} lakh`;

/**
 * How many people are in the market: mutual fund folios (AMFI, 24 months), SIP
 * accounts (AMFI, this financial year) and CDSL demat accounts. CDSL publishes
 * only its latest figure, so that tile's history builds month by month from the
 * first load; NSDL's depository site is unreachable from our servers.
 */
export default function MarketParticipation() {
  const totals = useQuery({ queryKey: ["amfi-totals"], queryFn: loadMfTotals, staleTime: STALE_MS });
  const sip = useQuery({ queryKey: ["amfi-sip"], queryFn: loadSip, staleTime: STALE_MS });
  const demat = useQuery({ queryKey: ["demat-accounts"], queryFn: loadDematAccounts, staleTime: STALE_MS });

  const folios = (totals.data ?? []).filter((t) => t.category === "Grand Total" && t.folios !== null).map((t) => ({ month: t.month, folios: t.folios as number }));
  const sipAccounts = (sip.data ?? []).filter((r) => r.outstanding_accounts_lakh !== null);
  const sipLatest = sipAccounts[sipAccounts.length - 1];
  const cdsl = (demat.data ?? []).filter((d) => d.depository === "CDSL");
  const cdslLatest = cdsl[cdsl.length - 1];
  const folioLatest = folios[folios.length - 1];
  if (!folioLatest && !sipLatest && !cdslLatest) return null;

  return (
    <section aria-labelledby="participation" className="mt-12">
      <SectionHeading id="participation" title="Market participation" subtitle="Investor counts from AMFI and the depositories. Folios and accounts are not unique people." />
      <div className="mt-4 grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card className="min-w-0 p-4">
          <h3 className="font-semibold">Mutual fund folios</h3>
          <p className="mb-3 text-xs text-muted-foreground">Crore folios across all schemes at month-end, AMFI.</p>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={folios} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={CHART.grid} vertical={false} />
              <XAxis dataKey="month" tick={axisTick} tickLine={false} axisLine={false} minTickGap={20} tickFormatter={monthTick} />
              <YAxis tick={axisTick} tickLine={false} axisLine={false} width={40} domain={["auto", "auto"]} tickFormatter={(v: number) => (v / 10_000_000).toFixed(0)} />
              <Tooltip {...tooltipStyle} labelFormatter={monthLabel} formatter={(v: unknown) => [typeof v === "number" ? croreCount(v) : "—", "Folios"]} />
              <Line type="monotone" dataKey="folios" stroke={CHART.primary} strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
        <dl className="grid content-start gap-4">
          {cdslLatest && (
            <Card className="p-4">
              <dt className="text-xs text-muted-foreground">CDSL demat accounts</dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums">{croreCount(cdslLatest.accounts)}</dd>
              <dd className="text-xs text-muted-foreground">As of {new Date(`${cdslLatest.as_of}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}, excluding closed accounts{cdsl.length > 1 ? `. Up ${croreCount(cdslLatest.accounts - cdsl[cdsl.length - 2].accounts)} on ${monthLabel(cdsl[cdsl.length - 2].as_of)}.` : "."}</dd>
            </Card>
          )}
          {sipLatest && (
            <Card className="p-4">
              <dt className="text-xs text-muted-foreground">Outstanding SIP accounts</dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums">{lakh(sipLatest.outstanding_accounts_lakh!)}</dd>
              <dd className="text-xs text-muted-foreground">{monthLabel(sipLatest.month)}, AMFI{sipLatest.contributing_accounts_lakh !== null ? `. ${lakh(sipLatest.contributing_accounts_lakh)} contributed that month.` : "."}</dd>
            </Card>
          )}
        </dl>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Sources: AMFI, CDSL (cdslindia.com). NSDL's own demat count is not shown: its site did not respond from our servers.</p>
    </section>
  );
}
