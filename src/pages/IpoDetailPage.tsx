import { useEffect, useState } from "react";
import { IpoLogo } from "@/components/CompanyLogo";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { Link, useParams } from "react-router-dom";
import { BarChart3, ExternalLink, Newspaper, Users } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SEOHead from "@/components/SEOHead";
import PageTransition from "@/components/PageTransition";
import ScrollProgress from "@/components/ScrollProgress";
import WhatsAppButton from "@/components/WhatsAppButton";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import FAQ from "@/components/FAQ";
import { ipoDataset, ipoFaqItems, ipoMetaDescription, ipoPageTitle } from "@/lib/ipo-structured-data";
import IPOGmpChart from "@/components/ipo/IPOGmpChart";
import IPOGmpHistoryTable from "@/components/ipo/IPOGmpHistoryTable";
import IPOIssueDetailsCard from "@/components/ipo/IPOIssueDetailsCard";
import IPOAllotmentCard from "@/components/ipo/IPOAllotmentCard";
import NseExchangeCard from "@/components/ipo/NseExchangeCard";
import GmpNotice, { GmpAdvisoryDialog, GmpNote } from "@/components/ipo/GmpNotice";
import { IPOBreakdownCard, IPOResearchCard } from "@/components/ipo/IPOBreakdown";
import { istToday } from "@/lib/market-data";
import IPOPageSections from "@/components/ipo/IPOPageSections";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatGmp, formatGmpPercent, formatMinInvestment, formatRupees, formatSubscription, getIpos, gmpPercent, isCollectionSource, isWebUrl, type Ipo } from "@/lib/ipo";
import { motion } from "motion/react";
import { EASE_OUT } from "@/lib/motion";
import { isPrerender } from "@/lib/prerender";
import { Term } from "@/components/ui/term";
import { impliedListingPrice } from "@/lib/ipo-sections";


export default function IpoDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [ipo, setIpo] = useState<Ipo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Reset on every slug: following a link from one IPO to another kept showing
  // the first (and any error it had) until the second arrived, and a slower
  // earlier response could overwrite a later one.
  useEffect(() => {
    if (!slug) return;
    let current = true;
    setLoading(true); setError(null); setIpo(null);
    getIpos(slug)
      .then((rows) => { if (current) setIpo(rows[0] ?? null); })
      .catch((e: Error) => { if (current) setError(e.message); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [slug]);
  // Stored by sync-ipo-details from Google News. It replaced filtering the
  // general market feed for words of the company's name, which found nothing
  // for most issues.
  const news = (ipo?.news ?? []).filter((item) => isWebUrl(item.url) && !isCollectionSource(item.source) && !isCollectionSource(item.url));

  // Every category the subscription page lists, in its order; the three stored
  // columns stand in when the full list is absent.
  const subscriptions: [string, number][] = ipo
    ? ipo.subscription_categories && ipo.subscription_categories.length > 0
      ? ipo.subscription_categories.filter((c) => !/^Total/i.test(c.category)).map((c) => [c.category, c.times])
      : [["QIB", ipo.subscription_qib], ["NII", ipo.subscription_nii], ["Retail", ipo.subscription_retail]].filter((item): item is [string, number] => item[1] !== null)
    : [];
  const subscriptionMax = Math.max(1, ...subscriptions.map(([, value]) => value));

  // The same questions go to the markup and to the page below.
  const faqItems = ipoFaqItems(ipo);

  return <PageTransition><ScrollProgress /><SEOHead faqItems={faqItems} jsonLd={ipoDataset(ipo) ?? undefined} title={ipo ? ipoPageTitle(ipo.name) : "IPO details"} description={ipo ? ipoMetaDescription(ipo) : "IPO dates, price band, subscription and issue breakdown."} noindex={!ipo} breadcrumbs={[{ name: "Home", url: "/" }, { name: "IPO Tracker", url: "/ipo" }, { name: ipo?.name ?? "IPO details" }]} /><Header />
    {/* "ready" only once the IPO has rendered: until then SEOHead is noindex, and the prerender must not capture that. */}
    <main className="container mx-auto max-w-7xl px-4 py-8 max-sm:pt-4 md:py-12" data-ipo-state={loading ? "loading" : error ? "error" : ipo ? "ready" : "missing"}><VisibleBreadcrumbs items={[{ name: "Home", url: "/" }, { name: "IPO Tracker", url: "/ipo" }, { name: ipo?.name ?? "IPO details" }]} />
      {loading ? <div className="space-y-5 mt-6" aria-busy="true"><LoadingNotice label="Loading IPO details" /><div className="h-28 w-2/3 animate-pulse bg-muted rounded-xl" /><div className="h-72 animate-pulse bg-muted rounded-xl" /></div> : error ? <Message text={error} /> : !ipo ? <Message text="This IPO is not currently in our published catalogue." /> : <>
        <section className="mt-6 pb-8 border-b border-border"><div className="flex flex-wrap items-start justify-between gap-5"><div className="min-w-0"><div className="flex gap-2"><Badge>{ipo.type}</Badge><Badge variant="outline" className="capitalize">{ipo.status}</Badge></div><div className="mt-4 flex items-center gap-4"><IpoLogo slug={ipo.slug} name={ipo.name} size="lg" /><h1 className="font-heading text-3xl md:text-5xl font-bold break-words min-w-0">{ipo.name} IPO</h1></div><p className="mt-3 text-muted-foreground">Updated {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(ipo.data_as_of))}.</p></div><Link to="/open-account" className="inline-flex w-full sm:w-auto justify-center items-center gap-2 rounded-lg bg-secondary px-4 py-3 text-sm font-bold text-secondary-foreground hover:bg-secondary/90">Open Demat Account <ExternalLink className="w-4 h-4" /></Link></div></section>
        <GmpNotice className="mt-6" />
        <GmpAdvisoryDialog />
        <section className="grid grid-cols-2 lg:grid-cols-5 items-start gap-3 md:gap-4 mt-8">
          <MinInvestmentCard ipo={ipo} />
          <SummaryCard label={<Term id="ipo-price-band">Price band</Term>} value={ipo.price} />
          {/* Neutral ink (no tone): GMP is an unofficial indication, not a verdict. */}
          <SummaryCard label={<>{ipo.status === "listed" ? "Last " : "Latest "}<Term id="gmp">GMP</Term>{ipo.status === "listed" ? " before listing" : ""}</>} value={formatGmp(ipo.gmp)} note={<>{gmpPercent(ipo) !== null && <span className="block">{formatGmpPercent(gmpPercent(ipo))} of the ₹{ipo.price_band_max} upper band</span>}<GmpNote /></>} />
          <SummaryCard label={<><Term id="gmp">GMP</Term>-implied listing price</>} value={formatRupees(impliedListingPrice(ipo))} note={<GmpNote />} />
          <SummaryCard label="Issue size" value={ipo.size} />
        </section>
        {(ipo.listing_gain_pct !== null || ipo.listing_day_close != null) && (
          <section className={`grid grid-cols-2 gap-3 md:gap-4 mt-3 ${ipo.listing_price !== null ? "lg:grid-cols-4" : ""}`} aria-label="Listing performance">
            {/* Without a published opening price (a BSE listing read from peers tables) the two cards would only say "—". */}
            {ipo.listing_price !== null && (
              <>
                <SummaryCard label="Listing price" value={formatRupees(ipo.listing_price, 2)} note={listingPriceNote(ipo)} />
                <SummaryCard label="Listing gain" value={signedPct(ipo.listing_gain_pct)} note="Listing price against the issue price" tone={ipo.listing_gain_pct == null ? undefined : ipo.listing_gain_pct >= 0 ? "up" : "down"} />
              </>
            )}
            <SummaryCard label="First-day close" value={formatRupees(ipo.listing_day_close ?? null, 2)} note={ipo.listing_day_close_gain_pct == null ? undefined : `${signedPct(ipo.listing_day_close_gain_pct)} on the issue price`} />
            <SummaryCard
              label="Since issue"
              value={signedPct(ipo.gain_since_issue_pct ?? null)}
              note={latestPriceNote(ipo)}
              tone={ipo.gain_since_issue_pct == null ? undefined : ipo.gain_since_issue_pct >= 0 ? "up" : "down"}
            />
          </section>
        )}
        <div className="mt-6"><NseExchangeCard ipo={ipo} /></div>
        <div className="mt-6"><IPOAllotmentCard ipo={ipo} /></div>
        <section className="grid grid-cols-1 lg:grid-cols-3 lg:items-start gap-6 mt-8">
          <div className="min-w-0 space-y-6 lg:col-span-2">
            <IPOBreakdownCard ipo={ipo} today={istToday()} />
            {ipo.gmp_history.length > 0 && <Card className="min-w-0"><CardContent className="p-4 md:p-6">
              <SectionTitle icon={BarChart3} title="GMP history" subtitle="Each point is a recorded observation from the scheduled data sync." />
              <GmpNote className="mt-2 block" />
              <div className="mt-5"><IPOGmpChart history={ipo.gmp_history} /></div>
              <IPOGmpHistoryTable history={ipo.gmp_history} priceBandMax={ipo.price_band_max} />
              <p className="mt-3 text-xs text-muted-foreground">
                GMP is an unofficial, unregulated grey-market figure, not a guide to the listing price.{ipo.listing_price !== null && " Compare it with the actual listing above."}
              </p>
            </CardContent></Card>}
          </div>
          <IPOIssueDetailsCard ipo={ipo} />
        </section>
        <IPOResearchCard ipo={ipo} />
        {subscriptions.length > 0 && <section className="mt-8"><Card><CardContent className="p-5 md:p-6"><div className="flex flex-wrap items-end justify-between gap-3"><SectionTitle icon={Users} title="Subscription by category" subtitle={ipo.subscription_as_of ? `As of ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(ipo.subscription_as_of))}.` : undefined} />{ipo.subscription_total !== null && <div className="text-right"><p className="text-xs text-muted-foreground">Total subscription</p><p className="font-heading text-2xl font-bold">{formatSubscription(ipo.subscription_total)}</p></div>}</div><div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mt-6">{subscriptions.map(([label, value]) => <div key={label}><div className="flex justify-between text-sm"><span>{CAT_TERMS[label] ? <Term id={CAT_TERMS[label]}>{label}</Term> : label}</span><strong>{value.toFixed(2)}×</strong></div><div className="h-2 rounded-full bg-muted mt-2 overflow-hidden"><GrowBar pct={value / subscriptionMax * 100} /></div></div>)}</div></CardContent></Card></section>}
        <IPOPageSections sections={ipo.details?.sections ?? []} fetchedAt={ipo.details_fetched_at} />
        <section className="mt-8"><Card><CardContent className="p-5 md:p-6"><SectionTitle icon={Newspaper} title={`${ipo.name} IPO in the news`} subtitle="Recent coverage in the financial press. Headlines are the publishers' own; verify details with the RHP." />{news.length === 0 ? <p className="mt-5 text-sm text-muted-foreground">No coverage found yet.</p> : <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-5">{news.map((item) => <a key={item.url} href={item.url} target="_blank" rel="noopener noreferrer" className="min-w-0 rounded-lg border border-border p-4 hover:border-secondary/50 transition-colors"><p className="font-semibold text-sm break-words">{item.title}</p><p className="text-xs text-muted-foreground mt-2">{item.source} · {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(item.published_at))}</p></a>)}</div>}</CardContent></Card></section>
      </>}
      {faqItems.length > 0 && (
        <FAQ
          title={`${ipo?.name ?? "This IPO"}: common questions`}
          subtitle="Answered from this issue's own record."
          items={faqItems.map((item) => ({ q: item.question, a: item.answer }))}
        />
      )}
    </main><WhatsAppButton /><Footer /></PageTransition>;
}

const signedPct = (v: number | null) => (v === null ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`);

/** Where the listing price comes from: NSE's special pre-open price, or the exchange's opening price on a BSE-only listing. */
function listingPriceNote(ipo: Ipo): string | undefined {
  if (ipo.nse_symbol) return `NSE ${ipo.nse_symbol}, special pre-open price`;
  if (ipo.listing_exchange && ipo.listing_price !== null) return `${ipo.listing_exchange} opening price`;
  return undefined;
}

/** "₹69.20 last traded, 12 Dec 2026": a close from NSE bars, the last traded price from an issue page. */
function latestPriceNote(ipo: Ipo): string | undefined {
  if (!ipo.latest_close) return undefined;
  const price = formatRupees(ipo.latest_close, 2);
  const kind = ipo.nse_symbol ? "close" : "last traded";
  const on = ipo.latest_close_date ? `, ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${ipo.latest_close_date}T00:00:00Z`))}` : "";
  return `${price} ${kind}${on}`;
}

const Message = ({ text }: { text: string }) => <Card className="mt-6"><CardContent className="p-8 text-center"><h1 className="font-heading text-2xl font-bold">IPO details unavailable</h1><p className="text-muted-foreground mt-2">{text}</p><Link className="text-secondary text-sm font-semibold inline-block mt-3" to="/ipo">Browse the IPO tracker</Link></CardContent></Card>;
const SectionTitle = ({ icon: Icon, title, subtitle }: { icon: typeof BarChart3; title: string; subtitle?: string }) => <div className="flex items-center gap-2"><Icon className="w-5 h-5 text-secondary" /><div><h2 className="text-h3">{title}</h2>{subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}</div></div>;

/**
 * The smallest application as the issue page publishes it - for an SME issue
 * that is two lots, which lot size x price would halve. Absent until the page
 * has been read, and said so rather than computed.
 */
const MinInvestmentCard = ({ ipo }: { ipo: Ipo }) => {
  const min = formatMinInvestment(ipo);
  return (
    <Card className="col-span-2 lg:col-span-1 border-secondary/40 bg-secondary/5"><CardContent className="p-3 md:p-4">
      <p className="text-xs text-muted-foreground">Minimum investment{ipo.min_investment_category ? ` (${ipo.min_investment_category})` : ""}</p>
      <p className="font-heading text-xl font-bold mt-1">{min ? min.amount : "Not yet published"}</p>
      {min?.basis && <p className="text-xs text-muted-foreground mt-1">{min.basis} at the upper price band</p>}
    </CardContent></Card>
  );
};

/** A bar that grows from the left once scrolled into view (scaleX, transform only). */
const GrowBar = ({ pct }: { pct: number }) => (
  <motion.div
    className="h-full origin-left rounded-full bg-gain" style={{ width: `${pct}%` }}
    // motion-exempt: bar grows from the left (scaleX); no preset equivalent.
    initial={isPrerender() ? false : { scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true, amount: 0.8 }}
    transition={{ duration: 0.5, ease: EASE_OUT }}
  />
);

const CAT_TERMS: Record<string, string> = { QIB: "qib", NII: "nii", Retail: "retail-ipo", "Anchor": "anchor" };

const SummaryCard = ({ label, value, note, tone }: { label: React.ReactNode; value: string; note?: React.ReactNode; tone?: "up" | "down" }) => (
  <Card className="min-w-0"><CardContent className="p-3 md:p-4">
    <p className="text-xs text-muted-foreground">{label}</p>
    <p className={`font-heading text-lg md:text-xl font-bold mt-1 break-words ${tone === "up" ? "text-gain" : tone === "down" ? "text-destructive" : ""}`}>{value}</p>
    {note && <div className="text-xs text-muted-foreground mt-1">{note}</div>}
  </CardContent></Card>
);
