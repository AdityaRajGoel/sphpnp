import { useId, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import EconomyShell, { type FaqEntry } from "@/components/economy/EconomyShell";
import TrendChart from "@/components/economy/TrendChart";
import { DataCard, Figure, Loaded, Section, monthLabel, pct, shortDate } from "@/components/economy/parts";
import { Segment, segmentTrack } from "@/components/ui/segmented";
import { CHART } from "@/components/markets/chart-kit";
import { globalHistory, istToday } from "@/lib/market-data";
import {
  currentPolicy, miborHistory, policyRates, referenceRates, repoChange, tbillCurves, latestMove,
  type PolicyRate, type ReferenceRate,
} from "@/lib/economy";
import { isPrerender } from "@/lib/prerender";
import { Term } from "@/components/ui/term";

const STALE_MS = 60 * 60_000;
const YEAR_MS = 365 * 86_400_000;
const MIBOR_DAYS = 100;
const sinceIso = (ms: number) => new Date(Date.now() - ms).toISOString().slice(0, 10);

const CURRENCIES: { id: ReferenceRate["currency"]; label: string; unit: string }[] = [
  { id: "USD", label: "US dollar", unit: "1 USD" },
  { id: "EUR", label: "Euro", unit: "1 EUR" },
  { id: "GBP", label: "Pound sterling", unit: "1 GBP" },
  { id: "JPY", label: "Japanese yen", unit: "100 JPY" },
];

const FAQ_ITEMS: FaqEntry[] = [
  { q: "What is the repo rate?", a: "The rate at which the Reserve Bank of India lends to banks against government securities. The Monetary Policy Committee sets it at its meetings, six times a year. The standing deposit facility rate sits 0.25 percentage points below it, and the marginal standing facility rate and Bank Rate 0.25 points above." },
  { q: "What are the INR reference rates?", a: "The rupee's rate against the US dollar, euro, pound and yen, fixed each day by FBIL, the Financial Benchmarks India Limited, and published by the RBI. The yen is quoted per 100 yen." },
  { q: "How often do the policy rates change?", a: "At the Monetary Policy Committee's six scheduled meetings a year, and only when it decides to. The cash reserve ratio can also change between meetings, in announced steps. The table lists every meeting, including those where rates were held." },
  { q: "What is MIBOR?", a: "The Mumbai Interbank Outright Rate, the rate at which banks lend to each other, fixed daily by FBIL. Overnight MIBOR is the benchmark for the shortest loans; term MIBOR covers one and three months." },
  { q: "Is this investment advice?", a: "No. The page reports published rates. It does not say what a rate means for any investment." },
];

const decisionLabel = (d: PolicyRate["decision"], change: number) =>
  d === "hold" || change === 0 ? "Held" : `${d === "hike" ? "Raised" : "Cut"} by ${Math.abs(change * 100).toFixed(0)} bps`;

function PolicySection({ live }: { live: boolean }) {
  const q = useQuery({ queryKey: ["rbi-policy-rates"], queryFn: policyRates, staleTime: STALE_MS, enabled: live });
  const rows = useMemo(() => q.data ?? [], [q.data]);
  const policy = currentPolicy(rows);
  const steps = useMemo(() => {
    const points = rows.map((r) => ({ x: r.effective_date, repo: r.repo_rate, sdf: r.sdf_rate, msf: r.msf_rate, crr: r.crr }));
    const last = points[points.length - 1];
    return last ? [...points, { ...last, x: istToday() }] : points;
  }, [rows]);
  const decisions = useMemo(() => rows.map((r, i) => ({ r, change: repoChange(rows, i) })).filter((d) => d.r.event === "mpc").reverse(), [rows]);
  const lastMeeting = decisions[0]?.r;
  return (
    <Section id="policy" title="Policy rates" subtitle="Set by the RBI's Monetary Policy Committee; the table lists every meeting since February 2023.">
      <Loaded live={live} query={q} empty={!policy} emptyText="Policy rates are not loaded yet." height="h-32">
        {policy && (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
              <Figure label={<Term id="repo">Policy repo rate</Term>} value={pct(policy.repo_rate)} />
              <Figure label={<Term id="sdf">Standing deposit facility</Term>} value={pct(policy.sdf_rate)} />
              <Figure label={<Term id="msf">Marginal standing facility</Term>} value={pct(policy.msf_rate)} />
              <Figure label="Bank Rate" value={pct(policy.bank_rate)} />
              <Figure label={<Term id="crr">Cash reserve ratio</Term>} value={pct(policy.crr)} />
              <Figure label={<Term id="slr">Statutory liquidity ratio</Term>} value={pct(policy.slr)} />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Source: Reserve Bank of India. In force since {shortDate(policy.effective_date)}{lastMeeting?.stance ? `; the Committee's stance is ${lastMeeting.stance}` : ""}.
            </p>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <DataCard title="Repo rate and the corridor" measure="Per cent; the rate in force from each date" source="Reserve Bank of India" asOf={shortDate(policy.effective_date)}>
                <TrendChart kind="step" label="RBI repo, standing deposit and marginal standing facility rates since 2023" data={steps}
                  series={[{ key: "msf", name: "MSF", color: CHART.series[1] }, { key: "repo", name: "Repo", color: CHART.primary }, { key: "sdf", name: "SDF", color: CHART.series[3] }]}
                  formatX={monthLabel} formatY={(v) => `${v.toFixed(2)}%`} domain={["dataMin", "dataMax"]} />
              </DataCard>
              <DataCard title="Cash reserve ratio" measure="Per cent of deposits banks hold with the RBI" source="Reserve Bank of India" asOf={shortDate(policy.effective_date)}>
                <TrendChart kind="step" label="RBI cash reserve ratio since 2023" data={steps} series={[{ key: "crr", name: "CRR", color: CHART.primary }]}
                  formatX={monthLabel} formatY={(v) => `${v.toFixed(2)}%`} domain={["dataMin", "dataMax"]} />
              </DataCard>
            </div>
            <div className="mt-4 overflow-x-auto rounded-lg bg-card">
              <table className="w-full min-w-[34rem] text-sm tabular-nums">
                <caption className="p-4 pb-2 text-left font-heading text-base font-semibold">Monetary Policy Committee decisions</caption>
                <thead><tr className="bg-muted text-xs text-muted-foreground">
                  <th scope="col" className="px-3 py-2 text-left font-medium">Decision date</th>
                  <th scope="col" className="px-3 py-2 text-left font-medium">Meeting</th>
                  <th scope="col" className="px-3 py-2 text-left font-medium">Decision</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium"><Term id="repo">Repo rate</Term></th>
                  <th scope="col" className="px-3 py-2 text-left font-medium">Stance</th>
                </tr></thead>
                <tbody>
                  {decisions.map(({ r, change }) => (
                    <tr key={r.effective_date} className="border-t">
                      <th scope="row" className="whitespace-nowrap px-3 py-2 text-left font-normal">
                        <a href={r.source_url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-secondary">{shortDate(r.effective_date)}</a>
                      </th>
                      <td className="px-3 py-2 text-muted-foreground">{r.mpc_meeting}</td>
                      <td className="px-3 py-2">{decisionLabel(r.decision, change)}</td>
                      <td className="px-3 py-2 text-right">{pct(r.repo_rate)}</td>
                      <td className="px-3 py-2 capitalize text-muted-foreground">{r.stance ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Loaded>
    </Section>
  );
}

function CurrencySection({ live }: { live: boolean }) {
  const [currency, setCurrency] = useState<ReferenceRate["currency"]>("USD");
  const group = useId();
  const q = useQuery({ queryKey: ["rbi-reference-rates", "1y"], queryFn: () => referenceRates(sinceIso(YEAR_MS)), staleTime: STALE_MS, enabled: live });
  const rows = useMemo(() => q.data ?? [], [q.data]);
  const series = useMemo(() => rows.filter((r) => r.currency === currency).map((r) => ({ x: r.rate_date, rate: r.rate })), [rows, currency]);
  const unit = CURRENCIES.find((c) => c.id === currency)!;
  const newest = rows.length ? rows[rows.length - 1].rate_date : null;
  return (
    <Section id="currency" title="Rupee reference rates" subtitle="FBIL reference rate, published by RBI: rupees per unit of foreign currency, each business day.">
      <Loaded live={live} query={q} empty={rows.length === 0} emptyText="Reference rates appear after the first collection from the RBI." height="h-64">
        <div className="overflow-x-auto rounded-lg bg-card">
          <table className="w-full min-w-[28rem] text-sm tabular-nums">
            <caption className="sr-only">Latest INR reference rates</caption>
            <thead><tr className="bg-muted text-xs text-muted-foreground">
              <th scope="col" className="px-3 py-2 text-left font-medium">Currency</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">₹ per unit</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Previous day</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Change</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Date</th>
            </tr></thead>
            <tbody>
              {CURRENCIES.map((c) => {
                const m = latestMove(rows, c.id);
                return (
                  <tr key={c.id} className="border-t">
                    <th scope="row" className="px-3 py-2 text-left font-normal">{c.label} <span className="text-muted-foreground">({c.unit})</span></th>
                    <td className="px-3 py-2 text-right font-medium">{m ? m.latest.rate.toFixed(4) : "—"}</td>
                    <td className="px-3 py-2 text-right text-muted-foreground">{m?.previous ? m.previous.rate.toFixed(4) : "—"}</td>
                    <td className="px-3 py-2 text-right">{m?.changePct === null || !m ? "—" : `${m.changePct > 0 ? "+" : m.changePct < 0 ? "−" : ""}${Math.abs(m.changePct).toFixed(2)}%`}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right text-muted-foreground">{m ? shortDate(m.latest.rate_date) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-4">
          <DataCard title={`${unit.label}: rupees per ${unit.unit}`} measure="Daily, last 12 months" source="FBIL reference rate, published by the Reserve Bank of India" asOf={newest ? shortDate(newest) : null}>
            <div role="group" aria-label="Currency" className={`${segmentTrack} mb-3`}>
              {CURRENCIES.map((c) => <Segment key={c.id} group={group} selected={currency === c.id} aria-pressed={currency === c.id} onClick={() => setCurrency(c.id)}>{c.id}</Segment>)}
            </div>
            <TrendChart kind="line" label={`${unit.label} reference rate in rupees, last 12 months`} data={series} series={[{ key: "rate", name: `₹ per ${unit.unit}`, color: CHART.primary }]} formatX={monthLabel} formatY={(v) => v.toFixed(2)} domain={["auto", "auto"]} />
          </DataCard>
        </div>
      </Loaded>
    </Section>
  );
}

function MoneyMarketSection({ live }: { live: boolean }) {
  const tbill = useQuery({ queryKey: ["fbil-tbill"], queryFn: tbillCurves, staleTime: STALE_MS, enabled: live });
  const mibor = useQuery({ queryKey: ["fbil-mibor"], queryFn: () => miborHistory(sinceIso(MIBOR_DAYS * 86_400_000)), staleTime: STALE_MS, enabled: live });
  const curve = useMemo(() => {
    const prev = new Map((tbill.data?.previous ?? []).map((p) => [p.tenor, p.rate]));
    return (tbill.data?.latest ?? []).map((p) => ({ x: p.tenor, latest: p.rate, previous: prev.get(p.tenor) ?? null }));
  }, [tbill.data]);
  const miborRows = useMemo(() => {
    const byDate = new Map<string, Record<string, string | number>>();
    for (const m of mibor.data ?? []) byDate.set(m.rate_date, { ...(byDate.get(m.rate_date) ?? { x: m.rate_date }), [m.benchmark]: m.rate });
    return [...byDate.values()] as ({ x: string } & Record<string, number | string>)[];
  }, [mibor.data]);
  const curveDate = tbill.data?.latest[0]?.as_of;
  const miborDate = miborRows.length ? miborRows[miborRows.length - 1].x : null;
  return (
    <Section id="money-market" title="Treasury bills and MIBOR" subtitle="Short-term rates fixed by FBIL.">
      <div className="grid gap-4 lg:grid-cols-2">
        <DataCard title={<Term id="tbill">Treasury bill curve</Term>} measure="Yield by tenor, per cent" source="FBIL" asOf={curveDate ? shortDate(curveDate) : null}>
          <Loaded live={live} query={tbill} empty={curve.length === 0} emptyText="The T-bill curve appears after the first collection from FBIL.">
            <TrendChart kind="line" label="Treasury bill yield by tenor, latest and previous day" data={curve}
              series={[{ key: "latest", name: "Latest", color: CHART.primary }, ...(tbill.data?.previous.length ? [{ key: "previous", name: "Previous day", color: CHART.series[1] }] : [])]}
              formatX={(x) => x.replace(" Months", "M").replace(" Month", "M").replace(" Days", "D")} formatY={(v) => `${v.toFixed(1)}%`} domain={["auto", "auto"]} />
          </Loaded>
        </DataCard>
        <DataCard title={<Term id="mibor">MIBOR</Term>} measure="Per cent, last 100 days" source="FBIL" asOf={miborDate ? shortDate(miborDate) : null}>
          <Loaded live={live} query={mibor} empty={miborRows.length === 0} emptyText="MIBOR appears after the first collection from FBIL.">
            <TrendChart kind="line" label="Overnight, 1-month and 3-month MIBOR" data={miborRows}
              series={[{ key: "overnight", name: "Overnight", color: CHART.primary }, { key: "1m", name: "1 month", color: CHART.series[1] }, { key: "3m", name: "3 months", color: CHART.series[3] }]}
              formatX={monthLabel} formatY={(v) => `${v.toFixed(1)}%`} domain={["auto", "auto"]} />
          </Loaded>
        </DataCard>
      </div>
    </Section>
  );
}

function UsYieldSection({ live }: { live: boolean }) {
  const since = sinceIso(YEAR_MS);
  const ten = useQuery({ queryKey: ["global-history", "US10Y.YIELD", since], queryFn: () => globalHistory("US10Y.YIELD", since), staleTime: STALE_MS, enabled: live });
  const two = useQuery({ queryKey: ["global-history", "US2Y.YIELD", since], queryFn: () => globalHistory("US2Y.YIELD", since), staleTime: STALE_MS, enabled: live });
  const rows = useMemo(() => {
    const byDate = new Map<string, Record<string, string | number>>();
    for (const [key, bars] of [["ten", ten.data ?? []], ["two", two.data ?? []]] as const)
      for (const b of bars) byDate.set(b.trade_date, { ...(byDate.get(b.trade_date) ?? { x: b.trade_date }), [key]: Number(b.close) });
    return [...byDate.values()].sort((a, b) => String(a.x).localeCompare(String(b.x))) as ({ x: string } & Record<string, number | string>)[];
  }, [ten.data, two.data]);
  const last = rows[rows.length - 1];
  return (
    <Section id="us-yields" title="US Treasury yields" subtitle="The dollar rates the rupee and foreign flows are read against.">
      <DataCard title="US 10-year and 2-year yields" measure="Per cent, last 12 months" source="Yahoo Finance and US Federal Reserve data via FRED" asOf={last ? shortDate(String(last.x)) : null}>
        <Loaded live={live} query={{ isPending: ten.isPending || two.isPending, isError: ten.isError && two.isError }} empty={rows.length === 0} emptyText="US yields appear after the first global-markets collection.">
          <TrendChart kind="line" label="US 10-year and 2-year Treasury yields, last 12 months" data={rows}
            series={[{ key: "ten", name: "10-year", color: CHART.primary }, { key: "two", name: "2-year", color: CHART.series[1] }]}
            formatX={monthLabel} formatY={(v) => `${v.toFixed(1)}%`} domain={["auto", "auto"]} />
        </Loaded>
      </DataCard>
    </Section>
  );
}

/** /economy/rates: RBI policy rates and MPC dates, rupee reference rates, T-bill curve, MIBOR and US yields. */
export default function EconomyRatesPage() {
  const live = !isPrerender();
  return (
    <EconomyShell
      seoTitle="RBI Repo Rate, INR Reference Rates and Yields"
      seoDescription="The RBI repo rate and every MPC decision since 2023, CRR and SLR, the daily INR reference rates for USD, EUR, GBP and JPY, T-bill yields, MIBOR and US Treasury yields."
      title="Rates and currency"
      description="The RBI's policy rates and every Monetary Policy Committee decision, the daily rupee reference rates, short-term money market rates, and US Treasury yields."
      crumbs={[{ name: "Home", url: "/" }, { name: "Economy", url: "/economy" }, { name: "Rates and currency" }]}
      faq={FAQ_ITEMS}
      faqTitle="Rates and currency: common questions"
      dataset={{ name: "RBI policy rates and INR reference rates", description: "RBI policy rates by Monetary Policy Committee decision, FBIL INR reference rates, T-bill yields and MIBOR.", url: "https://www.sphpnp.com/economy/rates", isBasedOn: ["https://www.rbi.org.in", "https://www.fbil.org.in"] }}
    >
      <PolicySection live={live} />
      <CurrencySection live={live} />
      <MoneyMarketSection live={live} />
      <UsYieldSection live={live} />
    </EconomyShell>
  );
}
