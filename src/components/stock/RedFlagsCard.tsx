import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { fetchRedFlagInputs, redFlags } from "../../../supabase/functions/_shared/red-flags";

const fmt = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** Dated exchange disclosures: promoter pledges and sales, holding changes, surveillance, F&O ban, material filings. */
export default function RedFlagsCard({ symbol }: { symbol: string }) {
  const { data: items, isLoading } = useQuery({
    queryKey: ["exchange-disclosures", symbol],
    queryFn: async () => redFlags(await fetchRedFlagInputs(supabase, symbol)),
    staleTime: 30 * 60_000,
  });
  if (isLoading || !items?.length) return null;

  return (
    <Card className="p-5" aria-labelledby="exchange-disclosures-heading">
      <h2 id="exchange-disclosures-heading" className="font-heading text-lg font-bold">Exchange disclosures</h2>
      <ul className="mt-3 divide-y divide-border/70">
        {items.map((f) => (
          <li key={f.id} className="flex items-start justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <p className="font-semibold">{f.title}</p>
              <p className="text-sm text-muted-foreground">{f.detail}</p>
            </div>
            {f.date && <time dateTime={f.date} className="shrink-0 text-xs tabular-nums text-muted-foreground">{fmt(f.date)}</time>}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">As filed with NSE and BSE. Read the filing for context.</p>
    </Card>
  );
}
