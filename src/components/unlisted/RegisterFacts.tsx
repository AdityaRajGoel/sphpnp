import type { ReactNode } from "react";
import type { UnlistedRegisters } from "@/hooks/use-unlisted-companies";
import { crore, filedDay } from "@/lib/filing-facts";
import { addressText, companyName } from "@/lib/names";
import { cinFacts, validCin } from "../../../supabase/functions/_shared/unlisted-registers";

type Row = [label: string, value: ReactNode, wide?: boolean];

const LICENCE_URL = "https://www.data.gov.in/government-open-data-license-india";
const link = "underline underline-offset-2 hover:text-foreground";

/** Company registers write a register's own capitals: "Active", "Public". */
const plain = (value: string | null): string | null => (value ? value.charAt(0).toUpperCase() + value.slice(1).toLowerCase() : null);

function rowsFor({ lei, mca }: UnlistedRegisters, profileCin: string | null): Row[] {
  const cin = mca?.cin ?? lei?.cin ?? validCin(profileCin);
  const coded = cinFacts(cin);
  const name = mca?.name ?? lei?.name ?? null;
  const address = mca?.address ?? lei?.address ?? null;
  const formed = mca?.registered ?? lei?.registered ?? null;
  const parent = lei?.direct_parent?.name ?? null;
  const top = lei?.ultimate_parent?.name ?? null;
  const rows: Array<Row | null> = [
    name ? ["Registered name", companyName(name), true] : null,
    cin && cin !== profileCin ? ["CIN", <span className="whitespace-nowrap">{cin}</span>, true] : null,
    formed ? ["Formed on", filedDay(formed)] : coded ? ["Formed in", String(coded.year)] : null,
    coded?.kind ? ["Type of company", coded.kind] : null,
    coded?.state ? ["Registered in", coded.state] : null,
    mca?.status ? ["Status", plain(mca.status)] : null,
    mca?.paid_up_capital ? ["Paid-up capital", crore(mca.paid_up_capital)] : null,
    mca?.authorised_capital ? ["Authorised capital", crore(mca.authorised_capital)] : null,
    mca?.activity ? ["Registered activity", plain(mca.activity)] : null,
    parent ? ["Owned by", companyName(parent)] : null,
    top && top !== parent ? ["Top parent company", companyName(top)] : null,
    address ? ["Registered office", addressText(address), true] : null,
  ];
  return rows.filter((r): r is Row => r !== null);
}

/** The company as official registers hold it: name, age, owner, capital and office. */
export function RegisterFacts({ registers, profileCin }: { registers: UnlistedRegisters | null; profileCin: string | null }) {
  if (!registers) return null;
  const { lei, leiUrl, mca, mcaUrl } = registers;
  const rows = rowsFor(registers, profileCin);
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="register-h" className="space-y-3">
      <h2 id="register-h" className="text-h3">Company registration</h2>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm sm:grid-cols-3">
        {rows.map(([label, value, wide]) => (
          <div key={label} className={`min-w-0 ${wide ? "col-span-2 sm:col-span-3" : ""}`}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 break-words font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {(lei || mca) && (
        <p className="text-xs text-muted-foreground">
          {lei && leiUrl && <>From the <a href={leiUrl} target="_blank" rel="noopener noreferrer" className={link}>Global LEI Index</a>, entry {lei.lei}. </>}
          {mca && mcaUrl && (
            <>Capital and status: Ministry of Corporate Affairs, <a href={mcaUrl} target="_blank" rel="noopener noreferrer" className={link}>Company Master Data</a>, Open Government Data Platform India, under the <a href={LICENCE_URL} target="_blank" rel="noopener noreferrer" className={link}>Government Open Data License - India</a>.</>
          )}
        </p>
      )}
    </section>
  );
}
