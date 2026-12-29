import { useId, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { Segment, segmentTrack } from "@/components/ui/segmented";
import { SectionHeading } from "@/components/markets/chart-kit";
import WorldPage, { stateOf } from "@/components/world/WorldPage";
import MoveGrid from "@/components/world/moves/MoveGrid";
import PhoneList from "@/components/world/moves/PhoneList";
import PickTwo from "@/components/world/moves/PickTwo";
import ShadeKey from "@/components/world/moves/ShadeKey";
import { shortDate } from "@/lib/market-data";
import { GRID, getSeries } from "@/lib/moves-together-data";
import { YEAR_CHOICES, yearsFrom } from "@/lib/moves-together";
import { NIFTY } from "@/lib/world-instruments";

const TITLE = "How markets move together";
const SEO_TITLE = "How Markets Move Together: Shares, Gold, Oil, Currencies";
const DESCRIPTION = "How closely shares, gold, silver, oil, copper, currencies and Bitcoin have moved with each other over 3, 5 and 10 years, from monthly prices in rupees.";
const SOURCE = "Prices from Yahoo Finance, collected after each market closes. Indian sector indices from NSE's daily index files.";
const FAQS = [
  { q: "What does the figure mean?", a: "It is the correlation of monthly price moves, from minus 1 to 1. Near 1 means the two usually rose and fell in the same months. Near 0 means no steady link. Near minus 1 means one usually rose when the other fell. It says nothing about which one rose more, or why." },
  { q: "Can a link change?", a: "Yes. The figure describes only the months counted. Compare 3, 5 and 10 years to see how much it has changed. A link that held in the past can weaken or turn round." },
  { q: "Why count everything in rupees?", a: "So that each figure shows what someone holding rupees would have seen. The dollar's move is then part of every price set in dollars. Pages that compare markets in their own currencies can show a different figure for the same pair." },
  { q: "How many months are used?", a: "Up to 36, 60 or 120 monthly moves, only for months both have. At least 24 are needed. The count is shown with each figure." },
];

export default function MovesTogetherPage() {
  const group = useId();
  const [params, setParams] = useSearchParams();
  const years = yearsFrom(params.get("y"));
  const a = params.get("a") || NIFTY;
  const b = params.get("b") || "GC=F";
  const query = useQuery({ queryKey: ["moves-grid"], queryFn: () => getSeries(GRID.map((g) => g.symbol)), staleTime: 60 * 60_000, retry: 1 });
  const assets = useMemo(() => GRID.filter((g) => query.data?.get(g.symbol)?.series.size), [query.data]);
  const dates = assets.flatMap((g) => query.data?.get(g.symbol)?.asOf ?? []).sort();
  const state = assets.length > 1 ? "ready" : stateOf(query) === "loading" ? "loading" : "failed";
  const set = (key: string, value: string) => setParams((before) => new URLSearchParams([...before].filter(([k]) => k !== key).concat([[key, value]])), { replace: true, preventScrollReset: true });
  const toPick = () => document.getElementById("pick")?.scrollIntoView();

  return (
    <WorldPage title={TITLE} seoTitle={SEO_TITLE} description={DESCRIPTION} crumb={TITLE} state={state} faq={FAQS} source={SOURCE} updatedAt={dates.at(-1)}>
      <p className="mt-6 max-w-3xl text-sm text-muted-foreground">
        Each figure runs from minus 1 to 1. It shows how often two things rose and fell in the same months, counted in rupees. It describes the past only: links change over time, and an old one can break.
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <ShadeKey />
        <div role="group" aria-label="Period" className={segmentTrack}>
          {YEAR_CHOICES.map((y) => <Segment key={y} group={group} selected={years === y} onClick={() => set("y", String(y))} className="min-h-11">{`${y} years`}</Segment>)}
        </div>
      </div>
      <section aria-labelledby="grid-title" className="mt-6 scroll-mt-28">
        <SectionHeading id="grid-title" title="Shares, metals, oil, currencies and Bitcoin" subtitle={`Monthly moves over up to ${years} years.`} />
        <div className="mt-4 min-h-[56rem] lg:min-h-[47rem]">
          {state === "loading" ? (
            <div aria-busy="true" className="space-y-4"><LoadingNotice label="Loading prices" /><Skeleton className="h-[50rem] w-full" /></div>
          ) : state === "failed" ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">The figures could not be loaded. Please try again in a few minutes.</Card>
          ) : (
            <>
              <MoveGrid assets={assets} data={query.data!} years={years} onPick={toPick} />
              <PhoneList assets={assets} data={query.data!} years={years} onPick={toPick} />
              <p className="mt-3 text-xs text-muted-foreground">{`Latest prices used: ${shortDate(dates[0])} to ${shortDate(dates[dates.length - 1])}.`}</p>
            </>
          )}
        </div>
      </section>
      <PickTwo a={a} b={b} years={years} onChoose={set} />
    </WorldPage>
  );
}
