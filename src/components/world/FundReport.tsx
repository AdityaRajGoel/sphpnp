import { useQuery } from "@tanstack/react-query";
import { SectionHeading } from "@/components/markets/chart-kit";
import CountryName from "@/components/world/CountryName";
import FactsTable, { type FactRow } from "@/components/world/FactsTable";
import Figures, { type Figure } from "@/components/world/Figures";
import { shortDate } from "@/lib/market-data";
import { getReport, type FundFiling } from "@/lib/market-reports";
import { plain, scaleFor, signedTone, type Scale } from "@/lib/world-instruments";

type Slice = FundFiling["countries"][number];
const HOUR = 60 * 60_000;
const SHOWN = 10;
/** Where most large Chinese companies are registered. */
const CAYMAN = "KY", WORTH_SAYING = 2;
/** Below this in other currencies, a fund is as good as in one. */
const SECOND_CURRENCY = 2;
const COUNTRIES = new Intl.DisplayNames("en", { type: "region" }), CURRENCIES = new Intl.DisplayNames("en", { type: "currency" });
const SHORT_COUNTRY: Record<string, string> = { HK: "Hong Kong", MO: "Macao", TR: "Turkey" };
const BORROWERS: Record<string, string> = {
  treasury: "US government", agency: "US government agencies", municipal: "US states and cities", sovereign: "Other governments", company: "Companies",
  mortgage: "Home loans, bundled", "asset-backed": "Other loans, bundled", other: "Others",
};
const DUE: Record<string, string> = { "under-1": "Within a year", "1-3": "In 1 to 3 years", "3-5": "In 3 to 5 years", "5-10": "In 5 to 10 years", "10-20": "In 10 to 20 years", "over-20": "After 20 years" };
const monthOf = (iso: string): string => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
const countryName = (code: string): string => SHORT_COUNTRY[code] ?? COUNTRIES.of(code) ?? code;

/** The largest few, and the others in one line. */
function rowsOf(slices: readonly Slice[], nameOf: (key: string) => FactRow["name"], others: string): FactRow[] {
  const shown = slices.length > SHOWN + 1 ? slices.slice(0, SHOWN) : slices, rest = slices.slice(shown.length).reduce((sum, s) => sum + s.pct, 0);
  const row = (key: string, name: FactRow["name"], pct: number): FactRow => ({ key, name, share: pct, cells: [plain(pct, "%", 1)] });
  return [...shown.map((s) => row(s.key, nameOf(s.key), s.pct)), ...(rest > 0 ? [row("others", others, rest)] : [])];
}

function signedAmount(value: number, scale: Scale): string {
  const size = plain(Math.abs(value) / scale.divide, "", scale.digits);
  return Number(size.replace(/,/g, "")) === 0 ? size : `${value < 0 ? "−" : "+"}${size}`;
}

function figuresOf({ count, topTen, bonds, months }: FundFiling): Figure[] {
  const net = months.reduce((sum, m) => sum + m.in - m.out, 0), scale = scaleFor([net]);
  return [
    { label: "Number of holdings", value: count.toLocaleString("en-US") },
    { label: "Ten largest together", value: plain(topTen, "%", 1), note: "Of the money in the fund" },
    ...(bonds?.coupon ? [{ label: "Interest its bonds pay", value: plain(bonds.coupon, "%", 2), note: "A year on their face value, on average" }] : []),
    ...(months.length > 0 ? [{ label: "Money added, less taken out", value: `${signedAmount(net, scale)} ${scale.name} US dollars`, note: `${monthOf(months[0].month)} to ${monthOf(months.at(-1)!.month)}` }] : []),
  ];
}

/** Money in and out of the fund, month by month. */
function FlowTable({ months }: { months: FundFiling["months"] }) {
  const scale = scaleFor(months.flatMap((m) => [m.in, m.out]));
  const amount = (value: number): string => plain(value / scale.divide, "", scale.digits);
  const rows: FactRow[] = months.map((m) => ({ key: m.month, name: monthOf(m.month), cells: [amount(m.in), amount(m.out), <span key="net" className={signedTone(m.in - m.out)}>{signedAmount(m.in - m.out, scale)}</span>] }));
  return <FactsTable caption={`Money in and out, in ${scale.name} US dollars`} captionShown head="Month" columns={["Came in", "Went out", "Difference"]} rows={rows} />;
}

export function FundReportView({ name, filing }: { name: string; filing: FundFiling }) {
  const { countries, currencies, bonds, months, date, url } = filing;
  const manyCountries = countries.length > 1, manyCurrencies = currencies.slice(1).reduce((sum, c) => sum + c.pct, 0) >= SECOND_CURRENCY;
  return (
    <section aria-labelledby="fund-report" className="mt-12 scroll-mt-28">
      <SectionHeading id="fund-report" title="From its report to the regulator" subtitle={`Everything it held on ${shortDate(date)}. Funds file this every quarter, and it is made public two months later.`} />
      <div className="mt-4"><Figures label={`What ${name} reports`} figures={figuresOf(filing)} /></div>
      <div className="mt-5 grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        {manyCountries && <FactsTable caption="By country" captionShown head="Country" columns={["Share of fund"]} rows={rowsOf(countries, (key) => <CountryName name={countryName(key)} />, "Other countries")} />}
        {manyCurrencies && <FactsTable caption="By currency" captionShown head="Priced in" columns={["Share of fund"]} rows={rowsOf(currencies, (key) => CURRENCIES.of(key) ?? key, "Other currencies")} />}
        {bonds && <FactsTable caption="Who it lends to" captionShown head="Borrower" columns={["Share of fund"]} rows={rowsOf(bonds.kinds, (key) => BORROWERS[key] ?? key, "Others")} />}
        {bonds && <FactsTable caption="When its bonds are repaid" captionShown head="Due" columns={["Share of fund"]} rows={rowsOf(bonds.due, (key) => DUE[key] ?? key, "Others")} />}
        {months.length > 0 && <FlowTable months={months} />}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        {manyCountries && <><span>{countries.some((c) => c.key === CAYMAN && c.pct >= WORTH_SAYING)
          ? "A country is where a company is registered, so many Chinese companies count as the Cayman Islands."
          : "A country is where a company or borrower is registered."}</span>{" "}</>}
        <span>Cash, hedges and collateral are left out.</span>{" "}
        {months.length > 0 && <><span>Money in and out covers every share class of the fund.</span>{" "}</>}
        <a href={url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">Read the original filing</a>
      </p>
    </section>
  );
}

/** What a US-listed fund told its regulator, where it has. */
export default function FundReport({ name, symbol }: { name: string; symbol: string }) {
  const { data } = useQuery({ queryKey: ["fund-report", symbol], queryFn: () => getReport(`fund:${symbol}`), staleTime: HOUR, retry: 1 });
  return data ? <FundReportView name={name} filing={data} /> : null;
}
