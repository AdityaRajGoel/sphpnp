import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { CommandDialog, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { askAIHidden, openAskAI } from "@/components/assistant/ask-ai-events";
import { groupHits, MIN_TYPED, popularPages, searchExchanges, searchNames, type SearchItem } from "@/lib/site-search";

const TYPING_MS = 180;
const HOUR = 60 * 60_000;
/** A name on BSE alone is only looked for once this much is typed: the exchange search is slower. */
const MIN_FOR_EXCHANGES = 3;
const ASK = "ask-ai";
/** Text that reads as a question rather than a name. */
const QUESTION = /^(how|what|why|when|which|who|where|is|are|does|do|did|can|should|will|explain|compare|tell)\b|(^|\s)(क्या|कैसे|कैसा|कब|क्यों|कौन|कितना|कितने|बताएं)(\s|$)/i;
const isQuestion = (text: string) => /\?\s*$/.test(text) || (QUESTION.test(text) && text.split(/\s+/).length >= 3);

function useSettled(text: string): string {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), TYPING_MS);
    return () => clearTimeout(timer);
  }, [text]);
  return settled;
}

const Row = ({ item, onPick }: { item: SearchItem; onPick: () => void }) => (
  <CommandItem value={item.id} className="min-h-11 gap-3" onSelect={onPick}>
    <span className="min-w-0 flex-1 truncate font-medium">{item.title}</span>
    <span className="max-w-[60%] shrink-0 truncate text-muted-foreground">{item.note}</span>
  </CommandItem>
);

/** Finds anything on the site by name: companies, funds, ETFs, indices, commodities, IPOs, pages and guides. */
export default function SiteSearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [text, setText] = useState("");
  const [picked, setPicked] = useState("");
  const navigate = useNavigate();
  const canAsk = !askAIHidden(useLocation().pathname);
  const typed = text.trim();
  const query = useSettled(typed);
  const asks = query.length >= MIN_TYPED;

  const names = useQuery({ queryKey: ["site-search", query], queryFn: () => searchNames(query), enabled: open && asks, staleTime: HOUR, retry: 1, placeholderData: (previous) => previous });
  const groups = useMemo(() => (typed.length < MIN_TYPED ? [popularPages()] : groupHits(asks ? names.data ?? [] : [], query)), [typed, asks, names.data, query]);
  const settled = query === typed && !names.isFetching;
  const nothing = asks && settled && groups.length === 0;
  const listings = useQuery({ queryKey: ["exchange-search", query], queryFn: () => searchExchanges(query), enabled: open && nothing && query.length >= MIN_FOR_EXCHANGES && !isQuestion(query), staleTime: HOUR, retry: 0 });
  const more = nothing ? listings.data ?? [] : [];

  // Enter opens the first result, or asks the question when the text reads as one.
  const first = canAsk && isQuestion(typed) ? ASK : groups[0]?.items[0]?.id ?? more[0]?.id ?? ASK;
  useEffect(() => setPicked(first), [first, typed]);

  const close = () => { onOpenChange(false); setText(""); };
  const go = (path: string) => { close(); navigate(path); };
  const note = names.isError ? "The search could not be reached. Pages of the site are still listed."
    : !settled || listings.isFetching ? "Searching…" : nothing && more.length === 0 ? "Nothing on the site has that name." : "";

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Search the site" commandProps={{ shouldFilter: false, value: picked, onValueChange: setPicked }}>
      <CommandInput placeholder="Search a company, fund, index, IPO or page" value={text} onValueChange={setText} className="text-base sm:text-sm" />
      <CommandList className="max-h-[min(60dvh,28rem)]">
        {groups.map((g) => (
          <CommandGroup key={g.heading} heading={g.heading}>
            {g.items.map((item) => <Row key={item.id} item={item} onPick={() => go(item.path)} />)}
          </CommandGroup>
        ))}
        {more.length > 0 && (
          <CommandGroup heading="Other listings">
            {more.map((item) => <Row key={item.id} item={item} onPick={() => go(item.path)} />)}
          </CommandGroup>
        )}
        {canAsk && typed.length >= MIN_TYPED && (
          <CommandGroup heading="Ask AI">
            <CommandItem value={ASK} className="min-h-11 gap-2" onSelect={() => { close(); openAskAI(typed); }}>
              <Sparkles className="h-4 w-4 shrink-0" aria-hidden />
              <span className="min-w-0 truncate" translate="no">{typed}</span>
            </CommandItem>
          </CommandGroup>
        )}
      </CommandList>
      <p role="status" className="border-t border-border px-3 py-2 text-xs text-muted-foreground empty:sr-only">{typed.length >= MIN_TYPED ? note : ""}</p>
    </CommandDialog>
  );
}
