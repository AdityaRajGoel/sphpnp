import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from "@/components/ui/command";
import { findStocks, loadListed } from "@/lib/stock-search";
import { listStocks, marketLabel, stockHref } from "@/lib/world-stocks";

const TYPING_MS = 250;
const FOREIGN_SHOWN = 6;
const HOUR = 60 * 60_000;
/** Keeps a ticker abroad apart from the same letters on NSE. */
const ABROAD = "abroad:";

/** Foreign companies matching what is typed, largest first. Asked of the server: there are thousands. */
function useForeign(text: string) {
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), TYPING_MS);
    return () => clearTimeout(timer);
  }, [text]);
  return useQuery({ queryKey: ["world-find", search, FOREIGN_SHOWN], queryFn: () => listStocks({ search, sort: "cap_usd", count: FOREIGN_SHOWN }), enabled: search.length > 1, staleTime: HOUR, retry: 1 });
}

/** Jump to any company listed on NSE, or one abroad, by symbol or name. Shared by the stock page's switcher and the phone tab bar. */
export default function StockSearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [text, setText] = useState("");
  const [picked, setPicked] = useState("");
  const navigate = useNavigate();
  // Loaded on first open, not on mount: most page views never open the search.
  const listed = useQuery({ queryKey: ["listed-companies"], queryFn: loadListed, enabled: open, staleTime: HOUR });
  const foreign = useForeign(open ? text : "");
  const found = useMemo(() => findStocks(listed.data ?? [], text), [listed.data, text]);
  const abroad = text.trim().length > 1 ? foreign.data?.rows ?? [] : [];
  // Enter opens the first result, whichever list it is in.
  const first = found[0]?.symbol ?? (abroad[0] ? `${ABROAD}${abroad[0].symbol}` : "");
  useEffect(() => setPicked(first), [first, text]);

  const go = (path: string) => {
    onOpenChange(false);
    setText("");
    navigate(path);
  };
  const nothing = listed.isError ? "The list of stocks could not be loaded. Please try again in a minute."
    : listed.isLoading ? "Loading stocks…" : foreign.isFetching ? "Searching…" : "No matching stock.";

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Search stocks in India and abroad" commandProps={{ shouldFilter: false, value: picked, onValueChange: setPicked }}>
      <CommandInput placeholder="Search a stock by symbol or name..." value={text} onValueChange={setText} />
      <CommandList>
        <CommandEmpty>{nothing}</CommandEmpty>
        {found.length > 0 && (
          <CommandGroup heading="Companies in India">
            {found.map((s) => (
              <CommandItem key={s.symbol} value={s.symbol} className="min-h-11" onSelect={() => go(`/stock/${encodeURIComponent(s.symbol)}`)}>
                <span className="mr-2 font-medium">{s.symbol}</span>
                <span className="truncate text-muted-foreground">{s.name}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {abroad.length > 0 && (
          <CommandGroup heading="Companies abroad">
            {abroad.map((s) => (
              <CommandItem key={s.symbol} value={`${ABROAD}${s.symbol}`} className="min-h-11" onSelect={() => go(stockHref(s))}>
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
