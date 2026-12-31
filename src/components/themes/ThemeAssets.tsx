import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import type { ThemeLinks } from "@/data/themes";
import { etfPath } from "@/lib/etf-page";
import { signedPercent } from "@/lib/format-market";
import { STAGE_LABEL } from "@/lib/ipo-pipeline";
import { cleanFundName } from "@/lib/mutual-funds";
import type { ThemeAssets as Assets } from "@/lib/themes";
import { priceChange, trustPath } from "@/lib/trusts";
import { stockHref } from "@/lib/world-stocks";

type Item = { key: string; name: string; href: string; note?: ReactNode };
type Group = { title: string; about: string; items: Item[] };

const overYear = (v: number | null) => (v === null ? undefined : <>{signedPercent(v, 1)} <span className="sr-only">over a year</span></>);

/** Every other page on the site that touches the field, grouped by kind. */
export function groupsOf(assets: Assets, commodities: ThemeLinks["commodities"]): Group[] {
  return [
    { title: "Exchange traded funds", about: "1-year price change", items: assets.etfs.map((e) => ({ key: e.symbol, name: e.name, href: etfPath(e.symbol), note: overYear(e.ret_1y) })) },
    { title: "Mutual funds", about: "1-year return, direct plan", items: assets.funds.map((f) => ({ key: f.slug, name: cleanFundName(f.scheme_name), href: `/mutual-funds/${f.slug}`, note: overYear(f.ret_1y) })) },
    { title: "Infrastructure trusts", about: "1-year price change, payouts left out", items: assets.trusts.map((t) => ({ key: t.symbol, name: t.name, href: trustPath(t.symbol), note: overYear(priceChange(t)) })) },
    { title: "Bonds on NSE", about: "How many each borrower has listed", items: assets.bonds.map((b) => ({ key: b.issuer, name: b.issuer, href: `/bonds/company?q=${encodeURIComponent(b.issuer)}`, note: b.bonds })) },
    { title: "IPOs filed with SEBI", about: "How far each has come", items: assets.ipos.map((c) => ({ key: c.key, name: c.name, href: c.ipo_slug ? `/ipo/${c.ipo_slug}` : `/ipo-pipeline?q=${encodeURIComponent(c.name)}`, note: STAGE_LABEL[c.stage] })) },
    { title: "Raw materials", about: "What each is used for", items: commodities.map((c) => ({ key: c.name, name: c.name, href: c.href, note: c.why })) },
    { title: "Companies abroad", about: "1-year price change", items: assets.abroad.map((s) => ({ key: s.symbol, name: s.name, href: stockHref(s), note: overYear(s.year) })) },
  ].filter((g) => g.items.length > 0);
}

export default function ThemeAssets({ assets, commodities }: { assets: Assets; commodities: ThemeLinks["commodities"] }) {
  const groups = groupsOf(assets, commodities);
  if (groups.length === 0) return null;
  return (
    <section aria-labelledby="elsewhere" className="mt-12">
      <SectionHeader compact id="elsewhere" title="Funds, bonds, IPOs and companies abroad" description="Everything else on this site that touches the same field." />
      <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {groups.map((g) => (
          <Card key={g.title} className="break-inside-avoid p-5">
            <h3 className="font-semibold">{g.title}</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">{g.about}</p>
            <ul className="mt-3 divide-y text-sm">
              {g.items.map((i) => (
                <li key={i.key} className="relative flex items-baseline justify-between gap-4 py-2">
                  <Link to={i.href} className="row-link min-w-0 break-words underline-offset-4 hover:text-secondary hover:underline">{i.name}</Link>
                  {i.note !== undefined && <span className="max-w-[55%] shrink-0 text-right text-xs tabular-nums text-muted-foreground">{i.note}</span>}
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </section>
  );
}
