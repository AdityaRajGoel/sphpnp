import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import CompanyUpdates from "@/components/early/CompanyUpdates";
import IndicatorPanel from "@/components/early/IndicatorPanel";
import MobileSection from "@/components/mobile/MobileSection";
import SectionHeader from "@/components/ui/section-header";
import { getCompanyUpdates, getIndicators, salesGrowth, sectorOf } from "@/lib/early-numbers";
import { addDays } from "@/lib/results-calendar";
import { istToday } from "@/lib/market-data";
import type { StatementGrid, StatementKind } from "@/lib/statements";

const HOUR = 60 * 60_000;
const UPDATES_SINCE_DAYS = 200;
const UPDATES_SHOWN = 4;

type Props = { symbol: string; name: string; statements: Partial<Record<StatementKind, StatementGrid>> };

/** What is already public about the quarter under way: a regulator's monthly figures, and updates the company filed itself. */
export default function EarlyNumbers({ symbol, name, statements }: Props) {
  const sector = sectorOf(symbol);
  const indicators = useQuery({ queryKey: ["company-indicators", symbol], queryFn: () => getIndicators(symbol), enabled: Boolean(sector), staleTime: HOUR, retry: 1 });
  const since = addDays(istToday(), -UPDATES_SINCE_DAYS);
  const filed = useQuery({ queryKey: ["company-updates", symbol, since], queryFn: () => getCompanyUpdates(since, symbol), staleTime: HOUR, retry: 1 });
  const sales = useMemo(() => salesGrowth(statements), [statements]);
  const updates = filed.data ?? [];
  const covered = sector !== undefined && (indicators.data ?? []).some((r) => r.symbol === symbol);
  if (!covered && updates.length === 0) return null;

  return (
    // The anchor sits outside the group, which on a phone holds nothing until it is opened.
    <div id="before-results" className="scroll-mt-28">
    <MobileSection id="early" title="Before the results" summary="Published business figures for the quarter, and updates the company filed">
    <section aria-labelledby="before-results-heading">
      <SectionHeader compact id="before-results-heading" title="Before the results" className="mb-4"
        description="Figures already public while the quarterly results are still to come. They are not a forecast of the results." />
      {covered && <IndicatorPanel symbol={symbol} name={name} sector={sector} rows={indicators.data ?? []} sales={sales} />}
      {updates.length > 0 && (
        <div className={covered ? "mt-6" : ""}>
          <h3 className="mb-2 text-sm font-semibold">Updates the company filed</h3>
          <CompanyUpdates updates={updates} shown={UPDATES_SHOWN} />
        </div>
      )}
      <p className="mt-3 text-sm"><Link to="/before-results" className="font-medium text-secondary underline-offset-2 hover:underline">See every company with early figures</Link></p>
    </section>
    </MobileSection>
    </div>
  );
}
