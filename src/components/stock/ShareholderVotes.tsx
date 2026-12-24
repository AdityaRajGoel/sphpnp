import { useState } from "react";
import { motion } from "motion/react";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { filedDay, type Filed } from "@/lib/filing-facts";
import { revealSection } from "@/lib/motion";
import { webHref } from "@/lib/stock-disclosures";
import type { ShareholderVote } from "../../../supabase/functions/_shared/filing-votes";

const RESOLUTIONS_SHOWN = 6;

/** What shareholders were asked and how they voted, latest meetings first. */
export default function ShareholderVotes({ votes }: { votes: Filed<ShareholderVote>[] }) {
  const [all, setAll] = useState(false);
  const rows = votes.flatMap((v) => v.data.resolutions.map((r) => ({ ...r, date: v.data.date, meeting: v.data.meeting, url: v.data.url })));
  if (rows.length === 0) return null;
  const shown = all ? rows : rows.slice(0, RESOLUTIONS_SHOWN);

  return (
    <motion.section {...revealSection} aria-labelledby="votes-heading">
      <SectionHeader compact id="votes-heading" title="Shareholder votes" className="mb-4"
        description="What the company asked its shareholders to approve, and the share of votes for and against." />
      <Card className="p-0">
        <ul className="divide-y divide-border text-sm">
          {shown.map((r) => (
            <li key={`${r.date}|${r.text}`} className="grid gap-2 p-4 sm:grid-cols-[1fr_12rem] sm:gap-6">
              <div className="min-w-0">
                <p className="break-words">{r.text}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {r.kind && `${r.kind} resolution, `}
                  {webHref(r.url) ? <a href={webHref(r.url)} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2 hover:text-primary">{r.meeting}</a> : r.meeting}
                  {`, ${filedDay(r.date)}`}
                </p>
              </div>
              <div>
                <p className="flex justify-between gap-3 tabular-nums"><span><b className="font-semibold">{r.for_pct.toFixed(1)}%</b> for</span><span className="text-muted-foreground">{r.against_pct.toFixed(1)}% against</span></p>
                <span aria-hidden="true" className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-secondary" style={{ width: `${r.for_pct}%` }} /></span>
              </div>
            </li>
          ))}
        </ul>
      </Card>
      {rows.length > RESOLUTIONS_SHOWN && (
        <button type="button" onClick={() => setAll(!all)} className="mt-2 min-h-11 text-sm font-medium text-secondary underline-offset-2 hover:underline md:min-h-0">
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </button>
      )}
      <p className="mt-3 text-xs text-muted-foreground">Voting results filed with NSE. An ordinary resolution passes with more votes for than against; a special resolution needs three votes for every one against.</p>
    </motion.section>
  );
}
