import { useState } from "react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { stepPath, type Names } from "@/lib/connections";

const MATCHES = 8;
const SHORTEST = 2;

/** Symbols that begin with the words typed come first, then names that contain them. */
export function findCompanies(names: Names, typed: string): { symbol: string; name: string }[] {
  const term = typed.trim().toLowerCase();
  if (term.length < SHORTEST) return [];
  const rank = (symbol: string, name: string) =>
    symbol.toLowerCase() === term ? 0 : symbol.toLowerCase().startsWith(term) ? 1 : name.toLowerCase().startsWith(term) ? 2 : name.toLowerCase().includes(term) ? 3 : null;
  return [...names.bySymbol]
    .flatMap(([symbol, name]) => { const r = rank(symbol, name); return r === null ? [] : [{ symbol, name, r }]; })
    .sort((a, b) => a.r - b.r || a.name.localeCompare(b.name))
    .slice(0, MATCHES);
}

export default function CompanySearch({ names }: { names: Names | undefined }) {
  const [text, setText] = useState("");
  const matches = names ? findCompanies(names, text) : [];
  const searching = text.trim().length >= SHORTEST && names !== undefined;
  return (
    <div className="max-w-md">
      <label htmlFor="connections-company" className="text-sm font-medium">Find a company</label>
      <Input id="connections-company" type="search" autoComplete="off" placeholder="Name or NSE symbol, such as TATAPOWER" value={text} onChange={(e) => setText(e.target.value)} className="mt-1.5 h-11" />
      <div role="status">
        {searching && (
          <Card className="mt-2 overflow-hidden p-0">
            {matches.length === 0 ? <p className="px-4 py-3 text-sm text-muted-foreground">No NSE company found by that name.</p> : (
              <ul className="divide-y">
                {matches.map((m) => (
                  <li key={m.symbol}>
                    <Link to={stepPath(m.symbol, [])} onClick={() => setText("")} className="flex min-h-11 items-center justify-between gap-3 px-4 py-2 text-sm hover:bg-muted/50">
                      <span translate="no" className="font-medium">{m.name}</span><span translate="no" className="text-xs text-muted-foreground">{m.symbol}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
