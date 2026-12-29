import CompanyLink from "@/components/stock/CompanyLink";
import { linkHref, shortCompanyName, type PageFinder } from "@/lib/company-links";
import { eventFacts, eventHeadline, eventLabel, inBrief, salesShare, type StoredEvent, type YearlySales } from "@/lib/company-events";
import { filedDay } from "@/lib/filing-facts";
import { shortRupees, webHref } from "@/lib/stock-disclosures";
import { cn } from "@/lib/utils";

/** What the figure on the right is: a price paid, the value of an order, or a planned spend. */
const AMOUNT_LABELS: Partial<Record<StoredEvent["kind"], string>> = {
  order: "Order value", order_given: "Order value", acquisition: "Price", sale: "Price", new_company: "Invested", agreement: "Paid", capacity: "Planned spend", new_business: "Planned spend",
};

type Props = {
  event: StoredEvent;
  /** On the market page each row also names the company that announced it. */
  showCompany?: boolean;
  findPage?: PageFinder;
  /** The announcing company's yearly sales, to size an order against. */
  sales?: YearlySales;
  className?: string;
};

/** One announcement: what happened, with whom, for how much, and the filing itself. */
export default function EventRow({ event: e, showCompany = false, findPage, sales, className }: Props) {
  const { name, text } = eventHeadline(e);
  const facts = eventFacts(e);
  const href = webHref(e.source_url);
  const share = salesShare(e, sales);
  const page = e.party_symbol ? linkHref("stock", e.party_symbol) : name && findPage ? findPage(name) : null;
  const title = name && (e.kind === "merger" ? name : shortCompanyName(name));
  return (
    <li className={cn("grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 py-4 first:pt-0 last:pb-0 sm:grid-cols-[9rem_minmax(0,1fr)_auto] sm:gap-x-6", className)}>
      <p className="min-w-0 break-words text-xs text-muted-foreground sm:pt-0.5">
        <span className="font-medium text-foreground sm:block">{eventLabel(e)}</span> <span aria-hidden="true" className="sm:hidden">·</span> <time dateTime={e.event_date} className="whitespace-nowrap">{filedDay(e.event_date)}</time>
      </p>
      <div className="text-right tabular-nums sm:order-last">
        {e.amount !== null && <p className="font-semibold"><span className="sr-only">{AMOUNT_LABELS[e.kind] ?? "Amount"}</span> {shortRupees(e.amount)}</p>}
        {share && <p className="max-w-36 text-xs text-muted-foreground">{share}</p>}
      </div>
      <div className="col-span-2 min-w-0 sm:col-span-1">
      {showCompany && <h3 className="break-words font-semibold"><CompanyLink href={linkHref("stock", e.symbol)}>{shortCompanyName(e.company ?? e.symbol)}</CompanyLink></h3>}
      {title && (showCompany
        ? <p className="mt-0.5 break-words text-sm font-medium"><CompanyLink href={page}>{title}</CompanyLink></p>
        : <h3 className="break-words font-semibold"><CompanyLink href={page}>{title}</CompanyLink></h3>)}
      {text && <p className="mt-0.5 max-w-3xl break-words text-sm text-muted-foreground">{showCompany ? inBrief(text) : text}</p>}
      {(facts.length > 0 || href) && (
        <dl className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-xs">
          {facts.map((f) => (
            <div key={f.label} className="min-w-0 max-w-full break-words"><dt className="inline text-muted-foreground">{f.label}</dt>{" "}<dd className="inline font-medium tabular-nums">{f.value}</dd></div>
          ))}
          {href && <div><dt className="sr-only">Source</dt><dd><a href={href} target="_blank" rel="noopener noreferrer nofollow" className="text-muted-foreground underline underline-offset-2 hover:text-foreground">Filing</a></dd></div>}
        </dl>
      )}
      </div>
    </li>
  );
}
