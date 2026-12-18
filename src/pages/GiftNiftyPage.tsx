import { useQuery } from "@tanstack/react-query";
import Header from "@/components/Header";
import PageHeader, { HeaderStat } from "@/components/PageHeader";
import Footer from "@/components/Footer";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import SEOHead from "@/components/SEOHead";
import WhatsAppButton from "@/components/WhatsAppButton";
import FAQ from "@/components/FAQ";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { MoverListNav, MoverTable } from "@/pages/MarketMoversPage";
import { marketSnapshots, shortDate, trackedSymbols, type MarketStatus, type PreOpen, type Snapshot } from "@/lib/market-data";
import { istDateTime } from "@/lib/market-movers";
import { giftNiftyDescription, giftNiftyLead, giftNiftyTitle } from "@/lib/seo-title";

const points = (v: number | null) => (v === null ? "—" : `${v >= 0 ? "+" : ""}${v.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`);
const pct = (v: number | null) => (v === null ? "" : ` (${v >= 0 ? "+" : ""}${v.toFixed(2)}%)`);
const level = (v: number) => v.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const tone = (v: number | null) => (v === null ? "" : v >= 0 ? "text-gain" : "text-destructive");

function Tile({ label, value, change, changePct, note }: { label: string; value: string; change?: number | null; changePct?: number | null; note: string }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="mt-1 tabular-nums text-2xl font-semibold tabular-nums">{value}</div>
      {change !== undefined && <div className={`text-sm tabular-nums ${tone(change ?? null)}`}>{points(change ?? null)}{pct(changePct ?? null)}</div>}
      <div className="mt-1 text-xs text-muted-foreground">{note}</div>
    </Card>
  );
}

const GiftNiftyPage = () => {
  const snaps = useQuery({
    queryKey: ["market-snapshot", "gift-nifty"],
    queryFn: () => marketSnapshots<unknown>(["market_status", "pre_open_fo"]),
    staleTime: 5 * 60_000,
  });
  const tracked = useQuery({ queryKey: ["tracked-symbols"], queryFn: trackedSymbols, staleTime: 60 * 60_000 });

  const status = snaps.data?.find((s) => s.kind === "market_status") as Snapshot<MarketStatus> | undefined;
  const pre = snaps.data?.find((s) => s.kind === "pre_open_fo") as Snapshot<PreOpen> | undefined;
  const gift = status?.payload.gift_nifty ?? null;
  const nifty = status?.payload.nifty ?? null;
  const gap = gift && nifty ? gift.last - nifty.last : null;
  const movers = pre?.payload.movers ?? [];
  const risers = movers.filter((m) => (m.change_pct ?? 0) > 0);
  const fallers = movers.filter((m) => (m.change_pct ?? 0) < 0);

  // Searchers ask "gift nifty", "gift nifty today" and "gift nifty live"
  // (Search Console, Sep-Dec 2026: position 12, page 2). The answers below are
  // on the page and in the FAQ markup alike; the first one is today's figure.
  const faq = [
    ...(gift && nifty && gap !== null
      ? [{ q: "What is GIFT Nifty today?", a: `${level(gift.last)}${gift.as_of ? ` as of ${istDateTime(gift.as_of)}` : ""}${gift.change != null ? `, ${points(gift.change)} on the day` : ""}. That is ${points(gap)} points from the Nifty 50's last level of ${level(nifty.last)}.` }]
      : []),
    { q: "What is GIFT Nifty?", a: "A futures contract on the Nifty 50, traded on NSE International Exchange (NSE IX) in GIFT City, Gandhinagar, and priced in US dollars. It took over from SGX Nifty in July 2023." },
    { q: "When does GIFT Nifty trade?", a: "For close to 21 hours a day, in two sessions. It keeps trading after the Indian market closes at 3:30 pm and before it opens at 9:15 am, which is why it is read before the open." },
    { q: "Does GIFT Nifty show how the Nifty will open?", a: "It is a guide, not a forecast. A future usually trades a little above its index, and news between GIFT Nifty's last trade and 9:15 am still moves the open. The gap on this page is GIFT Nifty minus the Nifty 50's last level." },
    { q: "What is NSE's pre-open session?", a: "From 9:00 to 9:08 am, NSE collects orders and matches them to find each stock's opening price. Normal trading starts at 9:15 am. The tables above show how F&O stocks priced in it." },
  ];

  return (
    <div className="min-h-svh bg-background">
      <SEOHead
        title={giftNiftyTitle(gift) ?? "GIFT Nifty Today Live: Price, Change, Nifty 50 Gap"}
        description={giftNiftyDescription(gift, nifty?.last ?? null) ?? "GIFT Nifty live today: the latest price and change, its gap to the Nifty 50's last close, and how F&O stocks priced in NSE's 9:00 am pre-open."}
        dateModified={gift?.as_of ?? undefined}
        faqItems={faq.map((f) => ({ question: f.q, answer: f.a }))}
        breadcrumbs={[{ name: "Home", url: "/" }, { name: "Market Pulse", url: "/market-pulse" }, { name: "GIFT Nifty" }]}
      />
      <Header />
      <VisibleBreadcrumbs items={[{ name: "Home", url: "/" }, { name: "Market Pulse", url: "/market-pulse" }, { name: "GIFT Nifty" }]} />
      <main className="container mx-auto px-4 py-8 max-sm:pt-4">
        <PageHeader
          className="mb-6"
          eyebrow="Before the open"
          title="GIFT Nifty today, live"
          description={<>{giftNiftyLead(gift)}{" "}{"GIFT Nifty's latest price against the Nifty 50's last close, and how F&O stocks priced in NSE's pre-open session."}</>}
        >
          {gift?.as_of && <HeaderStat label="GIFT Nifty as of" value={istDateTime(gift.as_of)} />}
        </PageHeader>

        <MoverListNav current="gift-nifty" />

        {snaps.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : snaps.isError || !gift ? (
          <Card className="p-8 text-center text-sm text-muted-foreground">GIFT Nifty data could not be loaded. Please try again in a few minutes.</Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            <Tile label="GIFT Nifty" value={level(gift.last)} change={gift.change} changePct={gift.change_pct} note={`Near-month future, expires ${shortDate(gift.expiry)}`} />
            {nifty && <Tile label="Nifty 50" value={level(nifty.last)} change={nifty.change} changePct={nifty.change_pct} note={`${nifty.status ?? "Last"} · ${istDateTime(nifty.as_of) ?? ""}`} />}
            {gap !== null && nifty && (
              <Tile
                label="GIFT Nifty minus Nifty 50"
                value={`${points(gap)} pts`}
                note={`${((gap / nifty.last) * 100).toFixed(2)}% of the Nifty's level. A future usually trades a little above the index; the gap is not a forecast of the open.`}
              />
            )}
          </div>
        )}

        <section aria-labelledby="pre-open-heading" className="mt-10">
          <h2 id="pre-open-heading" className="text-h3">F&amp;O stocks in the pre-open session</h2>
          <p className="mt-1 max-w-prose text-sm text-muted-foreground">
            {pre?.as_of ? `Session of ${istDateTime(pre.as_of)}. ` : ""}
            {pre?.payload.advances != null && pre.payload.declines != null
              ? `${pre.payload.advances} F&O stocks priced above their previous close, ${pre.payload.declines} below and ${pre.payload.unchanged ?? 0} unchanged. `
              : ""}
            Price is the opening price the session found; change is against the previous close.
          </p>
          {snaps.isLoading ? (
            <Skeleton className="mt-4 h-72 w-full" />
          ) : movers.length === 0 ? (
            <Card className="mt-4 p-8 text-center text-sm text-muted-foreground">No pre-open data yet. The session runs from 9:00 to 9:08 am on trading days.</Card>
          ) : (
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div className="min-w-0">
                <h3 className="mb-2 text-sm font-semibold">Largest rises</h3>
                <MoverTable movers={risers} columns={["volume", "value"]} caption="F&O stocks with the largest pre-open rises" tracked={tracked.data} />
              </div>
              <div className="min-w-0">
                <h3 className="mb-2 text-sm font-semibold">Largest falls</h3>
                <MoverTable movers={fallers} columns={["volume", "value"]} caption="F&O stocks with the largest pre-open falls" tracked={tracked.data} />
              </div>
            </div>
          )}
        </section>

        <FAQ title="GIFT Nifty: common questions" subtitle="Today's figure comes from the data on this page." items={faq} />
        <p className="mt-2 text-xs text-muted-foreground">Source: NSE. Market data, not investment advice.</p>
      </main>
      <Footer />
      <WhatsAppButton />
    </div>
  );
};

export default GiftNiftyPage;
