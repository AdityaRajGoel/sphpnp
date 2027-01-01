import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import EconomyShell, { type FaqEntry } from "@/components/economy/EconomyShell";
import { ReportNotice } from "@/components/world/FactsTable";
import { getReport } from "@/lib/market-reports";
import { plain } from "@/lib/world-instruments";
import type { IndiaReports } from "../../../supabase/functions/_shared/india-economy";

export const MOSPI = "Ministry of Statistics and Programme Implementation";
export const percent = (value: number | null | undefined, digits = 1): string => plain(value, "%", digits);
const DAY = 24 * 60 * 60_000;
export const useIndia = <K extends keyof IndiaReports>(key: K) => useQuery({ queryKey: ["market-report", key], queryFn: () => getReport(key), staleTime: DAY });

type Props<K extends keyof IndiaReports> = {
  report: K; path: string; crumb: string; title: string; seoTitle: string; seoDescription: string; description: string; faq: FaqEntry[];
  /** What on the page is our own arithmetic. The ministry asks for it to be told apart from its figures. */
  ours: string;
  /** Who published the figures, when it is not the statistics ministry. */
  source?: string; sourceUrl?: string;
  children: (data: IndiaReports[K]) => ReactNode;
};

/** A page about one of the government's reports: frame, figures, and who worked out what. */
export default function IndiaPage<K extends keyof IndiaReports>({ report, path, crumb, title, seoTitle, seoDescription, description, faq, ours, source = MOSPI, sourceUrl = "https://www.mospi.gov.in", children }: Props<K>) {
  const found = useIndia(report);
  const data = found.data as IndiaReports[K] | null | undefined;
  return (
    <EconomyShell
      seoTitle={seoTitle} seoDescription={seoDescription} title={title} description={description} faq={faq} faqTitle={`${crumb}: common questions`}
      crumbs={[{ name: "Home", url: "/" }, { name: "Economy", url: "/economy" }, { name: crumb }]}
      dataset={{ name: title, description: seoDescription, url: `https://www.sphpnp.com${path}`, isBasedOn: [sourceUrl] }}
    >
      <div className="mt-6">{data ? children(data) : <ReportNotice loading={found.isLoading} />}</div>
      <p className="mt-8 text-xs text-muted-foreground">
        <span>Source: {source}, Government of India.</span> <span>{ours}</span> <span>The ministry has not reviewed or endorsed this page.</span>{" "}
        <Link to="/economy/calendar" className="underline underline-offset-2">When the next figures come out</Link>
      </p>
    </EconomyShell>
  );
}
