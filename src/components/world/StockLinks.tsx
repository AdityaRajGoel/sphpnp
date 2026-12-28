import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { stockHref, stocksBySymbol } from "@/lib/world-stocks";

const DAY = 24 * 60 * 60_000;
export type StockLink = { href: string; name: string };
/** Our page and name for each ticker that has one. */
export function useStockLinks(key: string, symbols: (string | null)[]): Map<string, StockLink> {
  const wanted = [...new Set(symbols.filter((s) => s !== null))];
  const { data } = useQuery({ queryKey: ["stock-links", key, wanted.length], queryFn: async () => (await stocksBySymbol(wanted)).map((s) => [s.symbol, { href: stockHref(s), name: s.name }] as const), enabled: wanted.length > 0, staleTime: DAY });
  return new Map(data ?? []);
}

/** A company linked to its page here, under our name for it, when we follow it; otherwise as the filing names it. */
export function StockName({ name, symbol, links, note }: { name: string; symbol: string | null; links: Map<string, StockLink>; /** Which of a company's shares, when it has several: said in place of the ticker, which is only one of them. */ note?: string }) {
  const own = symbol ? links.get(symbol) : undefined;
  return (
    <>
      {own ? <Link to={own.href} className="font-semibold underline-offset-4 hover:text-secondary hover:underline">{own.name}</Link> : name}
      {(symbol || note) && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{note ?? symbol}</span>}
    </>
  );
}
