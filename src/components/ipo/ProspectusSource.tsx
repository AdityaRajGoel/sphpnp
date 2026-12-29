import type { IpoCompanyFacts } from "@/lib/ipo";
import { PROSPECTUS_NAME } from "@/lib/ipo-company";
import { shortDate } from "@/lib/market-data";

/** "Figures as printed in the red herring prospectus, 4 Dec 2026." */
export default function ProspectusSource({ facts }: { facts: IpoCompanyFacts }) {
  return (
    <>
      <span>Figures as printed in the </span>
      <a href={facts.document_url} target="_blank" rel="noopener noreferrer" className="font-medium text-secondary underline underline-offset-2">{PROSPECTUS_NAME[facts.document_kind]}</a>
      {facts.document_date && <span>, {shortDate(facts.document_date)}</span>}<span>.</span>
    </>
  );
}
