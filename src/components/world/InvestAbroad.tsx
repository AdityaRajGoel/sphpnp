import { Link } from "react-router-dom";
import { SectionHeading } from "@/components/markets/chart-kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AutoTerm } from "@/components/ui/term";
import { INXGA_BANK_GUIDES, INXGA_CHARGES, INXGA_CHECKED_ON, INXGA_LINKS } from "@/lib/global-access";

/** Investing abroad through India INX Global Access. */
export default function InvestAbroad() {
  return (
    <section aria-labelledby="invest-abroad" className="scroll-mt-28">
      <SectionHeading id="invest-abroad" title="Invest in US stocks and ETFs from India" subtitle="Through India INX Global Access in GIFT City, regulated by IFSCA. The international broker holds your account." />
      <div className="mt-5 grid gap-5 lg:grid-cols-[1.3fr_1fr] [&>*]:min-w-0">
        <Card className="p-5 lg:self-start">
          <ol className="space-y-4">
            {[
              { title: "Open your account and complete KYC", body: <>Online and paperless, with DigiLocker KYC for resident Indians. Guides for <a className="underline underline-offset-4 hover:text-secondary" href={INXGA_LINKS.residentManual} target="_blank" rel="noopener noreferrer">residents</a> and <a className="underline underline-offset-4 hover:text-secondary" href={INXGA_LINKS.nriManual} target="_blank" rel="noopener noreferrer">non-residents</a>.</> },
              { title: "Fund it from your Indian bank under LRS", body: <>Any bank that allows foreign remittance under the Liberalised Remittance Scheme, or Form A2 at a branch with purpose code S0001. <a className="underline underline-offset-4 hover:text-gain" href={INXGA_LINKS.funding} target="_blank" rel="noopener noreferrer">Beneficiary details</a>; guides for {INXGA_BANK_GUIDES.map((g, i) => <span key={g.bank}>{i > 0 && ", "}<a className="underline underline-offset-4 hover:text-gain" href={g.href} target="_blank" rel="noopener noreferrer">{g.bank}</a></span>)}.</> },
              { title: "Trade on the app or in the browser", body: <>Free platforms, US stocks and ETFs, including fractional shares. Apps for <a className="underline underline-offset-4 hover:text-secondary" href={INXGA_LINKS.android} target="_blank" rel="noopener noreferrer">Android</a> and <a className="underline underline-offset-4 hover:text-secondary" href={INXGA_LINKS.ios} target="_blank" rel="noopener noreferrer">iOS</a>.</> },
            ].map((s, i) => (
              <li key={s.title} className="flex gap-3">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary/15 text-sm font-bold text-secondary">{i + 1}</span>
                <div>
                  <h3 className="font-semibold">{s.title}</h3>
                  <p className="mt-0.5 text-sm text-muted-foreground">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-6 flex flex-wrap gap-3">
            {/* Wraps on a 320px phone instead of pushing the page sideways (Button is nowrap by default). */}
            <Button asChild variant="outline">
              <a href={INXGA_LINKS.login} target="_blank" rel="noopener noreferrer">Log in</a>
            </Button>
          </div>
        </Card>

        <Card className="overflow-hidden p-0">
          {/* On phones each row stacks label over value, so a long charge wraps instead of clipping. */}
          <table className="w-full text-sm max-sm:block">
            <caption className="px-5 pb-1 pt-4 text-left font-semibold max-sm:block">Charges</caption>
            <tbody className="max-sm:block">
              {INXGA_CHARGES.map((c) => (
                <tr key={c.item} className="border-t first:border-t-0 max-sm:block max-sm:px-5 max-sm:py-3">
                  <th scope="row" className="px-5 py-2.5 text-left font-normal text-muted-foreground max-sm:block max-sm:p-0"><AutoTerm>{c.item}</AutoTerm></th>
                  <td className="px-5 py-2.5 text-right font-medium max-sm:mt-0.5 max-sm:block max-sm:whitespace-normal max-sm:break-words max-sm:p-0 max-sm:text-left">{c.charge}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t px-5 py-3 text-xs text-muted-foreground">
            As published by India INX Global Access, checked {INXGA_CHECKED_ON}. Event-specific charges may apply separately.
          </p>
        </Card>
      </div>

      <div className="mt-5 rounded-lg bg-muted/40 p-5 text-sm leading-relaxed">
        <h3 className="font-semibold">Before you invest abroad</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
          <li>India INX GA introduces you to an international broker such as Interactive Brokers or ViewTrade IFSC, which holds your funds and securities and executes your orders.</li>
          <li>Indian and GIFT City investor protection funds, exchange dispute resolution and grievance redressal do not cover these accounts.</li>
          <li>Orders are your own decisions; neither Rajat Finance nor India INX GA gives investment advice on global products. Tax applies as per your jurisdiction.</li>
          <li>Limits, tax and what to report in your return: <Link to="/learn/invest-in-foreign-shares-from-india" className="underline underline-offset-4 hover:text-secondary">how to buy foreign shares from India</Link>.</li>
        </ul>
      </div>
    </section>
  );
}
