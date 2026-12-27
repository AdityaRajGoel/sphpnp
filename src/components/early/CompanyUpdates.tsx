import { useState } from "react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import type { CompanyUpdate } from "@/lib/early-numbers";
import { shortDate } from "@/lib/market-data";

type Props = { updates: CompanyUpdate[]; shown: number; /** Names each company, where the list covers more than one. */ named?: boolean };

const day = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/** Business updates companies filed themselves, each linking to the filing. */
export default function CompanyUpdates({ updates, shown, named = false }: Props) {
  const [all, setAll] = useState(false);
  return (
    <>
      <Card className="p-0">
        <ul className="divide-y divide-border text-sm">
          {(all ? updates : updates.slice(0, shown)).map((u) => (
            <li key={u.news_id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
              <p className="min-w-0 break-words">
                {named && <Link to={`/stock/${encodeURIComponent(u.symbol)}`} className="mr-2 font-semibold underline-offset-2 hover:text-secondary hover:underline">{u.symbol}</Link>}
                {u.url ? <a href={u.url} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2 hover:text-primary">{u.subject}</a> : u.subject}
              </p>
              <time dateTime={u.published_at} className="shrink-0 text-xs text-muted-foreground">{shortDate(day(u.published_at))}</time>
            </li>
          ))}
        </ul>
      </Card>
      {updates.length > shown && (
        <button type="button" onClick={() => setAll(!all)} className="mt-2 min-h-11 text-sm font-medium text-secondary underline-offset-2 hover:underline md:min-h-0">
          {all ? "Show fewer" : `Show all ${updates.length}`}
        </button>
      )}
    </>
  );
}
