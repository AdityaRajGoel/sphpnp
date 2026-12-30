import { Card } from "@/components/ui/card";
import { shortDate } from "@/lib/market-data";
import { money } from "@/lib/market-pages";
import { dividendsByYear, type Company, type Profile } from "@/lib/world-instruments";

const YEARS_SHOWN = 10;
const LATEST_SHOWN = 6;

/** Dividends by year and the latest payments, with any share splits. */
export default function CompanyPayouts({ company, next = null }: { company: Company; /** A dividend already set. */ next?: Profile["dividend"] }) {
  const { dividends, splits, dividend_currency: currency } = company;
  const years = dividendsByYear(dividends).slice(0, YEARS_SHOWN);
  const largest = Math.max(...years.map((y) => y.total));
  const thisYear = new Date().getUTCFullYear();
  if ((years.length === 0 || !currency) && splits.length === 0 && !next) return null;
  return (
    <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
      {years.length > 0 && currency && (
        <Card className="p-4 sm:p-5">
          <h3 className="text-sm font-semibold">Dividends a share, by year</h3>
          <ul className="mt-3 space-y-2">
            {years.map((y) => (
              <li key={y.year} className="grid grid-cols-[3rem_1fr_auto] items-center gap-3 text-sm">
                <span className="tabular-nums text-muted-foreground">{y.year}</span>
                <span className="h-2 rounded-full bg-muted" aria-hidden="true"><span className="block h-2 rounded-full bg-[hsl(var(--chart-3))]" style={{ width: `${Math.max(2, (y.total / largest) * 100)}%` }} /></span>
                <span className="text-right font-medium tabular-nums">{money(y.total, currency)}{y.year === thisYear && <span className="ml-1 text-xs font-normal text-muted-foreground">so far</span>}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card className="p-4 sm:p-5">
        {next && <p className="mb-4 text-sm">Next ex-dividend date: <span className="font-medium">{shortDate(next.ex)}</span>{next.paid && <>, paid on {shortDate(next.paid)}</>}. Shares bought on or after the ex-dividend date do not carry that dividend.</p>}
        {dividends.length > 0 && currency && (
          <>
            <h3 className="text-sm font-semibold">Latest dividends</h3>
            <dl className="mt-2 divide-y text-sm">
              {dividends.slice(0, LATEST_SHOWN).map(([date, amount]) => (
                <div key={date} className="flex justify-between gap-4 py-1.5"><dt className="text-muted-foreground">{shortDate(date)}</dt><dd className="font-medium tabular-nums">{money(amount, currency)}</dd></div>
              ))}
            </dl>
            <p className="mt-2 text-xs text-muted-foreground">Dated by the first day the share traded without the dividend, and adjusted for later splits.</p>
          </>
        )}
        {splits.length > 0 && (
          <div className={dividends.length > 0 ? "mt-5" : ""}>
            <h3 className="text-sm font-semibold">Share splits</h3>
            <dl className="mt-2 divide-y text-sm">
              {splits.map(([date, ratio]) => (
                <div key={date} className="flex justify-between gap-4 py-1.5"><dt className="text-muted-foreground">{shortDate(date)}</dt><dd className="font-medium tabular-nums">{ratio}</dd></div>
              ))}
            </dl>
          </div>
        )}
      </Card>
    </div>
  );
}
