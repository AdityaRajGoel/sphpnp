import { useId, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import EventRow from "@/components/stock/EventRow";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { Segment, segmentTrack } from "@/components/ui/segmented";
import TileGrid from "@/components/ui/tile-grid";
import { inTopic, orderYear, TOPICS, type EventTopic, type StoredEvent, type YearlySales } from "@/lib/company-events";
import type { PageFinder } from "@/lib/company-links";
import { revealSection } from "@/lib/motion";
import { istDay } from "@/lib/ist";
import { shortRupees } from "@/lib/stock-disclosures";
import { countedOver } from "../../../supabase/functions/_shared/event-coverage";

const ROWS_SHOWN = 6;

function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold tabular-nums">{value}</dd>
      {note && <dd className="text-xs text-muted-foreground">{note}</dd>}
    </div>
  );
}

/** Orders won, companies bought and sold, agreements, and new plants and products, as the company announced them. */
export default function OrdersAndDeals({ events, since, sales, findPage }: { events: StoredEvent[]; since: string | null; sales?: YearlySales; findPage: PageFinder }) {
  const group = useId();
  const [topic, setTopic] = useState<EventTopic>("all");
  const [all, setAll] = useState(false);
  const today = istDay(new Date().toISOString());
  const year = useMemo(() => orderYear(events, today), [events, today]);
  if (events.length === 0) return null;
  const topics = TOPICS.map((t) => ({ ...t, count: events.filter((e) => inTopic(e, t.topic)).length })).filter((t) => t.count > 0);
  const chosen = events.filter((e) => inTopic(e, topic));
  const shown = all ? chosen : chosen.slice(0, ROWS_SHOWN);
  return (
    <motion.section {...revealSection} aria-labelledby="orders-heading">
      <SectionHeader compact id="orders-heading" title="Orders and deals" className="mb-4"
        description="What the company has told NSE about new orders, acquisitions, agreements and plants, newest first." />
      <Card className="p-4 sm:p-5">
        {year && (
          <TileGrid as="dl" plain className="mb-5 border-b border-border pb-5">
            <Figure label={`Orders announced ${countedOver(since, today)}`} value={String(year.orders)} />
            {year.amount !== null && <Figure label="Their total value" value={shortRupees(year.amount)} note={year.valued < year.orders ? `${year.valued} of ${year.orders} gave a value` : undefined} />}
            {year.abroad > 0 && <Figure label="From outside India" value={String(year.abroad)} />}
          </TileGrid>
        )}
        {topics.length > 2 && (
          <div role="group" aria-label="Kind of announcement" className={`${segmentTrack} mb-4`}>
            {topics.map((t) => (
              <Segment key={t.topic} group={group} selected={topic === t.topic} aria-pressed={topic === t.topic} onClick={() => { setTopic(t.topic); setAll(false); }}>
                <span>{t.label}</span> <span className="tabular-nums">{t.count}</span>
              </Segment>
            ))}
          </div>
        )}
        <ul className="divide-y divide-border">{shown.map((e) => <EventRow key={e.event_key} event={e} sales={sales} findPage={findPage} />)}</ul>
        {chosen.length > ROWS_SHOWN && (
          <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="mt-3 min-h-11 text-sm font-medium text-secondary underline-offset-2 hover:underline md:min-h-0">
            {all ? "Show fewer" : `Show all ${chosen.length}`}
          </button>
        )}
      </Card>
      <p className="mt-3 text-xs text-muted-foreground">
        From the company's own announcements to NSE. Values are as filed, and some orders have none. <Link to="/orders-and-deals" className="underline underline-offset-2 hover:text-foreground">See every company's orders and deals</Link>.
      </p>
    </motion.section>
  );
}
