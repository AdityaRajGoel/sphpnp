import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Building2, ExternalLink } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { companyHref, displayHost } from "@/lib/company-profile";
import type { Ipo, IpoPageSection } from "@/lib/ipo";
import { companyContact, companyPromoters, companyStory, incorporated, PROSPECTUS_NAME, type StoryBlock } from "@/lib/ipo-company";
import { shortDate } from "@/lib/market-data";
import { personName } from "@/lib/names";
import { cinFacts } from "../../../supabase/functions/_shared/unlisted-registers";

const LINK = "font-medium text-secondary underline-offset-2 hover:underline";
const SUBHEADING = "text-sm font-semibold";
/** Text in two balanced columns once it is long enough to fill them. */
const TWO_COLUMN_TEXT = 700;

/** "wide" takes two columns; "code" takes the full row on phones, where a long email or number would break. */
type Fact = { label: string; value: ReactNode; width?: "wide" | "code" };
const WIDTH = { wide: "col-span-2", code: "max-sm:col-span-2" };
type Board = { people: { name: string; designation: string }[]; note: string };

function Story({ blocks }: { blocks: StoryBlock[] }) {
  const length = blocks.reduce((n, b) => n + (b.kind === "text" ? b.text.length : b.items.join("").length), 0);
  return (
    <div lang="en" translate="no" className={`mt-4 text-[0.9375rem] leading-relaxed ${length > TWO_COLUMN_TEXT ? "lg:columns-2 lg:gap-x-10" : ""}`}>
      {blocks.map((block, i) => block.kind === "text" ? (
        <p key={i} className="mb-3 break-words last:mb-0">{block.text}</p>
      ) : (
        <div key={i} className="mb-3 last:mb-0">
          {block.heading && <h3 className={`mb-1.5 break-after-avoid ${SUBHEADING}`}>{block.heading}</h3>}
          <Points items={block.items} />
        </div>
      ))}
    </div>
  );
}

function Points({ items, className = "" }: { items: string[]; className?: string }) {
  return (
    <ul lang="en" translate="no" className={`list-disc space-y-1.5 pl-5 marker:text-secondary ${className}`}>
      {items.map((item) => <li key={item} className="break-inside-avoid break-words pl-0.5">{item}</li>)}
    </ul>
  );
}

function BoardOfDirectors({ board }: { board: Board }) {
  return (
    <section aria-labelledby="ipo-board-h" className="mt-6 border-t border-border pt-5">
      <h3 id="ipo-board-h" className={SUBHEADING}>Board of directors</h3>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:gap-x-8 lg:grid-cols-4">
        {board.people.map((d) => (
          <li key={`${d.name}-${d.designation}`} className="min-w-0">
            <p className="break-words text-sm font-medium" translate="no">{personName(d.name)}</p>
            <p className="break-words text-xs text-muted-foreground">{d.designation}</p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">{board.note}</p>
    </section>
  );
}

/** The board as the prospectus names it; a listed company with none stored shows the one BSE holds today. */
function useBoard(ipo: Ipo): Board | null {
  const facts = ipo.company_facts;
  const named = facts?.directors ?? [];
  const symbol = ipo.status === "listed" ? ipo.nse_symbol ?? "" : "";
  const { data } = useCompanyProfile(symbol, named.length === 0);
  if (facts && named.length > 0) {
    return { people: named, note: `As named in the ${PROSPECTUS_NAME[facts.document_kind]}${facts.document_date ? ` of ${shortDate(facts.document_date)}` : ""}.` };
  }
  return data && data.directors.length > 0 ? { people: data.directors, note: "As listed with BSE now, with key officers." } : null;
}

function companyRows(ipo: Ipo, sections: IpoPageSection[], formed: string | null): Fact[] {
  const contact = companyContact(sections);
  const promoters = companyPromoters(sections);
  const cin = ipo.company_facts?.cin ?? null;
  const coded = cinFacts(cin);
  const auditors = ipo.company_facts?.auditors ?? [];
  const site = companyHref(ipo.documents?.find((d) => d.kind === "company")?.url ?? null);
  const rows: (Fact | null)[] = [
    site ? { label: "Company website", value: <a href={site} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-1 ${LINK}`}>{displayHost(site)}<ExternalLink className="size-3.5 shrink-0" aria-hidden="true" /></a>, width: "code" } : null,
    formed ? { label: "Incorporated", value: formed } : null,
    coded?.kind ? { label: "Type of company", value: coded.kind } : null,
    coded?.state ? { label: "Registered in", value: coded.state } : null,
    promoters ? { label: "Promoters", value: <span translate="no">{promoters}</span>, width: "wide" } : null,
    auditors.length > 0 ? { label: "Statutory auditors", value: <span translate="no">{auditors.join("; ")}</span> } : null,
    cin ? { label: "CIN (company registration no.)", value: <span className="text-[0.8125rem]" translate="no">{cin}</span>, width: "code" } : null,
    contact.address ? { label: "Company address", value: <span translate="no">{contact.address}</span>, width: "wide" } : null,
    contact.email ? { label: "Investor email", value: <a href={`mailto:${contact.email}`} className={LINK}>{contact.email}</a>, width: "code" } : null,
    contact.phone ? { label: "Phone", value: contact.phone } : null,
  ];
  return rows.filter((r): r is Fact => r !== null);
}

/** Who is behind the issue: what the company does, its registration, promoters and board. Its own statements, laid out. */
export default function IpoCompanyCard({ ipo }: { ipo: Ipo }) {
  const sections = ipo.details?.sections ?? [];
  const story = companyStory(sections);
  const board = useBoard(ipo);
  const formed = incorporated(story, cinFacts(ipo.company_facts?.cin)?.year ?? null);
  const rows = companyRows(ipo, sections, formed);
  if (story.blocks.length === 0 && rows.length === 0) return null;
  const listedAs = ipo.status === "listed" ? ipo.nse_symbol : null;
  return (
    <Card className="min-w-0"><CardContent className="p-4 md:p-6">
      <div className="flex items-start gap-2">
        <Building2 className="mt-0.5 size-5 shrink-0 text-secondary" aria-hidden="true" />
        <h2 className="text-h3">About the company</h2>
      </div>
      {story.blocks.length > 0 && <Story blocks={story.blocks} />}
      {story.strengths.length > 0 && (
        <section aria-labelledby="ipo-strengths-h" className="mt-6 border-t border-border pt-5">
          <h3 id="ipo-strengths-h" className={SUBHEADING}>Strengths the company lists</h3>
          <Points items={story.strengths} className={`mt-3 text-sm ${story.strengths.length > 3 ? "sm:columns-2 sm:gap-x-10" : ""}`} />
        </section>
      )}
      {rows.length > 0 && (
        <section aria-labelledby="ipo-company-facts-h" className={story.blocks.length > 0 || story.strengths.length > 0 ? "mt-6 border-t border-border pt-5" : "mt-4"}>
          <h3 id="ipo-company-facts-h" className={SUBHEADING}>Company details</h3>
          <dl className="mt-3 grid grid-flow-row-dense grid-cols-2 gap-x-4 gap-y-4 text-sm sm:gap-x-8 lg:grid-cols-4">
            {rows.map(({ label, value, width }) => (
              <div key={label} className={`min-w-0 ${width ? WIDTH[width] : ""}`}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 break-words font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {board && <BoardOfDirectors board={board} />}
      {listedAs && (
        <Link to={`/stock/${encodeURIComponent(listedAs)}`} className={`mt-2 -mb-2 inline-flex min-h-11 items-center gap-1.5 text-sm ${LINK}`}>
          <span>{`Current board, shareholding and results on the ${listedAs} stock page`}</span><ArrowRight className="size-4 shrink-0" aria-hidden="true" />
        </Link>
      )}
    </CardContent></Card>
  );
}
