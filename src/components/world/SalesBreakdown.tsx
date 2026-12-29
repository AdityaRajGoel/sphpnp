import { Card } from "@/components/ui/card";
import Figures, { type Figure } from "@/components/world/Figures";
import type { SalesPart, SalesSplit } from "@/lib/sec-company";
import { CURRENCY_WORDS, plain, scaleFor, signed, signedTone, type Scale } from "@/lib/world-instruments";
import { REMAINDER } from "../../../supabase/functions/_shared/sec-sales";

const SPLITS = [
  { key: "product", title: "By product or service" },
  { key: "segment", title: "By business segment" },
  { key: "region", title: "By country or region" },
] as const;

const monthOf = (iso: string): string => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
const currencyWords = (code: string): string => CURRENCY_WORDS[code] ?? code;
const shareOf = (part: SalesPart, total: number): number | null => (part.name !== REMAINDER && part.value >= 0 ? (part.value / total) * 100 : null);
const changeOf = ({ name, value, before }: SalesPart): number | null => (name !== REMAINDER && before !== null && before > 0 && value >= 0 ? (value / before - 1) * 100 : null);

/** Groups of countries that say only where the sales are not. */
const LEFTOVER = /^(?:all )?(?:others?|rest|foreign|international|non|outside)\b/i;

/** "Sales of products" says nothing about the company; its largest business does. */
const PLAIN_SALES = /^(?:sales? of )?(?:goods|products?|services?)(?: sales)?$/i;

/** The year's sales, what brought in most of them and the largest named market. */
function headline({ end, currency, total, before, product, segment, region }: SalesSplit, scale: Scale): Figure[] {
  const largest = (label: string, part: SalesPart | undefined): Figure[] => (part ? [{ label, value: label === "Largest part" ? <span translate="no">{part.name}</span> : part.name, note: `${plain(shareOf(part, total), "%")} of sales` }] : []);
  return [
    { label: `Sales in the year to ${monthOf(end)}`, value: `${plain(total / scale.divide, "", scale.digits)} ${scale.name} ${currencyWords(currency)}`, note: before ? `${signed((total / before - 1) * 100)} on the year before` : undefined },
    ...largest("Largest part", product && !(segment && PLAIN_SALES.test(product[0].name)) ? product[0] : segment?.[0]),
    ...largest("Largest market", region?.find((p) => !LEFTOVER.test(p.name))),
  ];
}

const COLUMNS = ["max-w-3xl", "lg:grid-cols-2", "lg:grid-cols-2 xl:grid-cols-3"];

/** Only countries have a Hindi name; a product's name would come out half translated. */
function SplitTable({ title, parts, total, scale, named }: { title: string; parts: SalesPart[]; total: number; scale: Scale; named: boolean }) {
  return (
    <Card tabIndex={0} role="region" aria-label={title} className="self-start overflow-x-auto p-0">
      <table className="w-full text-sm">
        <caption className="px-4 pb-1 pt-4 text-left font-semibold">{title}</caption>
        <thead className="text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2 text-left font-medium"><span className="sr-only">Part</span></th>
            <th scope="col" className="px-2 py-2 text-right align-bottom font-medium">Sales</th>
            <th scope="col" className="px-2 py-2 text-right align-bottom font-medium">Share</th>
            <th scope="col" className="px-4 py-2 text-right align-bottom font-medium">Change</th>
          </tr>
        </thead>
        <tbody>
          {parts.map((part) => {
            const share = shareOf(part, total), change = changeOf(part);
            return (
              <tr key={part.name} className="border-t">
                <th scope="row" className="min-w-28 px-4 py-2 text-left font-normal">
                  <span translate={named ? "no" : undefined}>{part.name}</span>
                  {share !== null && <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-secondary" style={{ width: `${Math.min(100, share)}%` }} /></span>}
                </th>
                <td className="whitespace-nowrap px-2 py-2 text-right align-top tabular-nums">{plain(part.value / scale.divide, "", scale.digits)}</td>
                <td className="whitespace-nowrap px-2 py-2 text-right align-top tabular-nums">{plain(share, "%")}</td>
                <td className={`whitespace-nowrap px-4 py-2 text-right align-top tabular-nums ${signedTone(change)}`}>{change === null ? "—" : signed(change)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

type Props = { name: string; sales: SalesSplit; /** The accounts' own revenue for the year, when it is another figure. */ revenue?: number | null };

/** A company's sales by product, business segment and region, as its yearly report splits them. */
export default function SalesBreakdown({ name, sales, revenue = null }: Props) {
  const shown = SPLITS.flatMap(({ key, title }) => { const parts = sales[key]; return parts ? [{ title, parts, named: key !== "region" }] : []; });
  const scale = scaleFor([sales.total]);
  const amount = (value: number): string => plain(value / scale.divide, "", scale.digits);
  return (
    <>
      <Figures label={`Sales of ${name}`} figures={headline(sales, scale)} />
      {revenue !== null && (
        <p className="mt-3 max-w-3xl text-sm text-muted-foreground">
          <span>{`These parts add up to ${amount(sales.total)}. The accounts below show ${amount(revenue)} as revenue for the same year.`}</span>{" "}
          <span>One of the two counts amounts the other leaves out, such as excise duty, interest paid or other income.</span>
        </p>
      )}
      <div className={`mt-5 grid gap-5 [&>*]:min-w-0 ${COLUMNS[shown.length - 1]}`}>
        {shown.map(({ title, parts, named }) => <SplitTable key={title} title={title} parts={parts} named={named} total={sales.total} scale={scale} />)}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        <span>{`Amounts in ${scale.name} ${currencyWords(sales.currency)}.`}</span>{" "}
        <span>As the company splits them in its yearly report to the US regulator. Change is from the year before; a dash means the report gives no figure to compare.</span>
      </p>
    </>
  );
}
