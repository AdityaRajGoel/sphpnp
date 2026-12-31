import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { segmentItem, segmentTrack } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { fullDate } from "@/components/sectors/format";
import { PERIODS, loadSectorHistory, sectorHistory } from "@/lib/fpi-sector-history";
import { EmptyState, SectionHeading } from "./chart-kit";
import { FpiSectorPhoneList, FpiSectorRuns } from "./FpiSectorLists";
import FpiSectorTable from "./FpiSectorTable";
import { heldText, periodText } from "./fpi-sector-parts";

const TITLE = "Foreign money by sector, fortnight by fortnight";

/** NSDL's sector-wise report as a grid over time, with totals, holdings and runs. */
export default function FpiSectorGrid() {
  const [periodKey, setPeriodKey] = useState<(typeof PERIODS)[number]["key"]>("12m");
  const [gridOpen, setGridOpen] = useState(false);
  const { data, isPending, isError } = useQuery({ queryKey: ["fpi-sector-history"], queryFn: loadSectorHistory, staleTime: 6 * 60 * 60_000 });
  const period = PERIODS.find((p) => p.key === periodKey)!;
  const history = useMemo(() => (data ? sectorHistory(data, period.fortnights) : null), [data, period.fortnights]);
  const label = period.fortnights === null ? "all on record" : period.label;

  return (
    <section aria-labelledby="fpi-sectors" className="mt-10">
      <SectionHeading id="fpi-sectors" title={TITLE} subtitle="Shares that foreign investors bought (+) or sold (−) in each sector, after netting one against the other, in ₹ crore. A fortnight is half a month.">
        <div role="group" aria-label="Period for the total" className={segmentTrack}>
          {PERIODS.map((p) => (
            <button key={p.key} type="button" aria-pressed={p.key === periodKey} className={`min-h-11 ${segmentItem(p.key === periodKey)}`} onClick={() => setPeriodKey(p.key)}>{p.label}</button>
          ))}
        </div>
      </SectionHeading>
      {isPending ? (
        <div className="mt-4 space-y-3" aria-busy="true"><LoadingNotice label="Loading foreign investment by sector" /><Skeleton className="h-[64rem] w-full" /></div>
      ) : isError || !history ? (
        <div className="mt-4"><EmptyState text="Sector-wise figures are not available right now." /></div>
      ) : (
        <>
          <p className="mb-3 mt-3 text-sm text-muted-foreground">{`${periodText(history.period)} Sectors are in order of that total. Deeper blue is a bigger amount, and a dashed edge marks selling.`}</p>
          <FpiSectorPhoneList history={history} periodLabel={label} />
          <Button variant="outline" className="mt-3 min-h-11 w-full md:hidden" aria-expanded={gridOpen} onClick={() => setGridOpen((v) => !v)}>
            {gridOpen ? "Hide the fortnight grid" : "Show the fortnight grid"}
          </Button>
          <div className={`${gridOpen ? "mt-3" : "hidden"} md:mt-0 md:block`}>
            <FpiSectorTable history={history} periodLabel={label} />
          </div>
          <FpiSectorRuns history={history} />
          <p className="mt-3 max-w-3xl text-xs text-muted-foreground">
            {`Source: NSDL, sector-wise FPI report, latest fortnight ended ${fullDate(history.last)}. Figures come out about a week after each fortnight ends. NSDL groups companies its own way. The value of shares held also moves with share prices, so a change in it is not buying or selling. The list leaves out NSDL's lines "Sovereign" and "Others" (₹${heldText(history.others)} Cr of shares held under "Others"), which are not sectors. The total row includes them and can differ from the sum by a few crore because of rounding.`}
          </p>
        </>
      )}
    </section>
  );
}
