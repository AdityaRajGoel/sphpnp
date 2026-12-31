import { Card } from "@/components/ui/card";
import { runText, type SectorHistory, type SectorLine } from "@/lib/fpi-sector-history";
import { SectorName, shareText, signedNet } from "./fpi-sector-parts";

const boughtText = (l: SectorLine) => `Net buying in ${l.bought} of the last ${l.given} fortnights`;

/** Phones: one sector to a line, with its total, share of holdings and current run. */
export function FpiSectorPhoneList({ history, periodLabel }: { history: SectorHistory; periodLabel: string }) {
  return (
    <Card className="p-0 md:hidden">
      <ul>
        {history.lines.map((l) => (
          <li key={l.sector} className="border-b p-3 text-sm last:border-0">
            <div className="flex items-start justify-between gap-3">
              <SectorName name={l.sector} className="inline-flex min-h-11 min-w-0 items-center font-medium" />
              <p className="shrink-0 text-right">
                <span className="block font-semibold tabular-nums">{l.total === null ? "Not given" : `${signedNet(l.total)} Cr`}</span>
                <span className="block text-xs text-muted-foreground">{`Total, ${periodLabel}`}</span>
              </p>
            </div>
            <p className="text-xs text-muted-foreground">{`Share of all foreign holdings: ${shareText(l.share)}, a year before ${shareText(l.shareBefore)}`}</p>
            <p className="mt-1 text-xs">{runText(l.run)}</p>
            <p className="text-xs text-muted-foreground">{boughtText(l)}</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Wider screens: how often and how long, under the grid. */
export function FpiSectorRuns({ history }: { history: SectorHistory }) {
  return (
    <div className="mt-8 hidden md:block">
      <h3 className="font-semibold">How often, and the current run</h3>
      <p className="text-sm text-muted-foreground">{`Fortnights with net buying among the last ${history.columns.length}, and how long the latest direction has lasted.`}</p>
      <Card className="mt-3 overflow-hidden p-0">
        <table className="w-full text-sm">
          <caption className="sr-only">Fortnights with net buying and the current run for each NSDL sector</caption>
          <thead>
            <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
              <th scope="col" className="px-4 py-2 text-left font-medium">NSDL sector</th>
              <th scope="col" className="px-4 py-2 text-left font-medium">Net buying</th>
              <th scope="col" className="px-4 py-2 text-left font-medium">Current run</th>
            </tr>
          </thead>
          <tbody>
            {history.lines.map((l) => (
              <tr key={l.sector} className="border-b last:border-0">
                <th scope="row" className="px-4 py-2 text-left font-normal"><SectorName name={l.sector} /></th>
                <td className="px-4 py-2 tabular-nums">{`${l.bought} of the last ${l.given} fortnights`}</td>
                <td className="px-4 py-2">{runText(l.run)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
