import { ExternalLink } from "lucide-react";
import { Card } from "@/components/ui/card";
import { SectionHeading } from "@/components/markets/chart-kit";
import Figures from "@/components/world/Figures";
import { useStackTable } from "@/hooks/use-stack-table";
import { shortDate } from "@/lib/market-data";
import { bigDollars, plain, type Profile } from "@/lib/world-instruments";

const whole = (v: number) => v.toLocaleString("en-IN");
const FORMS: Record<string, string> = { "10-K": "Yearly report", "10-Q": "Quarterly report", "8-K": "Company announcement", "20-F": "Yearly report (foreign company)", "40-F": "Yearly report (Canadian company)", "6-K": "Announcement (foreign company)", "DEF 14A": "Shareholder meeting papers", "S-1": "Share issue document", "F-1": "Share issue document", "424B4": "Final prospectus" };
/** "10-K/A" is an amended 10-K. */
const formName = (type: string): string => {
  const base = Object.keys(FORMS).find((f) => type.startsWith(f));
  return `${base ? FORMS[base] : "Filing"}${type.endsWith("/A") ? ", amended" : ""}`;
};
const link = "inline-flex items-center gap-1 underline underline-offset-4 hover:text-secondary";

/** What the company does, where it is run from and how many it employs. */
export function About({ name, sector, profile }: { name: string; sector: string | null; profile: Profile }) {
  const site = profile.website;
  return (
    <section aria-labelledby="about" className="mt-12 scroll-mt-28">
      <SectionHeading id="about" title="The company" />
      <div className="mt-4">
        <Figures label={`About ${name}`} figures={[
          { label: "Sector", value: sector },
          { label: "Line of business", value: profile.industry },
          { label: "Head office", value: [profile.city, profile.country].filter(Boolean).join(", ") || null },
          { label: "Full-time employees", value: profile.employees ? whole(profile.employees) : null },
          { label: "Website", value: site ? <a href={site} target="_blank" rel="noopener noreferrer nofollow" className={`${link} break-all`}>{new URL(site).hostname.replace(/^www\./, "")}<ExternalLink className="h-3.5 w-3.5 shrink-0" aria-label="(opens in a new tab)" /></a> : null },
        ]} />
      </div>
    </section>
  );
}

function Holders({ profile }: { profile: Profile }) {
  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full text-sm">
        <caption className="px-4 pb-1 pt-4 text-left font-semibold">Largest funds and institutions</caption>
        <thead className="text-muted-foreground"><tr><th scope="col" className="px-4 py-2 text-left font-medium">Holder</th><th scope="col" className="px-4 py-2 text-right font-medium">Share of the company</th></tr></thead>
        <tbody>
          {profile.holders.map((h) => (
            <tr key={h.name} className="border-t"><td className="px-4 py-2">{h.name}</td><td className="whitespace-nowrap px-4 py-2 text-right tabular-nums">{plain(h.pct, "%", 2)}</td></tr>
          ))}
        </tbody>
      </table>
      {profile.holders[0].as_of && <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">As reported to the US regulator for {shortDate(profile.holders[0].as_of)}.</p>}
    </Card>
  );
}

/** Who owns it: insiders, institutions and everyone else, and the largest funds where they are reported. */
export function Ownership({ name, profile }: { name: string; profile: Profile }) {
  const { insiders, institutions } = profile;
  // The two are reported separately and can overlap, so the rest is only worked out when they leave one.
  const rest = insiders !== null && institutions !== null && insiders + institutions <= 100 ? 100 - insiders - institutions : null;
  if (insiders === null && institutions === null) return null;
  return (
    <section aria-labelledby="ownership" className="mt-12 scroll-mt-28">
      <SectionHeading id="ownership" title="Who owns it" />
      <div className={`mt-4 grid gap-5 [&>*]:min-w-0 ${profile.holders.length > 0 ? "lg:grid-cols-[1fr_1.3fr]" : ""}`}>
        <div className="self-start">
          <Figures label={`Owners of ${name}`} figures={[
            { label: "Funds and institutions", value: plain(institutions, "%"), note: profile.institution_count ? `${whole(profile.institution_count)} of them` : undefined },
            { label: "Insiders", value: plain(insiders, "%"), note: "Directors, managers and very large holders" },
            { label: "Everyone else", value: plain(rest, "%") },
          ]} />
        </div>
        {profile.holders.length > 0 && <Holders profile={profile} />}
      </div>
    </section>
  );
}

/** Directors' and managers' own purchases and sales in the past year. */
export function InsiderDealing({ profile, inDollars }: { profile: Profile; /** Only for US companies: elsewhere the source mixes dollars with the local currency. */ inDollars: boolean }) {
  const stackRef = useStackTable();
  if (profile.insider_trades.length === 0) return null;
  return (
    <section aria-labelledby="insiders" className="mt-12 scroll-mt-28">
      <SectionHeading id="insiders" title="Insiders' own dealing" subtitle="Shares directors and managers bought or sold for themselves. Many US sales are set up months ahead and say little about the company." />
      <Card className="mt-4 overflow-x-auto p-0">
        <table ref={stackRef} className="stack-table w-full text-sm">
          <caption className="sr-only">Insiders' purchases and sales, newest first</caption>
          <thead className="bg-muted/40 text-muted-foreground">
            <tr><th scope="col" className="px-4 py-2.5 text-left font-medium">Person</th><th scope="col" className="px-3 py-2.5 text-left font-medium">Date</th><th scope="col" className="px-3 py-2.5 text-left font-medium">Did</th><th scope="col" className="px-3 py-2.5 text-right font-medium">Shares</th>{inDollars && <th scope="col" className="px-4 py-2.5 text-right font-medium">Worth</th>}</tr>
          </thead>
          <tbody>
            {profile.insider_trades.map((t, i) => (
              <tr key={`${t.date}-${t.name}-${i}`} className="border-t">
                <td className="px-4 py-2 font-medium">{t.name}{t.role && <span className="block text-xs font-normal text-muted-foreground max-md:ml-2 max-md:inline">{t.role}</span>}</td>
                <td className="whitespace-nowrap px-3 py-2">{shortDate(t.date)}</td>
                <td className="px-3 py-2">{t.kind === "bought" ? "Bought" : "Sold"}</td>
                <td className="px-3 py-2 text-right tabular-nums">{whole(t.shares)}</td>
                {inDollars && <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums">{t.value === null ? "—" : t.value >= 1e6 ? bigDollars(t.value) : `$${t.value.toLocaleString("en-US")}`}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </section>
  );
}

/** The company's own reports to the US regulator, each a link to the original. */
export function Filings({ profile }: { profile: Profile }) {
  if (profile.filings.length === 0) return null;
  return (
    <section aria-labelledby="filings" className="mt-12 scroll-mt-28">
      <SectionHeading id="filings" title="Reports to the regulator" subtitle="The originals, at the US Securities and Exchange Commission." />
      <Card className="mt-4 p-0">
        <ul className="divide-y">
          {profile.filings.map((f) => (
            <li key={f.url} className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 py-2.5 text-sm">
              <a href={f.url} target="_blank" rel="noopener noreferrer" className={`${link} max-md:min-h-9`}>{formName(f.type)}<ExternalLink className="h-3.5 w-3.5" aria-label="(opens in a new tab)" /></a>
              <span className="text-xs text-muted-foreground">{f.type} · {shortDate(f.date)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
