import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import PageHeader from "@/components/PageHeader";
import SEOHead from "@/components/SEOHead";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { GLOSSARY, GLOSSARY_CATEGORIES, getTerm, type GlossaryCategory, type GlossaryTerm } from "@/lib/glossary";

const SORTED = [...GLOSSARY].sort((a, b) => a.term.localeCompare(b.term, "en", { sensitivity: "base" }));
const letterOf = (t: GlossaryTerm) => (/^[a-z]/i.test(t.term) ? t.term[0].toUpperCase() : "#");
const LETTERS = ["#", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
const present = new Set(SORTED.map(letterOf));
const categoryLabel = (id: GlossaryCategory) => GLOSSARY_CATEGORIES.find((c) => c.id === id)?.label ?? id;
const crumbs = [{ name: "Home", url: "/" }, { name: "Learn", url: "/learn" }, { name: "Glossary" }];

const chip = (on: boolean) =>
  `rounded-full border px-3 py-2 text-xs font-medium transition-colors md:py-1.5 ${
    on ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:bg-muted hover:text-foreground"
  }`;

function TermCard({ t }: { t: GlossaryTerm }) {
  return (
    <Card id={t.id} className="scroll-mt-24 p-4 target:ring-2 target:ring-ring">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="font-heading text-lg font-semibold">{t.term}</h3>
        <span className="text-xs text-muted-foreground">{categoryLabel(t.category)}</span>
      </div>
      <p className="mt-1 text-sm font-medium text-foreground/90">{t.short}</p>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t.long}</p>
      {t.formula && (
        <p className="mt-3 rounded-md bg-muted px-3 py-2 font-mono text-xs text-foreground/90">{t.formula}</p>
      )}
      {t.related.length > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          Related:{" "}
          {t.related.map((id, i) => (
            <span key={id}>
              {i > 0 && ", "}
              <a href={`#${id}`} className="inline-block py-1 text-primary underline underline-offset-2">{getTerm(id)?.term ?? id}</a>
            </span>
          ))}
        </p>
      )}
    </Card>
  );
}

export default function GlossaryPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const cat = (params.get("cat") ?? "") as GlossaryCategory | "";

  const update = (key: "q" | "cat", value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return SORTED.filter(
      (t) => (!cat || t.category === cat) && (!needle || `${t.term} ${t.short} ${t.long}`.toLowerCase().includes(needle)),
    );
  }, [q, cat]);

  const groups = useMemo(() => {
    const m = new Map<string, GlossaryTerm[]>();
    for (const t of shown) m.set(letterOf(t), [...(m.get(letterOf(t)) ?? []), t]);
    return LETTERS.filter((l) => m.has(l)).map((l) => ({ letter: l, terms: m.get(l)! }));
  }, [shown]);
  const shownLetters = new Set(groups.map((g) => g.letter));

  return (
    <div className="min-h-svh bg-background">
      <SEOHead
        title="Stock Market Glossary: Terms Explained in Plain English"
        description="Plain-English meanings of P/E, ROE, open interest, PCR, GMP, repo rate, NAV and 140+ other market terms used on Rajat Finance. Educational, not advice."
        breadcrumbs={crumbs}
        jsonLd={{
          "@type": "DefinedTermSet",
          "name": "Rajat Finance market glossary",
          "url": "https://www.sphpnp.com/learn/glossary",
          "inLanguage": "en-IN",
          "hasDefinedTerm": SORTED.map((t) => ({
            "@type": "DefinedTerm",
            "name": t.term,
            "description": t.short,
            "url": `https://www.sphpnp.com/learn/glossary#${t.id}`,
            "inDefinedTermSet": "https://www.sphpnp.com/learn/glossary",
          })),
        }}
      />
      <Header />
      <VisibleBreadcrumbs items={crumbs} />
      <main className="container mx-auto px-4 py-8 max-sm:pt-4">
        <PageHeader eyebrow="Learn"
          title="Market glossary"
          description={`${GLOSSARY.length} terms from this site, in plain words. These are definitions for learning, not advice or a view on any stock.`}
        />

        <div className="mt-2 space-y-4">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              aria-label="Search the glossary"
              placeholder="Search terms, e.g. P/E or open interest"
              value={q}
              onChange={(e) => update("q", e.target.value)}
              className="pl-9"
            />
          </div>

          <div role="group" aria-label="Category" className="flex flex-wrap gap-1.5">
            <button type="button" aria-pressed={!cat} onClick={() => update("cat", "")} className={chip(!cat)}>All</button>
            {GLOSSARY_CATEGORIES.map((c) => (
              <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => update("cat", c.id)} className={chip(cat === c.id)}>
                {c.label}
              </button>
            ))}
          </div>

          <nav aria-label="Jump to letter" className="flex flex-wrap gap-1">
            {LETTERS.filter((l) => present.has(l)).map((l) =>
              shownLetters.has(l) ? (
                <a key={l} href={`#letter-${l === "#" ? "num" : l}`} className="grid h-9 w-9 place-items-center rounded-md border border-border text-sm font-medium hover:bg-muted">{l}</a>
              ) : (
                <span key={l} aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-md text-sm text-muted-foreground/40">{l}</span>
              ),
            )}
          </nav>
        </div>

        <p className="mt-6 text-sm text-muted-foreground" role="status">
          {shown.length === 0 ? "No terms match. Try a shorter search or another category." : `${shown.length} ${shown.length === 1 ? "term" : "terms"}`}
        </p>

        <div className="mt-4 space-y-8">
          {groups.map((g) => (
            <section key={g.letter} id={`letter-${g.letter === "#" ? "num" : g.letter}`} aria-label={`Terms starting with ${g.letter}`} className="scroll-mt-24">
              <h2 className="mb-3 text-h3 text-muted-foreground">{g.letter}</h2>
              <div className="grid gap-4 md:grid-cols-2">
                {g.terms.map((t) => <TermCard key={t.id} t={t} />)}
              </div>
            </section>
          ))}
        </div>

        <p className="mt-10 text-sm text-muted-foreground">
          Looking for longer guides? See the <Link to="/learn" className="text-primary underline underline-offset-2">Learning Center</Link>.
        </p>
      </main>
      <Footer />
    </div>
  );
}
