import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from "@/components/ui/command";
import { supabase } from "@/integrations/supabase/client";
import { listStocks, marketLabel, stockHref } from "@/lib/world-stocks";

type Entry = { symbol: string; name: string };

const TYPING_MS = 250;
const FOREIGN_SHOWN = 6;

/** Foreign companies matching what is typed, largest first. Asked of the server: there are thousands. */
function useForeign(text: string) {
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), TYPING_MS);
    return () => clearTimeout(timer);
  }, [text]);
  return useQuery({ queryKey: ["world-find", search, FOREIGN_SHOWN], queryFn: () => listStocks({ search, sort: "cap_usd", count: FOREIGN_SHOWN }), enabled: search.length > 1, staleTime: 60 * 60_000, retry: 1 });
}

/** Jump to any tracked stock, or a listed company abroad, by symbol or name. Shared by the stock page's switcher and the phone tab bar. */
export default function StockSearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [text, setText] = useState("");
  const navigate = useNavigate();
  const foreign = useForeign(open ? text : "");
  const go = (path: string) => {
    onOpenChange(false);
    setText("");
    navigate(path);
  };

  // Loaded on first open, not on mount: most page views never open the search.
  useEffect(() => {
    if (!open || entries.length > 0) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from("screener_stocks").select("symbol,name").order("symbol");
      if (!cancelled && data) setEntries(data);
    })();
    return () => { cancelled = true; };
  }, [open, entries.length]);

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Search stocks in India and abroad">
      <CommandInput placeholder="Search a stock by symbol or name..." value={text} onValueChange={setText} />
      <CommandList>
        <CommandEmpty>{!entries.length ? "Loading stocks…" : foreign.isFetching ? "Searching…" : "No matching stock."}</CommandEmpty>
        <CommandGroup heading="Tracked stocks">
          {entries.map((e) => (
            <CommandItem
              key={e.symbol}
              value={`${e.symbol} ${e.name}`}
              className="min-h-11"
              onSelect={() => go(`/stock/${encodeURIComponent(e.symbol)}`)}
            >
              <span className="mr-2 font-medium">{e.symbol}</span>
              <span className="truncate text-muted-foreground">{e.name}</span>
            </CommandItem>
          ))}
        </CommandGroup>
        {(foreign.data?.rows.length ?? 0) > 0 && (
          <CommandGroup heading="Companies abroad">
            {foreign.data!.rows.map((s) => (
              <CommandItem key={s.symbol} value={`${s.symbol} ${s.name} ${s.market}`} className="min-h-11" onSelect={() => go(stockHref(s))}>
                <span className="mr-2 truncate font-medium">{s.name}</span>
                <span className="shrink-0 text-muted-foreground">{s.symbol} · {marketLabel(s.market)}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  );
}
