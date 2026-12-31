import { Link } from "react-router-dom";
import EventRow from "@/components/stock/EventRow";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { WINDOW_DAYS, type Announced } from "@/lib/sector-page";

export default function AnnouncedLately({ sector, announced }: { sector: string; announced: Announced }) {
  const { events, total, sales } = announced;
  if (events.length === 0) return null;
  return (
    <section aria-labelledby="announced-lately" className="mt-8">
      <SectionHeader compact id="announced-lately" title="Announced lately"
        description={`Orders, acquisitions and plants that ${sector} companies filed in the past ${WINDOW_DAYS} days: ${total}${total > events.length ? `, the newest ${events.length} shown` : ""}.`}
        action={<Link to="/orders-and-deals" className="text-sm font-medium underline underline-offset-4">All orders and deals</Link>} />
      <Card className="mt-3 p-4">
        <ul aria-labelledby="announced-lately" className="divide-y">
          {events.map((e) => <EventRow key={e.event_key} event={e} showCompany sales={sales.get(e.symbol)} />)}
        </ul>
      </Card>
      <p className="mt-2 text-xs text-muted-foreground">Source: company announcements to NSE, each with its filing.</p>
    </section>
  );
}
