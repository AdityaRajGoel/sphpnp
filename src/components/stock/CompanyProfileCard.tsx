import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { ExternalLink } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Term, AutoTerm } from "@/components/ui/term";
import SectionHeader from "@/components/ui/section-header";
import { revealSection } from "@/lib/motion";
import {
  companyHref, directorKind, displayHost, industryPath, KIND_LABEL, loadCompanyProfile,
  type CompanyProfileData,
} from "@/lib/company-profile";

const STALE_MS = 60 * 60_000;
const DIRECTORS_SHOWN = 8;
const date = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** An outbound link to a site the company or its registrar runs; the label says so. */
function SiteLink({ url, label }: { url: string; label?: string }) {
  const href = companyHref(url);
  if (!href) return <span>{displayHost(url)}</span>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-secondary underline-offset-2 hover:underline">
      {label ?? displayHost(href)}<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
    </a>
  );
}

function Fact({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground"><AutoTerm>{label}</AutoTerm></dt>
      <dd className="mt-0.5 break-words text-sm">{children}</dd>
    </div>
  );
}

function Directors({ directors: listed, officersOnly }: { directors: CompanyProfileData["directors"]; officersOnly: boolean }) {
  const [all, setAll] = useState(false);
  const directors = officersOnly ? listed.filter((d) => directorKind(d.designation) === "officer") : listed;
  if (directors.length === 0) return null;
  const shown = all ? directors : directors.slice(0, DIRECTORS_SHOWN);
  return (
    <div className="mt-6 border-t border-border pt-5">
      <h3 className="text-sm font-semibold">{officersOnly ? "Key officers" : "Board and key officers"} ({directors.length})</h3>
      <div className="mt-2 overflow-x-auto">
        <table className="data-table w-full min-w-[420px] text-sm">
          <caption className="sr-only">Directors and key managerial personnel as listed with BSE</caption>
          <thead><tr className="text-left text-muted-foreground"><th scope="col" className="py-2 pr-3 font-medium">Name</th><th scope="col" className="py-2 pr-3 font-medium">Designation</th><th scope="col" className="py-2 font-medium">Role</th></tr></thead>
          <tbody>
            {shown.map((d) => {
              const label = KIND_LABEL[directorKind(d.designation)];
              return (
                <tr key={d.position} className="border-t border-border">
                  <td className="py-2 pr-3 font-medium">{d.name}</td>
                  <td className="py-2 pr-3 text-muted-foreground">{d.designation}</td>
                  <td className="py-2 whitespace-nowrap">{label && <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-foreground/80">{label}</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {directors.length > DIRECTORS_SHOWN && (
        <button type="button" onClick={() => setAll(!all)} className="mt-2 min-h-11 text-sm font-medium text-secondary underline-offset-2 hover:underline md:min-h-0">
          {all ? "Show fewer" : `Show all ${directors.length}`}
        </button>
      )}
    </div>
  );
}

/** About the company: exchange-filed facts (industry, website, registrar, auditors, board). Facts only, no company copy. */
export default function CompanyProfileCard({ symbol, hasBoardCard = false }: { symbol: string; /** The board has its own card below, so only officers are listed here. */ hasBoardCard?: boolean }) {
  const { data, isPending, isError } = useQuery({ queryKey: ["company-profile", symbol], queryFn: () => loadCompanyProfile(symbol), staleTime: STALE_MS });
  if (isError || (!isPending && !data)) return null;
  if (isPending) return <Skeleton className="h-56 w-full" />;
  const { profile: p, directors } = data;
  const path = industryPath(p);
  const mail = p.ir_email && /^[^\s@]+@[^\s@]+$/.test(p.ir_email) ? p.ir_email : null;

  return (
    <motion.section {...revealSection} aria-labelledby="company-profile-heading">
      <SectionHeader compact eyebrow="Company" id="company-profile-heading" title="About the company" description="Facts the company has filed with BSE: its industry, website, registrar, auditors and board." />
      <Card className="mt-5 p-5 sm:p-6">
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          {path.length > 0 && <Fact label="Industry">{path.join(" › ")}</Fact>}
          {p.website_url && <Fact label="Company website"><SiteLink url={p.website_url} /><span className="block text-xs text-muted-foreground">Opens the company&apos;s site</span></Fact>}
          {p.registered_address && <Fact label="Registered office">{p.registered_address}</Fact>}
          {mail && <Fact label="Investor relations email"><a href={`mailto:${mail}`} className="text-secondary underline-offset-2 hover:underline">{mail}</a></Fact>}
          {p.registrar_name && (
            <Fact label="Registrar and transfer agent">
              {p.registrar_name}
              {p.registrar_website && <span className="block"><SiteLink url={p.registrar_website} /></span>}
            </Fact>
          )}
          {p.auditors.length > 0 && <Fact label="Statutory auditors">{p.auditors.map((a) => a.name).join("; ")}</Fact>}
          {p.secretarial_auditor && <Fact label="Secretarial auditor">{p.secretarial_auditor}</Fact>}
          {p.cin && <Fact label="CIN (company registration no.)"><span className="font-mono text-xs">{p.cin}</span></Fact>}
          {p.isin && <Fact label={<Term id="isin">ISIN</Term>}><span className="font-mono text-xs">{p.isin}</span></Fact>}
          {p.listing_date && <Fact label="Listed on BSE since">{date(p.listing_date)}</Fact>}
          {p.market_lot !== null && <Fact label="Market lot">{p.market_lot} share{p.market_lot === 1 ? "" : "s"}</Fact>}
        </dl>
        <Directors directors={directors} officersOnly={hasBoardCard} />
        <p className="mt-5 text-xs text-muted-foreground">Source: BSE company information, as of {date(p.updated_at)}. Links marked as the company&apos;s site leave Rajat Finance; we do not endorse what they carry.</p>
      </Card>
    </motion.section>
  );
}
