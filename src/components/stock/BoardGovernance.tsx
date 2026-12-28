import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { Card } from "@/components/ui/card";
import TileGrid from "@/components/ui/tile-grid";
import SectionHeader from "@/components/ui/section-header";
import CompanyLink from "@/components/stock/CompanyLink";
import FilingSource from "@/components/stock/FilingSource";
import WordList from "@/components/stock/WordList";
import { useStackTable } from "@/hooks/use-stack-table";
import { directorPath, type BoardMember } from "@/lib/directors";
import { boardMix, boardOrder, filedDay, filedMonth, groupPenalties, type Filed } from "@/lib/filing-facts";
import { revealSection } from "@/lib/motion";
import { companyName, personName } from "@/lib/names";
import type { Director, Governance } from "../../../supabase/functions/_shared/filing-governance";

const DIRECTORS_SHOWN = 10;

function Figure({ label, value, note }: { label: string; value: string; note?: string | null }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold tabular-nums">{value}</dd>
      {note && <dd className="text-xs text-muted-foreground">{note}</dd>}
    </div>
  );
}

/** Companies this site has a page for, then the count the filing gives when it is higher. */
function OtherBoards({ director, member, symbol: here }: { director: Director; member: BoardMember | undefined; symbol: string }) {
  const own = (member?.symbols ?? []).filter((s) => s !== here);
  const others = Math.max((director.listed_boards ?? 1) - 1, own.length);
  if (others === 0) return <span className="text-muted-foreground">None</span>;
  if (own.length === 0) return <>{others}</>;
  return (
    <span className="flex flex-wrap gap-x-2 gap-y-1">
      {own.map((symbol) => <Link key={symbol} to={`/stock/${symbol}`} className="font-medium text-secondary underline-offset-2 hover:underline">{symbol}</Link>)}
      {others > own.length && <span className="text-muted-foreground">+{others - own.length} more</span>}
    </span>
  );
}

function Notices({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-5 border-t border-border pt-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="mt-2 space-y-3 text-sm">{children}</ul>
    </div>
  );
}

/** Who runs and oversees the company, and how it answered investors, from the quarterly governance filing. */
export default function BoardGovernance({ filing, members, symbol }: { filing: Filed<Governance> | null; members: BoardMember[]; symbol: string }) {
  const [all, setAll] = useState(false);
  const table = useStackTable();
  if (!filing) return null;
  const g = filing.data;
  const memberOf = (d: Director) => members.find((m) => m.din === d.din);
  const directors = boardOrder(g.directors);
  const shown = all ? directors : directors.slice(0, DIRECTORS_SHOWN);
  const meetings = g.board_meetings.filter((m) => m.present !== null && m.total);
  const attended = meetings.reduce((n, m) => n + (m.present ?? 0), 0);
  const seatsTotal = meetings.reduce((n, m) => n + (m.total ?? 0), 0);
  const c = g.complaints;

  return (
    <motion.section {...revealSection} aria-labelledby="board-heading">
      <SectionHeader compact id="board-heading" title="Board and governance" className="mb-4"
        description={<>Directors, committees and investor complaints for the quarter to {filedMonth(filing.period_end)}.</>} />
      <Card className="p-4 sm:p-5">
        <TileGrid as="dl" plain tablet={4}>
          <Figure label="Directors" value={String(directors.length)} note={boardMix(directors)} />
          {meetings.length > 0 && <Figure label="Board meeting attendance" value={`${Math.round((attended / seatsTotal) * 100)}%`} note={`${meetings.length} ${meetings.length === 1 ? "meeting" : "meetings"} since ${filedMonth(meetings[meetings.length - 1].date)}`} />}
          {c && <Figure label="Investor complaints" value={`${c.received ?? 0} received`} note={[c.opening ? `${c.opening} carried over` : null, `${c.resolved ?? 0} resolved`, c.pending === null ? null : `${c.pending} still open`].filter(Boolean).join(", ")} />}
          {g.cyber_incidents !== null && <Figure label="Cyber incidents reported" value={String(g.cyber_incidents)} note="in the quarter" />}
        </TileGrid>

        <div className="mt-5 border-t border-border pt-2 max-md:-mx-4">
          <table ref={table} className="data-table stack-table w-full text-sm">
            <caption className="sr-only">Directors, their role, when they joined and the other listed boards they sit on</caption>
            <thead>
              <tr className="text-left text-muted-foreground">
                <th scope="col" className="py-2 pr-3 font-medium">Director</th>
                <th scope="col" className="py-2 pr-3 font-medium">Role</th>
                <th scope="col" className="py-2 pr-3 font-medium">On the board since</th>
                <th scope="col" className="py-2 font-medium">Other listed boards</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((d) => (
                <tr key={d.din ?? d.name} className="border-t border-border align-top">
                  <th scope="row" className="py-2.5 pr-3 text-left font-medium"><CompanyLink href={memberOf(d) ? directorPath(memberOf(d)!.slug) : null}>{personName(d.name)}</CompanyLink></th>
                  <td className="py-2.5 pr-3"><WordList words={[...d.roles, d.category]} /></td>
                  <td className="whitespace-nowrap py-2.5 pr-3 tabular-nums">{d.appointed ? filedMonth(d.appointed) : "—"}</td>
                  <td className="py-2.5"><OtherBoards director={d} member={memberOf(d)} symbol={symbol} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {directors.length > DIRECTORS_SHOWN && (
          <button type="button" onClick={() => setAll(!all)} className="mt-2 min-h-11 text-sm font-medium text-secondary underline-offset-2 hover:underline md:min-h-0">
            {all ? "Show fewer" : `Show all ${directors.length}`}
          </button>
        )}

        {g.committees.length > 0 && (
          <details className="group mt-5 border-t border-border pt-4">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold md:min-h-0">Board committees ({g.committees.length})</summary>
            <dl className="mt-3 grid gap-4 sm:grid-cols-2">
              {g.committees.map((committee) => (
                <div key={committee.name}>
                  <dt className="text-xs text-muted-foreground">{personName(committee.name)}</dt>
                  <dd className="mt-0.5 text-sm">{committee.members.map((m) => `${personName(m.name)}${m.chair ? " (chair)" : ""}`).join(", ")}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}

        {g.penalties.length > 0 && (
          <Notices title={`Fines and orders disclosed (${g.penalties.length})`}>
            {groupPenalties(g.penalties).map((p) => (
              <li key={`${p.authority}|${p.date}|${p.action}|${p.reason}`}>
                <p className="font-medium">{p.authority}<span className="font-normal text-muted-foreground">{p.date && `, ${filedDay(p.date)}`}{p.orders > 1 && ` (${p.orders} orders)`}</span></p>
                <p className="mt-0.5 break-words text-muted-foreground">{p.action}</p>
                {p.reason && <p className="mt-0.5 break-words text-muted-foreground">Reason given: {p.reason}</p>}
              </li>
            ))}
          </Notices>
        )}
        {g.acquisitions.length > 0 && (
          <Notices title={`Stakes bought in unlisted companies (${g.acquisitions.length})`}>
            {g.acquisitions.map((a) => (
              <li key={`${a.company}|${a.date}`}>
                <span className="font-medium">{companyName(a.company)}</span>
                <span className="text-muted-foreground">{a.pct === null ? "" : `, ${a.pct}% bought`}{a.date && `, ${filedDay(a.date)}`}</span>
              </li>
            ))}
          </Notices>
        )}
      </Card>
      <FilingSource filing={filing} />
    </motion.section>
  );
}
