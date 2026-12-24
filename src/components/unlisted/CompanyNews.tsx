import { useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { UnlistedStory } from "@/hooks/use-unlisted-companies";
import type { NewsTopic } from "../../../supabase/functions/_shared/unlisted-news";

/** What a story is about, in words. Subjects only: none says whether the news is good or bad. */
const TOPIC_LABEL: Record<NewsTopic, string> = {
  order: "Orders and contracts",
  deal: "Deals and funding",
  ipo: "IPO",
  results: "Results",
  business: "Business",
  people: "Management",
  legal: "Legal and regulatory",
  rating: "Credit rating",
  other: "Other news",
};
const TOPIC_ORDER = Object.keys(TOPIC_LABEL) as NewsTopic[];

type Filter = NewsTopic | "key" | "all";
const INITIAL = 8;

const matches = (story: UnlistedStory, filter: Filter): boolean =>
  filter === "all" || (filter === "key" ? story.topic !== "other" : story.topic === filter);

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

function StoryRow({ story }: { story: UnlistedStory }) {
  return (
    <li>
      <a href={story.url} target="_blank" rel="noopener noreferrer nofollow" className="group flex min-h-12 items-start justify-between gap-3 px-4 py-3">
        <span className="min-w-0">
          <span className="block text-xs font-medium text-muted-foreground">{TOPIC_LABEL[story.topic]}</span>
          <span className="mt-0.5 block break-words font-medium group-hover:text-secondary group-hover:underline">{story.title}</span>
          <span className="mt-0.5 block text-xs text-muted-foreground tabular-nums">
            {story.kind === "filing" ? `BSE filing by ${story.source}` : story.source}{story.published_at ? ` · ${day(story.published_at)}` : ""}
          </span>
        </span>
        <ExternalLink className="mt-1 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </a>
    </li>
  );
}

/** Orders, deals, results, filings and other news naming the company, newest first, filtered by subject. */
export function CompanyNews({ stories, companyName }: { stories: UnlistedStory[]; companyName: string }) {
  const chips = useMemo(() => {
    const topics = TOPIC_ORDER.map((t) => [t, stories.filter((s) => s.topic === t).length] as const).filter(([, n]) => n > 0);
    const key = stories.filter((s) => s.topic !== "other").length;
    const wide: Array<readonly [Filter, number]> = key > 0 && key < stories.length ? [["key", key], ["all", stories.length]] : [["all", stories.length]];
    return [...wide, ...topics] as Array<readonly [Filter, number]>;
  }, [stories]);
  const [filter, setFilter] = useState<Filter>(chips[0][0]);
  const [expanded, setExpanded] = useState(false);

  if (stories.length === 0) {
    return (
      <section aria-labelledby="news-h" className="space-y-2">
        <h2 id="news-h" className="text-h3">News, orders and deals</h2>
        <p className="text-sm text-muted-foreground">{`We found no news or exchange filings naming ${companyName} in the last three years.`}</p>
      </section>
    );
  }

  const filtered = stories.filter((s) => matches(s, filter));
  const shown = expanded ? filtered : filtered.slice(0, INITIAL);
  const label = (f: Filter) => (f === "key" ? "Key updates" : f === "all" ? "All" : TOPIC_LABEL[f]);
  return (
    <section aria-labelledby="news-h" className="space-y-3">
      <h2 id="news-h" className="text-h3">News, orders and deals</h2>
      {chips.length > 2 && (
        <div role="group" aria-label="Filter by subject" className="flex flex-wrap gap-1.5">
          {chips.map(([f, n]) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => { setFilter(f); setExpanded(false); }}
              className={`pressable min-h-9 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${filter === f ? "border-secondary bg-secondary text-secondary-foreground" : "border-border text-muted-foreground hover:border-secondary/50 hover:text-foreground"}`}
            >
              {label(f)} <span className="font-normal tabular-nums">{n}</span>
            </button>
          ))}
        </div>
      )}
      <ul className="divide-y rounded-xl border">
        {shown.map((s) => <StoryRow key={`${s.kind}-${s.url}-${s.title}`} story={s} />)}
      </ul>
      {filtered.length > INITIAL && (
        <Button variant="ghost" size="sm" className="-ml-3 min-h-11" onClick={() => setExpanded((e) => !e)} aria-expanded={expanded}>
          {expanded ? "Show fewer" : `Show all ${filtered.length}`}
        </Button>
      )}
      <p className="text-xs text-muted-foreground">Headlines naming the company, sorted by subject automatically; each opens the publisher's own page. BSE filings are made by listed companies that name it. Not a view on the shares.</p>
    </section>
  );
}
