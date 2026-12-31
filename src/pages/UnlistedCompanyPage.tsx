import { lazy, Suspense } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, MessageCircle, Phone, Rocket } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SEOHead from "@/components/SEOHead";
import { unlistedMetaDescription, unlistedPageTitle } from "@/lib/unlisted-seo";
import PageTransition from "@/components/PageTransition";
import TileGrid from "@/components/ui/tile-grid";
import { COMPANY_MAIN, COMPANY_STACK } from "@/lib/page-layout";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import WhatsAppButton from "@/components/WhatsAppButton";
import FAQ from "@/components/FAQ";
import { CompanyLogo } from "@/components/CompanyLogo";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { AutoTerm, Term } from "@/components/ui/term";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { BRAND } from "@/config/brand";
import { useUnlistedCompanies, useUnlistedDetails, useUnlistedIpoFilings, useUnlistedNews, useUnlistedPriceHistory, useUnlistedProfile, useUnlistedRegisters, type UnlistedDetails } from "@/hooks/use-unlisted-companies";
import { BoardAndManagement, CompanyFacts, extraAbout, ProfileStatements, StrengthsRisks } from "@/components/unlisted/ProfileSections";
import { CompanyNews } from "@/components/unlisted/CompanyNews";
import { RegisterFacts } from "@/components/unlisted/RegisterFacts";
import { ReportFigures } from "@/components/unlisted/ReportFigures";
import { IpoFilings } from "@/components/unlisted/IpoFilings";
import SameBusiness from "@/components/unlisted/SameBusiness";
import { LittleKnown, SiteAbout } from "@/components/unlisted/SiteAbout";
import NamedInFilings from "@/components/stock/NamedInFilings";
import { useCompanyLinks } from "@/hooks/useCompanyLinks";
import { growthPct, returnOnCapital, returnOnEquity, shareOfRevenue } from "@/lib/unlisted-margins";
import type { Profile } from "../../supabase/functions/_shared/unlisted-profile";
import { returnRatios, unlistedFigures } from "@/lib/unlisted-figures";
import { getIpos, type Ipo } from "@/lib/ipo";
import { canonicalKey, companyKey } from "../../supabase/functions/_shared/unlisted-sources";
import { aboutBlocks, realParagraphs } from "@/components/unlisted/unlisted-text";
import { UNLISTED_CHART_HEIGHT } from "@/components/unlisted/unlisted-chart-size";

/** Recharts loads only on pages that have a price history to draw. */
const UnlistedPriceChart = lazy(() => import("@/components/unlisted/UnlistedPriceChart"));
import type { UnlistedCompany } from "@/lib/unlisted";
import { formatCrore, formatEps, formatPercent, formatSharePrice, formatTableCrore } from "@/lib/unlisted-format";
import { dealLink } from "@/components/unlisted/unlisted-contact";
import { priceRange, rangeSummary } from "@/lib/unlisted-chart";

/** Fewer days than this is a flat line, not a history. */
const MIN_CHART_POINTS = 20;

/** A share price (₹50.40); with digits 0, a whole-rupee amount such as a minimum investment. */
const inr = (n: number, digits = 2) => (digits === 2 ? formatSharePrice(n) : `₹${n.toLocaleString("en-IN", { maximumFractionDigits: digits })}`);
const crore = formatCrore;
const pct = formatPercent;
const day = (iso: string) => new Date(`${iso}T00:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

function faqFor(c: UnlistedCompany): { q: string; a: string }[] {
  return [
    { q: `How do I buy ${c.name} unlisted shares?`, a: `Call or WhatsApp our desk with the quantity you want. We confirm the live price and availability, you pay, and the shares are transferred to your CDSL or NSDL demat account off-market, usually within a few working days.` },
    { q: `What is the price of ${c.name} unlisted shares?`, a: `Unlisted shares have no exchange price. The figure on this page is an estimate, as of the date shown, and moves with demand. Contact us for the live price and availability.` },
    { q: `What is the minimum quantity?`, a: c.own?.minQty ? `Our desk usually deals from ${c.own.minQty}. Confirm when you call.` : c.lotSize ? `Usually a lot of ${c.lotSize.toLocaleString("en-IN")} shares. Our desk confirms the minimum when you call.` : `It depends on availability. Our desk confirms the minimum when you call.` },
    { q: `How are gains on unlisted shares taxed?`, a: `Held for 24 months or less, gains are short-term and taxed at your slab rate. Held longer, they are long-term and taxed at 12.5% without indexation (for transfers on or after 23 July 2024). If the company lists, the holding period counts from your purchase.` },
    { q: `What are the risks?`, a: `Unlisted shares are not traded on an exchange: prices are set by dealers, selling can take time, company disclosures are limited, and an IPO may never happen. Invest only money you can leave untouched for years.` },
  ];
}

/** Where a company that has since listed trades: a stock page here, or only its IPO page (an SME board listing has no stock page). */
type Listing = { symbol: string } | { ipo: Ipo };

const exchangeOf = (ipo: Ipo): string => ipo.listing_exchanges ?? "the stock exchange";

/** In place of the price panel once the company has listed: no unlisted price, a link to its stock or IPO page. */
function ListedPanel({ company, listing }: { company: UnlistedCompany; listing: Listing }) {
  const onStockPage = "symbol" in listing;
  return (
    <Card className="border-secondary/40">
      <CardContent className="space-y-3 p-5 md:p-6">
        <p className="text-sm font-semibold">Already listed</p>
        <p className="text-sm text-muted-foreground">
          {onStockPage
            ? `${company.name} now trades on the exchange as ${listing.symbol}. Its live price, charts and filings are on the stock page.`
            : `${company.name} listed on ${exchangeOf(listing.ipo)}${listing.ipo.listing_date ? ` on ${day(listing.ipo.listing_date)}` : ""}, so its shares are no longer unlisted.`}
        </p>
        <Button asChild className="min-h-11 w-full bg-secondary text-secondary-foreground hover:bg-secondary/90">
          {onStockPage
            ? <Link to={`/stock/${encodeURIComponent(listing.symbol)}`}>Open the {listing.symbol} stock page <ArrowRight className="size-4" aria-hidden="true" /></Link>
            : <Link to={`/ipo/${listing.ipo.slug}`}>Open the IPO page <ArrowRight className="size-4" aria-hidden="true" /></Link>}
        </Button>
      </CardContent>
    </Card>
  );
}

function PricePanel({ company, details }: { company: UnlistedCompany; details: UnlistedDetails | null }) {
  const message = `Hello, I would like the live price and availability of ${company.name} unlisted shares.`;
  const f = unlistedFigures(company, details);
  return (
    <Card className="border-secondary/40">
      <CardContent className="space-y-4 p-5 md:p-6">
        {company.indicative ? (
          <div>
            <p className="text-sm text-muted-foreground">Estimated market price per share</p>
            <p className="mt-1 font-mono text-[2rem] font-medium leading-none tracking-[-0.03em] tabular-nums">{inr(company.indicative.price)}</p>
            <p className="mt-1.5 text-xs text-muted-foreground">As of {day(company.indicative.asOf)}. An estimate, not a quote: contact us for the live price.</p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No estimated price at the moment. Contact us for the live price.</p>
        )}
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-xs text-muted-foreground"><Term id="unlisted-lot-size">Lot size</Term></dt><dd className="mt-0.5 font-semibold">{company.lotSize ? `${company.lotSize.toLocaleString("en-IN")} shares` : "On request"}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Minimum investment</dt><dd className="mt-0.5 font-semibold">{f.minInvestment === null ? "On request" : inr(f.minInvestment, 0)}</dd></div>
        </dl>
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            {/* Green to buy, red to sell: the broker convention the user asked for (Dec 2026). Actions, not ratings. */}
            <Button asChild className="min-h-11 bg-gain text-white hover:bg-gain/90 dark:text-black">
              <a href={dealLink(company.name, "buy")} target="_blank" rel="noopener noreferrer">Buy</a>
            </Button>
            <Button asChild className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90">
              <a href={dealLink(company.name, "sell")} target="_blank" rel="noopener noreferrer">Sell</a>
            </Button>
          </div>
          <Button asChild variant="outline" className="min-h-11">
            <a href={`https://wa.me/${BRAND.whatsapp}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="size-4" aria-hidden="true" /> Contact for live price and availability
            </a>
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <a href={`tel:${BRAND.phone.href}`}><Phone className="size-4" aria-hidden="true" /> Call {BRAND.phone.display}</a>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

type Figure = [label: string, value: string, reported?: boolean];

/** Our own market cap and P/E when computable; otherwise (and for the other ratios) the figures as reported. */
function figureItems(company: UnlistedCompany, details: UnlistedDetails | null, profile: Profile | null): Figure[] {
  const f = unlistedFigures(company, details);
  const v = profile?.valuation ?? null;
  const pf = profile?.facts;
  const isin = details?.isin ?? null;
  const returns = returnRatios(details?.financials ?? [], pf ?? null);
  const num = (n: number | null | undefined, digits = 1) => (n == null ? null : n.toFixed(digits));
  const items: Array<Figure | null> = [
    f.marketCapCr !== null ? ["Market cap", crore(f.marketCapCr)] : v?.market_cap_cr != null ? ["Market cap", crore(v.market_cap_cr), true] : null,
    f.pe !== null ? ["P/E ratio", f.pe.toFixed(1)] : v?.pe != null ? ["P/E ratio", v.pe.toFixed(1), true] : null,
    num(v?.pb) ? ["P/B ratio", num(v?.pb) as string, true] : null,
    returns.roe === null ? null : ["ROE", pct(returns.roe), true],
    returns.debtToEquity === null ? null : ["Debt to equity", returns.debtToEquity.toFixed(2), true],
    f.high52 !== null ? ["52W High", inr(f.high52)] : null,
    f.low52 !== null ? ["52W Low", inr(f.low52)] : null,
    // Company facts carries the ISIN whenever there is a profile.
    isin && !profile ? ["ISIN", isin] : null,
  ];
  return items.filter((i): i is Figure => i !== null);
}

function KeyFigures({ company, details, profile }: { company: UnlistedCompany; details: UnlistedDetails | null; profile: Profile | null }) {
  const items = figureItems(company, details, profile);
  if (items.length === 0) return null;
  return (
    <Card><CardContent className="space-y-3 p-5 md:p-6">
      <h2 className="text-h3">Key figures</h2>
      <TileGrid as="dl" plain phone={2} tablet={3} desktop={2} className="text-sm">
        {items.map(([label, value, reported]) => (
          <div key={label}><dt className="text-xs text-muted-foreground"><AutoTerm>{label}</AutoTerm>{reported ? " *" : ""}</dt><dd className="mt-1 font-semibold tabular-nums break-words">{value}</dd></div>
        ))}
      </TileGrid>
      {items.some((i) => i[2]) && <p className="text-xs text-muted-foreground">Figures marked * are as reported in the company's latest filings.</p>}
    </CardContent></Card>
  );
}

/** The table header says ₹ crore, so cells are bare one-decimal numbers. */
const tableCrore = formatTableCrore;

function Financials({ details }: { details: UnlistedDetails }) {
  if (details.financials.length === 0) return null;
  const years = details.financials;
  type Row = [label: string, cell: (y: UnlistedDetails["financials"][number], i: number) => string];
  const all: Row[] = [
    ["Revenue", (y) => tableCrore(y.revenue)],
    ["Revenue growth", (y, i) => pct(growthPct(y.revenue, years[i + 1]?.revenue))],
    ["EBITDA", (y) => tableCrore(y.ebitda)],
    ["EBITDA margin", (y) => pct(shareOfRevenue(y.ebitda, y.revenue))],
    ["Net profit", (y) => tableCrore(y.pat)],
    ["Net margin", (y) => pct(shareOfRevenue(y.pat, y.revenue))],
    ["EPS", (y) => (y.eps === null ? "–" : formatEps(y.eps))],
    ["Net worth", (y) => tableCrore(y.net_worth)],
    ["Borrowings", (y) => tableCrore(y.borrowings)],
    ["ROE", (y) => pct(returnOnEquity(y))],
    ["ROCE", (y) => pct(returnOnCapital(y))],
  ];
  // A lender files no revenue or EBITDA the way a factory does: a row of dashes says nothing.
  const rows = all.filter(([, cell]) => years.some((y, i) => cell(y, i) !== "–"));
  return (
    <section aria-labelledby="fin-h" className="space-y-3">
      <h2 id="fin-h" className="text-h3">Financials</h2>
      <p className="text-sm text-muted-foreground">Annual figures from the company's filed accounts, financial years ending March.</p>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table aria-labelledby="fin-h" className="w-full min-w-max text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr><th scope="col" className="px-4 py-2.5 text-left font-medium">₹ crore</th>{years.map((y) => <th key={y.year} scope="col" className="px-4 py-2.5 text-right font-medium">FY{String(y.year).slice(2)}</th>)}</tr>
          </thead>
          <tbody className="divide-y">
            {rows.map(([label, cell]) => (
              <tr key={label}><th scope="row" className="whitespace-nowrap px-4 py-2.5 text-left font-medium"><AutoTerm>{label}</AutoTerm></th>{years.map((y, i) => <td key={y.year} className="px-4 py-2.5 text-right tabular-nums">{cell(y, i)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Shareholding({ title, holders }: { title: string; holders: Array<{ name: string; pct: number }> }) {
  if (holders.length === 0) return null;
  return (
    <section aria-labelledby="sh-h" className="space-y-3">
      <h2 id="sh-h" className="text-h3">{title}</h2>
      <ul className="space-y-2.5 rounded-xl border bg-card p-4 md:p-5">
        {holders.map((h) => (
          <li key={h.name} className="text-sm">
            <div className="flex justify-between gap-4"><span className="min-w-0 break-words">{h.name}</span><span className="shrink-0 tabular-nums font-semibold">{h.pct.toFixed(2)}%</span></div>
            <span aria-hidden className="mt-1 block h-1.5 overflow-hidden rounded-pill bg-muted"><span className="block h-full rounded-pill bg-secondary" style={{ width: `${Math.min(100, h.pct)}%` }} /></span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The company's IPO page, once it has filed: the same company, now with a prospectus and dates. */
function IpoLink({ ipo }: { ipo: Ipo }) {
  return (
    <Link to={`/ipo/${ipo.slug}`} className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-secondary/40 px-4 py-3 hover:bg-secondary/5">
      <span className="flex items-center gap-2 font-semibold"><Rocket className="size-4" aria-hidden="true" /> This company has an IPO: dates, price band and prospectus</span>
      <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
    </Link>
  );
}

/**
 * One unlisted company: estimated market price and its date (or, once listed, a link to its stock page), key figures, price history,
 * financials, shareholding and how to deal. Prices come from the firm's own unlisted
 * dealing services, which the site deliberately does not name; availability is never
 * shown: the desk confirms the live price and availability on request.
 */
export default function UnlistedCompanyPage() {
  const { slug = "" } = useParams();
  const companies = useUnlistedCompanies();
  const detailsQuery = useUnlistedDetails(slug);
  const company = companies.data?.find((c) => c.slug === slug) ?? null;
  const details = detailsQuery.data ?? null;
  const profileQuery = useUnlistedProfile(slug, details?.isin);
  const profile = profileQuery.data ?? null;
  const news = useUnlistedNews(slug);
  const registers = useUnlistedRegisters(slug).data ?? null;
  const links = useCompanyLinks("unlisted", slug);
  const filingsQuery = useUnlistedIpoFilings(slug, company?.name);
  const filings = filingsQuery.data ?? null;
  // Two spellings of one company share a page: an alias slug moves to the merged one.
  const canonical = canonicalKey(slug);
  // The company shows once prices load; details (about, financials, news) fill in after.
  const loading = companies.isLoading;
  const state = loading ? "loading" : company ? "ready" : "missing";
  const collected = details?.price_series ?? [];
  // A price feed without a history of its own: the estimates stored here day by day.
  const own = useUnlistedPriceHistory(slug, !detailsQuery.isLoading && collected.length <= MIN_CHART_POINTS).data ?? [];
  const series = collected.length > MIN_CHART_POINTS ? collected : own;
  // Draw the chart only when its history has at least two valid points, so no placeholder appears and vanishes.
  const drawable = series.length > MIN_CHART_POINTS && rangeSummary(priceRange(series, "all")) !== null;
  const baseAbout = company?.own?.description ? [company.own.description] : details?.about ?? [];
  const fullAbout = realParagraphs(profile ? [...baseAbout, ...extraAbout(baseAbout, profile.summary)] : baseAbout);
  // The company's own one-line description only when nothing else says what it does.
  const about = fullAbout.length > 0 ? fullAbout : realParagraphs(profile?.web_description ? [profile.web_description] : []);
  const holders = details?.shareholding
    ? { title: `Shareholding, ${details.shareholding.year}`, list: details.shareholding.holders }
    : { title: "Shareholding", list: (profile?.shareholding ?? []).map((h) => ({ name: h.holder, pct: h.pct })) };
  const siteAbout = profile?.site_about ?? null;
  // Said only once every source has answered, so it never flashes up before the data does.
  const littleKnown = about.length === 0 && !siteAbout && !details?.financials.length && !profile?.statements && !filings
    && ![detailsQuery, profileQuery, filingsQuery].some((q) => q.isLoading);
  const ipos = useQuery({ queryKey: ["home-ipo-board"], queryFn: () => getIpos(), staleTime: 5 * 60_000 });
  const ipo = ipos.data?.find((i) => companyKey(i.name) === slug) ?? null;
  const listing: Listing | null = company?.listedSymbol ? { symbol: company.listedSymbol } : ipo?.status === "listed" ? { ipo } : null;
  const listedAs = listing === null ? null : "symbol" in listing ? `NSE (${listing.symbol})` : exchangeOf(listing.ipo);
  const sector = company?.sector ?? profile?.facts.sector ?? null;
  const title = !company ? "Unlisted share" : listedAs ? `${company.name}: Now Listed on ${listedAs}` : unlistedPageTitle(company);
  const description = company && listedAs
    ? `${company.name} is now listed on ${listedAs}. Company background, financials and shareholding from its unlisted years.`
    : company
    ? unlistedMetaDescription(company)
    : "Unlisted and pre-IPO shares: estimated prices, financials and how to buy.";
  const crumbs = [{ name: "Home", url: "/" }, { name: "Unlisted Space", url: "/unlisted-space" }, { name: company?.name ?? "Company" }];

  if (canonical !== slug) return <Navigate to={`/unlisted-space/${canonical}`} replace />;

  return (
    <PageTransition>
      <SEOHead title={title} description={description} noindex={!company} breadcrumbs={crumbs} faqItems={company && !listing ? faqFor(company).map((f) => ({ question: f.q, answer: f.a })) : undefined} />
      <Header />
      {/* "ready" only once the company has rendered: the prerender waits for it (scripts/lib/unlisted-routes.mjs). */}
      <main className={COMPANY_MAIN} data-unlisted-state={state}>
        <VisibleBreadcrumbs inset items={crumbs} />
        {state === "loading" ? (
          <LoadingNotice label="Loading company" slowHint="Collecting the price, financials and shareholding." />
        ) : !company ? (
          <Card><CardContent className="space-y-3 p-6">
            <h1 className="text-h3">We could not find that company</h1>
            <p className="text-sm text-muted-foreground">It may have listed on an exchange or left the unlisted market. Browse the full list instead.</p>
            <Button asChild variant="outline"><Link to="/unlisted-space#companies"><ArrowLeft className="size-4" aria-hidden="true" /> All unlisted companies</Link></Button>
          </CardContent></Card>
        ) : (
          <div className={COMPANY_STACK}>
            <div className="space-y-4">
            <header className="flex items-center gap-4">
              <CompanyLogo name={company.name} symbol={company.listedSymbol} fallbackSymbol={`unlisted-${company.slug}`} size="lg" />
              <div className="min-w-0">
                <p className="text-sm text-muted-foreground">{listing ? "Now listed" : "Unlisted share"}{sector ? ` · ${sector}` : ""}</p>
                <h1 className="text-h2 break-words">{company.name}{!listing && <span className="font-medium text-muted-foreground"> unlisted share price</span>}</h1>
              </div>
            </header>
            <p className="rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              Information only, not a recommendation to buy or sell. Prices are estimates. Unlisted shares are not traded on a stock exchange and are not covered by exchange investor-protection funds.
            </p>
            </div>

            <div className="grid gap-6 md:gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
              <div className={`order-2 min-w-0 lg:order-1 ${COMPANY_STACK}`}>
                {ipo && !(listing && "ipo" in listing) && <IpoLink ipo={ipo} />}
                {drawable && company && (
                  <section aria-labelledby="chart-h">
                    {/* Same height as the chart's heading, facts and plot, so the page does not move when it loads. */}
                    <Suspense fallback={<div className="rounded-xl bg-muted/40" style={{ height: UNLISTED_CHART_HEIGHT + 190 }} aria-hidden />}>
                      <UnlistedPriceChart key={company.slug} series={series} companyName={company.name} estimate={company.indicative ? { date: company.indicative.asOf, price: company.indicative.price } : null} />
                    </Suspense>
                  </section>
                )}
                {about.length > 0 && (
                  <section aria-labelledby="about-h" className="space-y-3">
                    <h2 id="about-h" className="text-h3">About the company</h2>
                    {aboutBlocks(about).map((b, i) => (b.kind === "heading"
                      ? <h3 key={i} className="pt-2 text-base font-semibold text-foreground">{b.text}</h3>
                      : b.kind === "list"
                      ? <ul key={i} className="list-disc space-y-1.5 pl-5 text-muted-foreground marker:text-muted-foreground/70">{b.items.map((item, j) => <li key={j}>{item}</li>)}</ul>
                      : <p key={i} className="text-muted-foreground">{b.text}</p>))}
                    {/* Wikipedia text is CC BY-SA: credited and linked whenever it is shown. */}
                    {profile?.about_source && about.some((p) => profile.summary.includes(p)) && (
                      <p className="text-xs text-muted-foreground">
                        Part of this text is from{" "}
                        <a href={profile.about_source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">
                          {profile.about_source.name}
                        </a>
                        , {profile.about_source.licence}.
                      </p>
                    )}
                  </section>
                )}
                {siteAbout && <SiteAbout about={siteAbout} standalone={about.length === 0} />}
                {littleKnown && <LittleKnown companyName={company.name} investorPage={profile?.investor_page ?? null} />}
                {news.data && <CompanyNews key={company.slug} stories={news.data} companyName={company.name} />}
                {filings && <IpoFilings company={filings} />}
                {profile && <CompanyFacts profile={profile} isin={details?.isin ?? null} hasOfferDocument={filings !== null} report={registers?.report ?? null} />}
                <RegisterFacts registers={registers} profileCin={profile?.facts.cin ?? null} />
                {profile && <StrengthsRisks profile={profile} />}
                {details && <Financials details={details} />}
                {profile && <ProfileStatements profile={profile} withRatios={!details?.financials.length} />}
                <ReportFigures report={registers?.report ?? null} />
                {profile && <BoardAndManagement profile={profile} />}
                <Shareholding title={holders.title} holders={holders.list} />
                {links && <NamedInFilings links={links.namedBy} name={company.name} />}
                <SameBusiness company={company} companies={companies.data ?? []} />
              </div>
              {/* Sticky with the price and the buttons always in view. On a short screen it sits higher, so its last rows show too. */}
              <aside className="order-1 space-y-4 lg:order-2 lg:sticky lg:top-24 lg:self-start lg:[@media(max-height:780px)]:-top-20">
                {listing ? <ListedPanel company={company} listing={listing} /> : <PricePanel company={company} details={details} />}
                <KeyFigures company={company} details={details} profile={profile} />
              </aside>
            </div>

            {!listing && <FAQ embedded title={`${company.name} unlisted shares: common questions`} items={faqFor(company)} />}
          </div>
        )}
      </main>
      <WhatsAppButton />
      <Footer />
    </PageTransition>
  );
}
