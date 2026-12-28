import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import EconomyShell, { type FaqEntry } from "@/components/economy/EconomyShell";
import TrendChart from "@/components/economy/TrendChart";
import { DataCard, Section } from "@/components/economy/parts";
import FactsTable, { ReportNotice } from "@/components/world/FactsTable";
import Figures from "@/components/world/Figures";
import { shortDate } from "@/lib/market-data";
import { changeIn, getReserves, monthName, weekBefore, type ReservePart, type ReserveWeek } from "@/lib/market-reports";
import { plain, signed } from "@/lib/world-instruments";

const DAY = 24 * 60 * 60_000;
const YEAR_DAYS = 364;
const RBI = "Reserve Bank of India, Weekly Statistical Supplement";
const billions = (millions: number | null | undefined) => (millions ? `$${plain(millions / 1000, "", 1)} billion` : "—");
const moved = (now: number, before: number | undefined) => (before ? `${now >= before ? "+" : "−"}$${plain(Math.abs(now - before) / 1000, "", 1)} billion` : "—");
const PARTS: { key: ReservePart; label: string }[] = [
  { key: "ASSETS", label: "Foreign currency assets" }, { key: "GOLD", label: "Gold" }, { key: "SDR", label: "Special drawing rights" }, { key: "IMF", label: "Reserve position in the IMF" },
];
const FAQ_ITEMS: FaqEntry[] = [
  { q: "What are foreign exchange reserves for?", a: "They let the Reserve Bank pay for imports and foreign debt in a crisis, and sell dollars when the rupee falls too fast. A larger reserve makes a run on the currency less likely." },
  { q: "Why do the reserves change when the RBI does nothing?", a: "They are counted in US dollars. When the euro, pound or yen rises against the dollar, or gold gets dearer, the same holdings are worth more dollars." },
  { q: "What are special drawing rights?", a: "A reserve asset created by the International Monetary Fund and shared among its members. India can exchange them for dollars, euros and other major currencies." },
  { q: "When are the figures published?", a: "Every Friday evening, for the Friday before." },
];

function Report({ weeks }: { weeks: ReserveWeek[] }) {
  const now = weeks[weeks.length - 1];
  const [week, year] = [weekBefore(weeks, 7), weekBefore(weeks, YEAR_DAYS)];
  const highest = weeks.reduce((top, w) => (w.TOTAL! > top.TOTAL! ? w : top));
  const asOf = shortDate(now.period);
  const chart = weeks.map((w) => ({ x: w.period, total: w.TOTAL! / 1000, gold: (w.GOLD ?? 0) / 1000 }));
  return (
    <>
      <Figures
        label="India's foreign exchange reserves" figures={[
          { label: `Reserves on ${asOf}`, value: billions(now.TOTAL) },
          ...(week ? [{ label: "In a week", value: moved(now.TOTAL!, week.TOTAL) }] : []),
          ...(year ? [{ label: "In a year", value: moved(now.TOTAL!, year.TOTAL), note: signed(changeIn(now.TOTAL!, year.TOTAL)) }] : []),
          { label: `Highest since ${monthName(weeks[0].period)}`, value: billions(highest.TOTAL), note: shortDate(highest.period) },
        ]}
      />
      <Section id="parts" title="What they are made of" subtitle="Most of it is in foreign bonds and bank deposits.">
        <FactsTable
          caption={`India's reserves by kind, ${asOf}`} head="Kind" columns={["Worth", "Share", "In a week", "In a year"]}
          rows={PARTS.flatMap(({ key, label }) => { const v = now[key]; return v ? [{ key, name: label, share: (v / now.TOTAL!) * 100, cells: [billions(v), plain((v / now.TOTAL!) * 100, "%"), moved(v, week?.[key]), moved(v, year?.[key])] }] : []; })}
        />
      </Section>
      {chart.length > 8 && (
        <Section id="history" title="Week by week" subtitle={`Since ${shortDate(weeks[0].period)}, in billions of US dollars.`}>
          <div className="grid gap-5 lg:grid-cols-2">
            <DataCard title="All reserves" source={RBI} asOf={asOf}><TrendChart data={chart} series={[{ key: "total", name: "Reserves" }]} formatX={shortDate} formatY={(v) => `$${plain(v, "", 1)} billion`} formatTick={(v) => plain(v, "", 0)} domain={["auto", "auto"]} label={`India's reserves, now ${billions(now.TOTAL)}`} /></DataCard>
            <DataCard title="Gold within them" source={RBI} asOf={asOf}><TrendChart data={chart} series={[{ key: "gold", name: "Gold" }]} formatX={shortDate} formatY={(v) => `$${plain(v, "", 1)} billion`} formatTick={(v) => plain(v, "", 0)} domain={["auto", "auto"]} label={`Gold in India's reserves, now ${billions(now.GOLD)}`} /></DataCard>
          </div>
        </Section>
      )}
    </>
  );
}

/** /economy/reserves - the RBI's foreign exchange reserves, week by week. */
export default function ReservesPage() {
  const found = useQuery({ queryKey: ["forex-reserves"], queryFn: getReserves, staleTime: DAY });
  const weeks = found.data ?? [];
  return (
    <EconomyShell
      seoTitle="India's Forex Reserves This Week: Total, Gold, Change"
      seoDescription="India's foreign exchange reserves each week from the RBI: the total in dollars, foreign currency assets, gold, SDRs and the IMF position, with weekly and yearly change."
      title="Foreign exchange reserves"
      description="The dollars, gold and other foreign assets the Reserve Bank holds for the country, published every Friday."
      crumbs={[{ name: "Home", url: "/" }, { name: "Economy", url: "/economy" }, { name: "Foreign exchange reserves" }]}
      faq={FAQ_ITEMS}
      faqTitle="Foreign exchange reserves: common questions"
      dataset={{ name: "India's foreign exchange reserves by week", description: "Weekly foreign exchange reserves of the Reserve Bank of India in US dollars, by kind.", url: "https://www.sphpnp.com/economy/reserves", isBasedOn: ["https://www.rbi.org.in"] }}
    >
      <div className="mt-6">{weeks.length > 0 ? <Report weeks={weeks} /> : <ReportNotice loading={found.isLoading} />}</div>
      <p className="mt-8 text-xs text-muted-foreground">
        Source: {RBI}. See also <Link to="/economy/rates" className="underline underline-offset-2">rates and currency</Link> and{" "}
        <Link to="/global-markets/bonds/us-debt" className="underline underline-offset-2">who holds US government bonds</Link>.
      </p>
    </EconomyShell>
  );
}
