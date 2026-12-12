import { useQuery } from "@tanstack/react-query";
import { isPrerender } from "@/lib/prerender";
import { loadPeHistory, valuationSentence } from "@/lib/valuation-sentence";

/** One line placing an index's P/E against its own history. Nothing renders until there is enough history. */
export default function ValuationSentence({ indexName, label = indexName }: { indexName: string; label?: string }) {
  const { data } = useQuery({ queryKey: ["pe-history", indexName], queryFn: () => loadPeHistory(indexName), staleTime: 60 * 60_000, enabled: !isPrerender() });
  const sentence = data ? valuationSentence(label, data) : null;
  if (!sentence) return null;
  return <p className="mt-3 text-sm font-medium text-foreground">{sentence}</p>;
}
