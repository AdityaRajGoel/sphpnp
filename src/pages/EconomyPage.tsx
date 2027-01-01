import { fpiFlowSentence } from "@/lib/format-market";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import EconomyShell, { type FaqEntry } from "@/components/economy/EconomyShell";
import TrendChart from "@/components/economy/TrendChart";
import MonthlyEconomy from "@/components/world/MonthlyEconomy";
import { DataCard, Figure, Loaded, Section, monthLabel, monthYear, pct, shortDate } from "@/components/economy/parts";
import { CHART } from "@/components/markets/chart-kit";
import { crore, fpiDaily, fpiEquityNet, macroSeries, type MacroPoint } from "@/lib/market-data";
import { SOURCE_LABEL, currentPolicy, policyRates, regulatoryUpdates, worldBankIndia, type WorldBankPoint } from "@/lib/economy";
import { getReport, monthName, quarterName } from "@/lib/market-reports";
import { isPrerender } from "@/lib/prerender";
import { stripTags } from "../../supabase/functions/_shared/html-entities";

const STALE_MS = 60 * 60_000;
const MONTHS_SHOWN = 36;
const FLOW_DAYS = 30;
const LATEST_UPDATES = 5;
const WB = { cpi: "FP.CPI.TOTL.ZG", growth: "NY.GDP.MKTP.KD.ZG" } as const;

const FAQ_ITEMS: FaqEntry[] = [
  { q: "Where do these figures come from?", a: "Retail (CPI), wholesale (WPI) and industrial output (IIP) come from MoSPI's data service, as do quarterly GDP and the monthly unemployment rate. Annual GDP growth is the World Bank's series for India. Policy rates are from the Reserve Bank of India's Monetary Policy Committee resolutions, and foreign flows are NSDL's FPI reports. The leading indicator and house prices are the OECD's. Each chart names its source and the month it runs to." },
  { q: "How often is GDP published?", a: "Every quarter, about two months after it ends. The growth page shows each quarter by industry and by kind of spending." },
  { q: "Why does the latest inflation figure lag the calendar?", a: "MoSPI publishes CPI around the 12th of the following month and IIP about six weeks after the month ends. The newest month is the latest MoSPI has released, not the current month." },
  { q: "What does year-on-year change mean?", a: "The index for a month compared with the same month a year earlier. It removes seasonal swings, so a month is read against the same month of the previous year." },
  { q: "Is this investment advice?", a: "No. The page reports published statistics. It does not say whether a figure is good or bad for any investment." },
];

const byPeriod = (points: MacroPoint[], series: string) =>
  points.filter((p) => p.series === series && p.change_pct !== null).slice(-MONTHS_SHOWN)
    .map((p) => ({ x: p.period, change: p.change_pct as number }));
const worldBank = (rows: WorldBankPoint[], code: string) => rows.filter((r) => r.indicator_code === code).map((r) => ({ x: String(r.year), value: r.value }));

function MonthlyCard({ title, measure, series, points, live, pending, isError }: { title: string; measure: string; series: string; points: MacroPoint[]; live: boolean; pending: boolean; isError: boolean }) {
  const data = useMemo(() => byPeriod(points, series), [points, series]);
  const last = data[data.length - 1];
  return (
    <DataCard title={title} measure={measure} source="MoSPI" asOf={monthYear(last?.x)}>
      <Loaded live={live} query={{ isPending: pending, isError }} empty={data.length < 2} emptyText="Collected monthly from MoSPI; the chart appears once two months are stored.">
        <p className="mb-2 font-heading text-2xl font-semibold tabular-nums">{pct(last?.change)}</p>
        <TrendChart kind="line" label={`${title}, year-on-year change, last ${data.length} months`} data={data} series={[{ key: "change", name: title, color: CHART.primary }]} formatX={monthLabel} formatY={(v) => `${v}%`} height={180} zeroLine />
      </Loaded>
    </DataCard>
  );
}

/** /economy: inflation, industry, growth, rates, foreign flows and regulatory updates in one place. */
export default function EconomyPage() {
  const live = !isPrerender();
  const macro = useQuery({ queryKey: ["macro-monthly"], queryFn: macroSeries, staleTime: STALE_MS, enabled: live });
  const wb = useQuery({ queryKey: ["world-bank-india"], queryFn: worldBankIndia, staleTime: STALE_MS, enabled: live });
  const rates = useQuery({ queryKey: ["rbi-policy-rates"], queryFn: policyRates, staleTime: STALE_MS, enabled: live });
  const fpi = useQuery({ queryKey: ["fpi-daily", 45], queryFn: () => fpiDaily(45), staleTime: 10 * 60_000, enabled: live });
  const updates = useQuery({ queryKey: ["regulatory-updates", "all", "", 0, LATEST_UPDATES], queryFn: () => regulatoryUpdates({ size: LATEST_UPDATES }), staleTime: 10 * 60_000, enabled: live });

  const gdp = useQuery({ queryKey: ["market-report", "india-growth"], queryFn: () => getReport("india-growth"), staleTime: STALE_MS, enabled: live });
  const jobs = useQuery({ queryKey: ["market-report", "india-jobs"], queryFn: () => getReport("india-jobs"), staleTime: STALE_MS, enabled: live });

  const points = macro.data ?? [];
  const quarters = (gdp.data?.quarters ?? []).flatMap((q) => (q.real === null ? [] : [{ x: q.period, real: q.real }]));
  const growth = useMemo(() => worldBank(wb.data ?? [], WB.growth), [wb.data]);
  const annualCpi = useMemo(() => worldBank(wb.data ?? [], WB.cpi), [wb.data]);
  const policy = currentPolicy(rates.data ?? []);
  const flows = useMemo(() => fpiEquityNet(fpi.data ?? []).slice(-FLOW_DAYS), [fpi.data]);
  const flowTotal = flows.reduce((sum, f) => sum + f.net_cr, 0);
  const crumbs = [{ name: "Home", url: "/" }, { name: "Economy" }];

  return (
    <EconomyShell
      seoTitle="India Economy: Inflation, GDP, IIP and RBI Rates"
      seoDescription="India's economy in one place: inflation, industrial output, GDP growth, unemployment, RBI policy rates and foreign investor flows, with sources and dates."
      title="India's economy, in the published numbers"
      description="Growth, inflation, industry and jobs from MoSPI and the World Bank, RBI rates and foreign flows. Every chart names its source and date."
      crumbs={crumbs}
      faq={FAQ_ITEMS}
      faqTitle="India economy data: common questions"
      dataset={{ name: "India economy indicators", description: "Monthly CPI, WPI and IIP from MoSPI, annual GDP growth from the World Bank, RBI policy rates and NSDL FPI flows.", url: "https://www.sphpnp.com/economy", isBasedOn: ["https://www.mospi.gov.in", "https://data.worldbank.org/country/india", "https://www.rbi.org.in"] }}
    >
      <Section id="inflation" title="Inflation" subtitle="Year-on-year change in retail and wholesale prices, last three years." link={{ to: "/economy/inflation", label: "By item and state" }}>
        <div className="grid gap-4 md:grid-cols-2">
          <MonthlyCard title="Retail inflation (CPI, combined)" measure="Year-on-year change in the consumer price index" series="CPI (Combined)" points={points} live={live} pending={macro.isPending} isError={macro.isError} />
          <MonthlyCard title="Wholesale inflation (WPI, all commodities)" measure="Year-on-year change in the wholesale price index" series="WPI (All commodities)" points={points} live={live} pending={macro.isPending} isError={macro.isError} />
        </div>
      </Section>

      <Section id="industry" title="Industry" subtitle="Growth in the index of industrial production against the same month a year earlier." link={{ to: "/economy/industry", label: "By industry" }}>
        <MonthlyCard title="Industrial output (IIP, general)" measure="Year-on-year growth in industrial production" series="IIP (General)" points={points} live={live} pending={macro.isPending} isError={macro.isError} />
      </Section>

      <Section id="growth" title="Growth" subtitle="After removing price rises: each quarter from the statistics ministry, each year from the World Bank." link={{ to: "/economy/growth", label: "Quarter by quarter" }}>
        <div className="grid gap-4 md:grid-cols-2">
          <DataCard title="GDP growth by quarter" measure="Per cent, against the same quarter a year earlier" source="MoSPI" asOf={quarters.length ? quarterName(quarters[quarters.length - 1].x) : null} className="md:col-span-2">
            <Loaded live={live} query={gdp} empty={quarters.length === 0} emptyText="Quarterly growth appears after the first collection.">
              <p className="mb-2 font-heading text-2xl font-semibold tabular-nums">{pct(quarters[quarters.length - 1]?.real, 1)}</p>
              <TrendChart kind="bar" label="India GDP growth by quarter" data={quarters} series={[{ key: "real", name: "GDP growth", color: CHART.primary }]} formatX={quarterName} formatY={(v) => `${v}%`} height={180} zeroLine />
            </Loaded>
          </DataCard>
          <DataCard title="Real GDP growth" measure="Annual, per cent" source="World Bank" asOf={growth.length ? growth[growth.length - 1].x : null}>
            <Loaded live={live} query={wb} empty={growth.length === 0} emptyText="Annual GDP growth appears after the first World Bank collection.">
              <TrendChart kind="bar" label="India real GDP growth by year" data={growth} series={[{ key: "value", name: "GDP growth", color: CHART.primary }]} formatX={(x) => x} formatY={(v) => `${v}%`} height={180} zeroLine />
            </Loaded>
          </DataCard>
          <DataCard title="Consumer price inflation, annual average" measure="Per cent, by calendar year" source="World Bank" asOf={annualCpi.length ? annualCpi[annualCpi.length - 1].x : null}>
            <Loaded live={live} query={wb} empty={annualCpi.length === 0} emptyText="Annual inflation appears after the first World Bank collection.">
              <TrendChart kind="bar" label="India consumer price inflation by year" data={annualCpi} series={[{ key: "value", name: "Inflation", color: CHART.primary }]} formatX={(x) => x} formatY={(v) => `${v}%`} height={180} zeroLine />
            </Loaded>
          </DataCard>
        </div>
      </Section>

      {live && <MonthlyEconomy code="IND" place="India" />}

      <Section id="jobs" title="Jobs" subtitle="People aged 15 and over who want work and have none, from the ministry's monthly survey." link={{ to: "/economy/jobs", label: "By state and age" }}>
        <DataCard title="Unemployment" measure="Share of those working or looking for work" source="MoSPI" asOf={jobs.data ? monthName(jobs.data.period) : null}>
          <Loaded live={live} query={jobs} empty={!jobs.data} emptyText="Unemployment appears after the first collection.">
            <p className="mb-2 font-heading text-2xl font-semibold tabular-nums">{pct(jobs.data?.unemployment.at(-1)?.all, 1)}</p>
            <TrendChart label="Unemployment in India by month" data={(jobs.data?.unemployment ?? []).map((m) => ({ x: m.period, all: m.all }))} series={[{ key: "all", name: "Unemployment" }]} formatX={monthName} formatY={(v) => pct(v, 1)} domain={["auto", "auto"]} height={180} />
          </Loaded>
        </DataCard>
      </Section>

      <Section id="rates" title="Money and rates" subtitle="Where the RBI's policy rates stand." link={{ to: "/economy/rates", label: "Rates and currency" }}>
        <Loaded live={live} query={rates} empty={!policy} emptyText="Policy rates are not loaded yet." height="h-24">
          {policy && (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Figure label="Policy repo rate" value={pct(policy.repo_rate)} />
                <Figure label="Standing deposit facility" value={pct(policy.sdf_rate)} />
                <Figure label="Marginal standing facility" value={pct(policy.msf_rate)} />
                <Figure label="Cash reserve ratio" value={pct(policy.crr)} />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Source: Reserve Bank of India, in force since {shortDate(policy.effective_date)}.</p>
            </>
          )}
        </Loaded>
      </Section>

      <Section id="flows" title="Foreign flows" subtitle={`Net equity bought or sold by foreign portfolio investors, last ${FLOW_DAYS} sessions.`} link={{ to: "/fii-dii-data", label: "FII and DII data" }}>
        <DataCard title="FPI net equity" measure="₹ crore a day, NSDL" source="NSDL" asOf={flows.length ? shortDate(flows[flows.length - 1].date) : null}>
          <Loaded live={live} query={fpi} empty={flows.length === 0} emptyText="FPI flows appear after the first daily collection from NSDL.">
            <p className="mb-2 text-sm text-muted-foreground">{fpiFlowSentence(flowTotal)}</p>
            <TrendChart kind="bar" label="Daily FPI net equity flow in rupees crore" data={flows.map((f) => ({ x: f.date, net: f.net_cr }))} series={[{ key: "net", name: "Net equity (₹ cr)", color: CHART.primary }]} formatX={(x) => shortDate(x).replace(/ \d{4}$/, "")} formatY={(v) => v.toLocaleString("en-IN")} height={180} zeroLine />
          </Loaded>
        </DataCard>
      </Section>

      <Section id="regulatory" title="Regulatory updates" subtitle="The latest from the RBI, SEBI and NSE." link={{ to: "/regulatory-updates", label: "All updates" }}>
        <Loaded live={live} query={updates} empty={(updates.data?.rows.length ?? 0) === 0} emptyText="Updates appear after the first collection." height="h-40">
          <ul className="divide-y divide-border/60 rounded-lg bg-card">
            {updates.data?.rows.map((u) => (
              <li key={`${u.source}${u.url}`} className="px-4 py-3">
                <a href={u.url} target="_blank" rel="noopener noreferrer" className="text-sm font-medium underline-offset-2 hover:text-secondary hover:underline">{stripTags(u.title)}</a>
                <p className="mt-0.5 text-xs text-muted-foreground">{SOURCE_LABEL[u.source]} · {u.category} · {shortDate(u.published_at)}</p>
              </li>
            ))}
          </ul>
        </Loaded>
      </Section>
      <p className="mt-8 text-xs text-muted-foreground">Rajat Finance reports published statistics only. See <Link to="/economy/rates" className="underline underline-offset-2">rates and currency</Link> for the rupee and US yields, <Link to="/economy/reserves" className="underline underline-offset-2">foreign exchange reserves</Link> for what the RBI holds, <Link to="/economy/government" className="underline underline-offset-2">government finances</Link> for tax, spending and the deficit, and the <Link to="/economy/calendar" className="underline underline-offset-2">release calendar</Link> for upcoming dates.</p>
    </EconomyShell>
  );
}
