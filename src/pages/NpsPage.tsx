import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, Landmark } from "lucide-react";
import Header from "@/components/Header";
import PageHeader, { HeaderStat } from "@/components/PageHeader";
import Footer from "@/components/Footer";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import SEOHead from "@/components/SEOHead";
import WhatsAppButton from "@/components/WhatsAppButton";
import FAQ from "@/components/FAQ";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { segmentItem, segmentTrack } from "@/components/ui/segmented";
import { shortDate } from "@/lib/market-data";
import { ASSET_CLASS, NPS_GROUPS, PLAN_LABEL, loadNpsSchemes, npsDisplayName, type AssetClass, type NpsGroup, type NpsPlan, type NpsScheme } from "@/lib/nps";

type SortKey = "ret_1d" | "ret_1m" | "ret_3m" | "ret_6m" | "ret_1y" | "ret_3y";
const SORTS: { key: SortKey; label: string }[] = [
  { key: "ret_1d", label: "1D" }, { key: "ret_1m", label: "1M" }, { key: "ret_3m", label: "3M" },
  { key: "ret_6m", label: "6M" }, { key: "ret_1y", label: "1Y" }, { key: "ret_3y", label: "3Y" },
];
const GROUP_LABEL: Partial<Record<NpsGroup, string>> = {
  "Tier II tax saver": "Tax saver", "Multiple scheme framework": "Fund-house schemes", "NPS Vatsalya": "Vatsalya", "Tier II composite": "Composite",
};
const TIERED = new Set<NpsGroup>(["Tier I", "Tier II"]);

const pct = (v: number | null) => (v === null ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`);
const tone = (v: number | null) => (v === null ? "text-muted-foreground" : v >= 0 ? "text-gain" : "text-destructive");

/**
 * /nps: every National Pension System scheme from NPS Trust's daily NAV file,
 * by tier, asset class and plan. Returns come from the NAVs stored each day, so
 * a period's column fills in once that much history is held. Research only:
 * nothing here opens or changes an NPS account.
 */
export default function NpsPage() {
  const [group, setGroup] = useState<NpsGroup>("Tier I");
  const [asset, setAsset] = useState<AssetClass>("E");
  const [plan, setPlan] = useState<NpsPlan>("regular");
  const [sort, setSort] = useState<SortKey | "pfm">("pfm");
  const schemes = useQuery({ queryKey: ["nps-schemes"], queryFn: loadNpsSchemes, staleTime: 60 * 60_000 });
  const all = useMemo(() => schemes.data ?? [], [schemes.data]);

  const inGroup = useMemo(() => all.filter((s) => s.scheme_group === group), [all, group]);
  const assets = useMemo(() => (["E", "C", "G", "A"] as AssetClass[]).filter((a) => inGroup.some((s) => s.asset_class === a)), [inGroup]);
  const activeAsset = TIERED.has(group) ? (assets.includes(asset) ? asset : assets[0]) : null;
  const plans = useMemo(() => (["regular", "direct", "gs"] as NpsPlan[]).filter((p) => inGroup.some((s) => s.plan === p && (!activeAsset || s.asset_class === activeAsset))), [inGroup, activeAsset]);
  const activePlan = plans.includes(plan) ? plan : plans[0];

  const rows = useMemo(() => {
    const list = inGroup.filter((s) => (!activeAsset || s.asset_class === activeAsset) && s.plan === activePlan);
    const byName = (a: NpsScheme, b: NpsScheme) => a.pfm_short.localeCompare(b.pfm_short) || a.scheme_name.localeCompare(b.scheme_name);
    return [...list].sort(sort === "pfm" ? byName : (a, b) => (b[sort] ?? -Infinity) - (a[sort] ?? -Infinity) || byName(a, b));
  }, [inGroup, activeAsset, activePlan, sort]);

  const navDate = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of all) counts.set(s.nav_date, (counts.get(s.nav_date) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  }, [all]);
  const historyFrom = useMemo(() => all.map((s) => s.history_from).sort()[0] ?? "", [all]);
  const longest = SORTS.filter((s) => all.some((r) => r[s.key] !== null)).at(-1)?.label ?? null;
  const phoneSort: SortKey = sort === "pfm" ? "ret_1d" : sort;

  const crumbs = [{ name: "Home", url: "/" }, { name: "NPS" }];
  const faq = [
    { q: "Where does this data come from?", a: "NPS Trust's daily NAV file, published for every scheme of every pension fund manager. The site stores each day's NAVs and works out returns from them." },
    { q: "Why are some return columns empty?", a: `NPS Trust publishes only the latest NAV each day, so history on this site builds up from ${historyFrom ? shortDate(historyFrom) : "the first day it was collected"}. A return over a period appears once that much history is held, and is never estimated before then.` },
    { q: "What are schemes E, C, G and A?", a: "The asset classes an NPS subscriber can choose under active choice: E invests in equity, C in corporate debt, G in government securities and A in alternative assets such as REITs and InvITs. NPS Trust discontinued Scheme A from 16 January 2026." },
    { q: "What is the difference between Tier I and Tier II?", a: "Tier I is the retirement account, with tax benefits and limits on withdrawal before 60. Tier II is a voluntary savings account with no lock-in, except the Tier II tax saver scheme, which has a three-year lock-in." },
    { q: "What are PoP, direct and government-subscriber plans?", a: "NPS Trust publishes a separate NAV for subscribers who joined through a Point of Presence (PoP), for those who joined directly, and, in Tier I, for government-sector subscribers who chose their own scheme (GS). Pick the one that matches how your account was opened." },
  ];

  return (
    <div className="min-h-svh bg-background">
      <SEOHead
        title="NPS NAV and Returns: Every Pension Fund Scheme"
        description="Daily NAVs for every NPS scheme, Tier I and Tier II, equity, corporate and government debt, from NPS Trust. Compare all ten pension fund managers."
        breadcrumbs={crumbs}
        faqItems={faq.map((f) => ({ question: f.q, answer: f.a }))}
        jsonLd={{
          "@type": "Dataset",
          name: "National Pension System scheme NAVs",
          description: "Daily net asset values for every National Pension System scheme of every pension fund manager, from NPS Trust, with returns computed from the stored history.",
          url: "https://www.sphpnp.com/nps",
          ...(navDate ? { dateModified: navDate } : {}),
          isBasedOn: "https://npstrust.org.in/",
          creator: { "@type": "Organization", name: "Rajat Finance", url: "https://www.sphpnp.com" },
          license: "https://www.sphpnp.com/terms",
          isAccessibleForFree: true,
          spatialCoverage: "India",
          variableMeasured: ["NAV", "1-day change", "1-month return", "1-year return"],
        }}
      />
      <Header />
      <VisibleBreadcrumbs items={crumbs} />
      <main className="container mx-auto px-4 py-8" data-list-state={schemes.isLoading ? "loading" : "ready"}>
        <PageHeader
          className="mb-8"
          eyebrow={<><Landmark className="h-3.5 w-3.5" aria-hidden /> National Pension System</>}
          title="NPS scheme NAVs and returns"
          description="Every scheme of the ten pension fund managers, from NPS Trust's daily NAV file, by tier, asset class and plan."
        >
          {navDate && <HeaderStat label="NAVs as of" value={shortDate(navDate)} />}
          {all.length > 0 && <HeaderStat label="Schemes" value={all.length.toLocaleString("en-IN")} />}
          {all.length > 0 && <HeaderStat label="Fund managers" value={String(new Set(all.map((s) => s.pfm_short)).size)} />}
        </PageHeader>

        <div role="group" aria-label="Scheme group" className={`${segmentTrack} max-w-full overflow-x-auto`}>
          {NPS_GROUPS.filter((g) => all.length === 0 || all.some((s) => s.scheme_group === g)).map((g) => (
            <button key={g} type="button" aria-pressed={group === g} className={`${segmentItem(group === g)} whitespace-nowrap`} onClick={() => setGroup(g)}>{GROUP_LABEL[g] ?? g}</button>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          {activeAsset && (
            <ul className="flex flex-wrap gap-2" aria-label="Asset class">
              {assets.map((a) => (
                <li key={a}>
                  <button type="button" aria-pressed={activeAsset === a} onClick={() => setAsset(a)} title={ASSET_CLASS[a].desc}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${activeAsset === a ? "border-secondary bg-secondary/10 text-secondary" : "border-border text-muted-foreground hover:border-secondary/40 hover:text-foreground"}`}>
                    {ASSET_CLASS[a].name}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {plans.length > 1 && (
            <div role="group" aria-label="Plan" className={segmentTrack}>
              {plans.map((p) => <button key={p} type="button" aria-pressed={activePlan === p} className={segmentItem(activePlan === p)} onClick={() => setPlan(p)}>{PLAN_LABEL[p]}</button>)}
            </div>
          )}
        </div>
        {activeAsset && <p className="mt-2 text-xs text-muted-foreground">{ASSET_CLASS[activeAsset].desc}</p>}

        <section aria-labelledby="nps-schemes" className="mt-5">
          <h2 id="nps-schemes" className="sr-only">{GROUP_LABEL[group] ?? group} schemes</h2>
          {schemes.isLoading ? <Skeleton className="h-96 w-full" /> : schemes.isError ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">NPS data could not be loaded. Please try again shortly.</Card>
          ) : (
            <>
              <div role="group" aria-label="Sort by" className={`${segmentTrack} mb-3 sm:hidden`}>
                {SORTS.map((s) => <button key={s.key} type="button" aria-pressed={phoneSort === s.key} className={segmentItem(phoneSort === s.key)} onClick={() => setSort(s.key)}>{s.label}</button>)}
              </div>
              <Card className="overflow-x-auto p-0">
                <table className="w-full text-sm sm:min-w-[760px]">
                  <thead className="bg-muted/40 text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" aria-sort={sort === "pfm" ? "ascending" : undefined} className="px-4 py-2.5 text-left font-medium">
                        <button type="button" onClick={() => setSort("pfm")} className={`-my-1 inline-flex min-h-8 items-center hover:text-foreground ${sort === "pfm" ? "text-foreground" : ""}`}>Fund manager</button>
                      </th>
                      <th scope="col" className="hidden px-3 py-2.5 text-right font-medium sm:table-cell">NAV (₹)</th>
                      {SORTS.map((s) => (
                        <th key={s.key} scope="col" aria-sort={sort === s.key ? "descending" : undefined} className={`px-3 py-2.5 text-right font-medium ${phoneSort === s.key ? "" : "hidden sm:table-cell"}`}>
                          <button type="button" onClick={() => setSort(s.key)} className={`-my-1 inline-flex min-h-8 items-center gap-0.5 hover:text-foreground ${sort === s.key ? "text-foreground" : ""}`}>
                            {s.label}{sort === s.key && <ArrowDown className="h-3 w-3" aria-hidden />}
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((s) => (
                      <tr key={s.scheme_id} className="border-t hover:bg-muted/30">
                        <th scope="row" className="px-4 py-2.5 text-left font-normal">
                          <span className="font-medium">{s.pfm_short}</span>
                          <span className="block text-xs text-muted-foreground">
                            {npsDisplayName(s.scheme_name, s.scheme_group, s.asset_class)}
                            <span className="sm:hidden"> · ₹{s.nav.toLocaleString("en-IN", { maximumFractionDigits: 4 })}</span>
                          </span>
                        </th>
                        <td className="hidden px-3 py-2.5 text-right tabular-nums sm:table-cell">{s.nav.toLocaleString("en-IN", { maximumFractionDigits: 4 })}</td>
                        {SORTS.map((k) => <td key={k.key} className={`px-3 py-2.5 text-right tabular-nums ${tone(s[k.key])} ${phoneSort === k.key ? "font-semibold" : "hidden sm:table-cell"}`}>{pct(s[k.key])}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {rows.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">No schemes in this group yet.</p>}
              </Card>
              <p className="mt-2 text-xs text-muted-foreground">
                NAV-based, before tax and charges. Up to a year the change is absolute; 3Y is annualised.
                {historyFrom && ` NAV history on this site starts ${shortDate(historyFrom)}, so ${longest ? `returns beyond ${longest} fill in as it grows` : "return columns fill in as it grows"}; a dash means not enough history yet.`}
              </p>
            </>
          )}
        </section>

        <section aria-labelledby="nps-classes" className="mt-12">
          <h2 id="nps-classes" className="text-h3">The four asset classes</h2>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(Object.keys(ASSET_CLASS) as AssetClass[]).map((a) => (
              <Card key={a} className="p-4">
                <dt className="font-semibold">{ASSET_CLASS[a].name}</dt>
                <dd className="mt-1 text-sm text-muted-foreground">{ASSET_CLASS[a].desc}</dd>
              </Card>
            ))}
          </dl>
          <p className="mt-4 text-sm text-muted-foreground">
            Compare NPS with ELSS, PPF and the other deductions on <Link to="/tax-saving-investments" className="font-medium text-secondary hover:underline">tax-saving investments</Link>.
          </p>
        </section>

        <p className="mt-8 rounded-md bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
          NPS returns are market-linked and not guaranteed. Past performance is not a guide to future returns. Data from NPS Trust; not investment advice.
        </p>
      </main>
      <FAQ title="NPS: common questions" subtitle="About the schemes and the data on this page." items={faq} />
      <Footer />
      <WhatsAppButton />
    </div>
  );
}
