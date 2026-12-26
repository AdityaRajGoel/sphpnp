import { useQuery } from "@tanstack/react-query";
import { ExternalLink, FileText } from "lucide-react";
import { documentChanges, pipelineForIpo } from "@/lib/ipo-pipeline";
import { shortDate } from "@/lib/market-data";

/** Addenda and corrigenda filed with SEBI after the draft: what the company changed or corrected in its offer document. */
export default function IpoDocumentChanges({ slug }: { slug: string }) {
  const { data } = useQuery({ queryKey: ["ipo-pipeline-of", slug], queryFn: () => pipelineForIpo(slug), staleTime: 60 * 60_000 });
  const changes = documentChanges(data ?? null);
  if (changes.length === 0) return null;
  return (
    <div className="mt-4">
      <p className="mb-2.5 text-xs font-semibold text-muted-foreground">Changes filed after the draft</p>
      <ul className="flex flex-wrap gap-x-6 gap-y-2.5">
        {changes.map((f) => (
          <li key={f.url}>
            <a href={f.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-secondary hover:underline">
              <FileText className="h-4 w-4" aria-hidden="true" />{f.kind === "addendum" ? "Addendum" : "Corrigendum"}, {shortDate(f.filed_on)}<ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
