import { useMemo } from "react";
import { istDay } from "@/lib/ist";
import { fpiSectors } from "@/lib/market-data";
import { Skeleton } from "@/components/ui/skeleton";
import type { MetricRow } from "@/lib/screener-metrics";
import { foreignFlows, loadAnnounced, loadDatesAhead, sectorFigures, sectorThemes } from "@/lib/sector-page";
import { loadSigns } from "@/lib/sector-signs";
import AnnouncedLately from "./AnnouncedLately";
import DatesAhead from "./DatesAhead";
import ForeignInvestors from "./ForeignInvestors";
import FpiRun from "./FpiRun";
import { useQuietQuery } from "./quiet";
import SectorAbroad from "./SectorAbroad";
import SectorFigures from "./SectorFigures";
import SectorThemes from "./SectorThemes";
import VitalSigns from "./VitalSigns";

/** Holds the place of the blocks, so that the list of stocks below does not jump when they arrive. */
export const SectorBlocksLoading = () => (
  <div className="mt-8 min-h-screen space-y-4" data-list-state="loading"><Skeleton className="h-40 w-full" /><Skeleton className="h-64 w-full" /></div>
);

/** Everything a sector page says between its opening paragraph and its table of stocks. */
export default function SectorBlocks({ sector, rows: listed }: { sector: string; rows: { metrics: MetricRow | undefined }[] }) {
  const today = istDay(new Date().toISOString());
  const rows = useMemo(() => listed.flatMap((r) => (r.metrics ? [r.metrics] : [])), [listed]);
  const symbols = useMemo(() => rows.map((r) => r.symbol).sort(), [rows]);
  const figures = useMemo(() => sectorFigures(rows), [rows]);
  const themes = useMemo(() => sectorThemes(symbols), [symbols]);
  const signs = useQuietQuery(["sector-signs", sector, today], () => loadSigns(sector, today));
  const fpi = useQuietQuery(["fpi-sectors-page"], fpiSectors);
  const flows = useMemo(() => (fpi ? foreignFlows(fpi, sector) : null), [fpi, sector]);
  const announced = useQuietQuery(["sector-announced", sector, today, symbols.length], () => loadAnnounced(symbols, today));
  const ahead = useQuietQuery(["sector-dates", sector, today, symbols.length], () => loadDatesAhead(symbols, today));
  return (
    <>
      <SectorFigures sector={sector} figures={figures} />
      {/* All together: arriving one by one they pushed the table down four times. */}
      {[signs, fpi, announced, ahead].includes(undefined) ? (
        <SectorBlocksLoading />
      ) : (
        <>
          {signs && <VitalSigns signs={signs} />}
          {flows && <ForeignInvestors flows={flows} />}
          {fpi && <FpiRun rows={fpi} sector={sector} />}
          {announced && <AnnouncedLately sector={sector} announced={announced} />}
          {ahead && <DatesAhead items={ahead} />}
          <SectorThemes sector={sector} themes={themes} />
          <SectorAbroad sector={sector} rows={rows} />
        </>
      )}
    </>
  );
}
