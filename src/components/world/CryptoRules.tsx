import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";

const RULES: [string, string][] = [
  ["Tax on gains", "30%, plus surcharge and cess, whatever your income slab and however long you held the coin."],
  ["What you can deduct", "Only what the coin cost you. Exchange fees and other expenses are not allowed."],
  ["Losses", "A loss on one coin cannot be set off against a gain on another, or against any other income, and cannot be carried forward."],
  ["Tax deducted at source", "1% of the sale value on transfers above a yearly limit. It counts towards your final tax."],
  ["Gifts", "Coins received as a gift can be taxed in the hands of the person who gets them."],
  ["Regulation", "India has no law that regulates crypto as an investment, and it is not legal tender. Exchanges must register with the Financial Intelligence Unit under the anti-money-laundering rules."],
];

/** The wording the advertising council asks for on anything about crypto. */
const RISK_NOTICE = "Crypto products and NFTs are unregulated and can be highly risky. There may be no regulatory recourse for any loss from such transactions.";

/** Stands above the prices on every crypto page. */
export function CryptoNotice() {
  return <p className="rounded-lg border bg-muted/40 px-4 py-3 text-sm font-medium">{RISK_NOTICE} <Link to="/global-markets/crypto#rules" className="font-normal underline underline-offset-4 hover:text-secondary">Tax and rules in India</Link></p>;
}

/** How India treats crypto, and that this firm does not deal in it. */
export default function CryptoRules() {
  return (
    <Card className="overflow-hidden p-0">
      <dl className="text-sm">
        {RULES.map(([term, text]) => (
          <div key={term} className="grid gap-x-6 gap-y-0.5 border-b px-4 py-3 last:border-b-0 sm:grid-cols-[11rem_1fr] sm:px-5">
            <dt className="font-medium">{term}</dt>
            <dd className="text-muted-foreground">{text}</dd>
          </div>
        ))}
      </dl>
      <p className="border-t px-4 py-3 text-xs text-muted-foreground sm:px-5">
        Rajat Finance does not offer crypto trading; prices are here for information. The tax rules are a summary of the{" "}
        <a className="underline underline-offset-4 hover:text-secondary" href="https://www.incometaxindia.gov.in/w/section-115bbh-5" target="_blank" rel="noopener noreferrer">Income Tax Department's</a> and can change with each Budget. Check your own case with a tax adviser.
      </p>
    </Card>
  );
}
