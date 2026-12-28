import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { HeaderStat } from "@/components/PageHeader";
import TrendChart from "@/components/economy/TrendChart";
import { SectionHeading } from "@/components/markets/chart-kit";
import { Card } from "@/components/ui/card";
import { ReportNotice } from "@/components/world/FactsTable";
import { WorldYields } from "@/components/world/InterestRates";
import WorldPage, { stateOf } from "@/components/world/WorldPage";
import { marketBySlug } from "@/lib/market-pages";
import { COUNTRIES, INDIA, monthName } from "@/lib/market-reports";
import { currentRate, getInterestRates, plain, signed } from "@/lib/world-instruments";

const DAY = 24 * 60 * 60_000;
const YEARS = 10;
const START_WITH = "USA";

/** /global-markets/bonds/world-yields - what governments pay to borrow for ten years, now and over ten years, with the gap to India. */
export default function WorldYieldsPage() {
  const [picked, setPicked] = useState(START_WITH);
  const codes = useMemo(() => COUNTRIES.map((c) => c.code), []);
  const now = useQuery({ queryKey: ["interest-rates", "world"], queryFn: () => getInterestRates(codes, `${new Date().getUTCFullYear() - 2}-01-01`), staleTime: DAY });
  const past = useQuery({ queryKey: ["interest-rates", picked], queryFn: () => getInterestRates([picked, INDIA], `${new Date().getUTCFullYear() - YEARS}-01-01`), staleTime: DAY });
  const label = COUNTRIES.find((c) => c.code === picked)?.label ?? picked;
  const listed = COUNTRIES.filter((c) => c.code !== INDIA && currentRate(now.data ?? [], `OECD10Y:${c.code}`));
  const chart = useMemo(() => {
    const own = new Map((past.data ?? []).filter((p) => p.series === `OECD10Y:${picked}`).map((p) => [p.period, p.value]));
    return (past.data ?? []).filter((p) => p.series === `OECD10Y:${INDIA}`).map((p) => { const other = own.get(p.period) ?? null; return { x: p.period, india: p.value, other, gap: other === null ? null : p.value - other }; });
  }, [past.data, picked]);
  const latest = chart.filter((c) => c.gap !== null).at(-1);
  const india = currentRate(now.data ?? [], `OECD10Y:${INDIA}`);
  return (
    <WorldPage
      title="Government bond yields around the world"
      seoTitle="10-Year Government Bond Yields by Country, with India"
      description="What each government pays to borrow for ten years, overnight rates between banks, and ten years of the gap between Indian yields and any other country's."
      market={marketBySlug("bonds")}
      crumb="World yields"
      state={stateOf(now)}
      stats={india && <HeaderStat label={`India, ${monthName(india.period)}`} value={plain(india.value, "%", 2)} />}
      source="Monthly averages from the OECD, Key Short-Term Economic Indicators, CC BY 4.0."
      faq={[
        { q: "What does a ten-year yield tell me?", a: "What a government pays each year to borrow for ten years. Home loans, company borrowing and the value put on shares are all measured against it." },
        { q: "Why do yields differ so much?", a: "Mostly because of inflation. Lenders ask for more where prices rise faster, where a currency tends to fall, or where they are less sure of being repaid." },
        { q: "Why does the gap to US yields matter in India?", a: "Foreign funds compare the two after the cost of protecting themselves against a falling rupee. When the gap narrows, Indian bonds pay them less for the extra risk." },
      ]}
    >
      <div className="[&>section:first-child]:mt-0">{now.data ? <WorldYields /> : <ReportNotice loading={now.isLoading} />}</div>
      {chart.length > 12 && (
        <section aria-labelledby="gap" className="mt-12 scroll-mt-28">
          <SectionHeading id="gap" title="India beside another country" subtitle="Ten-year yields, month by month." />
          <label className="mt-4 flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Beside</span>
            <select value={picked} onChange={(e) => setPicked(e.target.value)} className="h-11 rounded-md border border-input bg-background px-2 text-sm font-medium md:h-9">
              {listed.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
            </select>
          </label>
          <div className="mt-4 grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
            <Card className="p-4 sm:p-5">
              <h3 className="mb-3 text-sm font-semibold">Both yields</h3>
              <TrendChart data={chart} series={[{ key: "india", name: "India" }, { key: "other", name: label }]} formatX={monthName} formatY={(v) => plain(v, "%", 2)} formatTick={(v) => plain(v, "%", 0)} label={`Ten-year yields of India and ${label} over ten years`} />
            </Card>
            <Card className="p-4 sm:p-5">
              <h3 className="mb-3 text-sm font-semibold">The gap between them</h3>
              <TrendChart data={chart} series={[{ key: "gap", name: "India less the other" }]} formatX={monthName} formatY={(v) => signed(v, " pts", 2)} formatTick={(v) => plain(v, "", 1)} zeroLine label={`India's ten-year yield less that of ${label} over ten years`} />
            </Card>
          </div>
          {latest && <p className="mt-3 text-sm text-muted-foreground">{`India paid ${plain(Math.abs(latest.gap!), "", 2)} percentage points ${latest.gap! >= 0 ? "more" : "less"} in ${monthName(latest.x)}.`}</p>}
        </section>
      )}
    </WorldPage>
  );
}
