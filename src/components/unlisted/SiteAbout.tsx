import { ExternalLink } from "lucide-react";
import { hostnameOf } from "@/components/unlisted/ProfileSections";
import type { Profile } from "../../../supabase/functions/_shared/unlisted-profile";

interface SiteAboutProps {
  about: NonNullable<Profile["site_about"]>;
  /** True when this is the page's only description, so it carries the section heading. */
  standalone: boolean;
}

/** What the company says about itself, quoted and linked: its claims are its own, not ours. */
export function SiteAbout({ about, standalone }: SiteAboutProps) {
  return (
    <section aria-labelledby="own-h" className="space-y-3">
      <h2 id="own-h" className="text-h3">{standalone ? "About the company" : "In the company's own words"}</h2>
      <blockquote cite={about.url} className="space-y-3 text-muted-foreground">
        {about.paragraphs.map((p) => <p key={p}>{p}</p>)}
      </blockquote>
      <p className="text-xs text-muted-foreground">
        Quoted from the company's website,{" "}
        <a href={about.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-foreground">
          {hostnameOf(about.url)} <ExternalLink className="size-3" aria-hidden="true" />
        </a>
        . The claims are the company's own.
      </p>
    </section>
  );
}

/** For a company that publishes no description or accounts we can find: says so, and where to look. */
export function LittleKnown({ companyName, investorPage }: { companyName: string; investorPage: string | null }) {
  return (
    <section aria-labelledby="little-h" className="space-y-2 rounded-xl border bg-card p-4 md:p-5">
      <h2 id="little-h" className="font-semibold">Little is published about this company</h2>
      <p className="text-sm text-muted-foreground">
        {/* One text node each, so the Hindi can be a whole sentence. */}
        {`We found no company profile or accounts for ${companyName} that we can show.`}{" "}
        Every Indian company files yearly accounts with the Ministry of Corporate Affairs. Anyone can view them for a small fee on the{" "}
        <a href="https://www.mca.gov.in/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">MCA portal</a>.
      </p>
      {investorPage && (
        <a href={investorPage} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-secondary underline-offset-4 hover:underline">
          Investor page on the company's website <ExternalLink className="size-3.5" aria-hidden="true" />
        </a>
      )}
    </section>
  );
}
