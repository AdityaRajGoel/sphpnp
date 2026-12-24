import { Link } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { FILING_LABEL, isSebiUrl, type PipelineCompany } from "@/lib/ipo-pipeline";

const day = (iso: string) => new Date(`${iso}T00:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** The company's offer documents on SEBI's site: the fullest account of its business there is. */
export function IpoFilings({ company }: { company: PipelineCompany }) {
  const filings = company.filings.filter((f) => isSebiUrl(f.url));
  if (filings.length === 0) return null;
  const newestFirst = [...filings].sort((a, b) => b.filed_on.localeCompare(a.filed_on));
  return (
    <section aria-labelledby="sebi-h" className="space-y-3">
      <h2 id="sebi-h" className="text-h3">IPO documents filed with SEBI</h2>
      <p className="text-sm text-muted-foreground">An offer document sets out the business, risks, accounts, contracts and court cases in the company's own filing.</p>
      <ul className="divide-y rounded-xl border bg-card">
        {newestFirst.map((f) => (
          <li key={`${f.url}-${f.filed_on}`}>
            <a href={f.url} target="_blank" rel="noopener noreferrer" className="group flex min-h-12 items-start justify-between gap-3 px-4 py-3">
              <span className="min-w-0">
                <span className="block font-medium group-hover:text-secondary group-hover:underline">{FILING_LABEL[f.kind]}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground tabular-nums">Filed {day(f.filed_on)}</span>
              </span>
              <ExternalLink className="mt-1 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        Filing a document does not mean an IPO will happen. <Link to="/ipo" className="underline underline-offset-2 hover:text-foreground">See all IPOs</Link>.
      </p>
    </section>
  );
}
