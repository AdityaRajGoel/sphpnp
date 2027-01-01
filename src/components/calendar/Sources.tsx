import { SOURCES } from "@/lib/economy-calendar";
import type { CalendarData, SourceId } from "@/lib/market-calendar-load";
import { dayMonth } from "./format";

const LABEL: Record<SourceId, string> = {
  meetings: "Board meetings: NSE and BSE announcements",
  actions: "Ex-dates and payouts: exchange corporate action lists",
  ipos: "IPO dates: our IPO list, from exchange and public issue pages",
  lockIns: "Lock-in dates of anchor investors: each IPO's issue details",
  bonds: "Bond repayment dates: NSE list of bonds",
  mcx: "Commodity expiries: MCX contract calendar",
  world: "Foreign results dates: company data we collect for each market",
};

export default function Sources({ asOf }: { asOf: CalendarData["asOf"] }) {
  return (
    <section aria-labelledby="sources" className="mt-10">
      <h2 id="sources" className="text-h3">Where the dates come from</h2>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
        {(Object.keys(LABEL) as SourceId[]).map((id) => (
          <li key={id}><span>{LABEL[id]}</span>{asOf[id] && <span>{` (latest data ${dayMonth(asOf[id]!)})`}</span>}</li>
        ))}
        <li><span>Holidays and F&O expiries: NSE, BSE and MCX holiday circulars and expiry rules</span></li>
        <li><span>Central bank decision days: each bank's own published schedule page</span></li>
        {(["rbi", "mospi", "amfi"] as const).map((k) => <li key={k}><a href={SOURCES[k].url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-secondary">{SOURCES[k].label}</a></li>)}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">Dates can change. Check the company or exchange notice before acting. Information only, not investment advice.</p>
    </section>
  );
}
