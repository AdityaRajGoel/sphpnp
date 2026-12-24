import type { ReactNode } from "react";
import { filedDay, type Filed } from "@/lib/filing-facts";
import { webHref } from "@/lib/stock-disclosures";

/** The line under every filing card: where the figures come from, with the filing itself. */
export default function FilingSource({ filing, children }: { filing: Filed<unknown>; children?: ReactNode }) {
  const href = webHref(filing.source_url);
  const filed = filing.filed_at ? `filed with NSE on ${filedDay(filing.filed_at)}` : "filed with NSE";
  return (
    <p className="mt-3 text-xs text-muted-foreground">
      {children} From the company's own report,{" "}
      {href ? <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2 hover:text-primary">{filed}</a> : filed}.
    </p>
  );
}
