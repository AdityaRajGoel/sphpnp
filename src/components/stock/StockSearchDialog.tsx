import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from "@/components/ui/command";
import { supabase } from "@/integrations/supabase/client";

type Entry = { symbol: string; name: string };

/** Jump to any tracked stock by symbol or name. Shared by the stock page's switcher and the phone tab bar. */
export default function StockSearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const navigate = useNavigate();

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
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Search tracked stocks">
      <CommandInput placeholder="Search a stock by symbol or name..." />
      <CommandList>
        <CommandEmpty>{entries.length ? "No matching stock." : "Loading stocks…"}</CommandEmpty>
        <CommandGroup heading="Tracked stocks">
          {entries.map((e) => (
            <CommandItem
              key={e.symbol}
              value={`${e.symbol} ${e.name}`}
              className="min-h-11"
              onSelect={() => {
                onOpenChange(false);
                navigate(`/stock/${encodeURIComponent(e.symbol)}`);
              }}
            >
              <span className="mr-2 font-medium">{e.symbol}</span>
              <span className="truncate text-muted-foreground">{e.name}</span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
