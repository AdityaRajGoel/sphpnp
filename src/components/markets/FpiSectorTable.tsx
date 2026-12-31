import { Card } from "@/components/ui/card";
import { fullDate } from "@/components/sectors/format";
import type { SectorHistory, SectorLine } from "@/lib/fpi-sector-history";
import { SectorName, columnDate, heldText, shade, shareText, signedNet, totalClass } from "./fpi-sector-parts";

const HEAD = "px-1 py-2 text-right align-bottom font-medium";
const NUM = "whitespace-nowrap px-1.5 py-1 text-right tabular-nums";
const STICKY = "sticky left-0 z-10 bg-card py-1 pl-3 pr-2 text-left";

function Row({ line, name, biggest, strong }: { line: SectorLine; name: React.ReactNode; biggest: number; strong?: boolean }) {
  return (
    <tr className={strong ? "border-t-2 font-semibold" : "border-b"}>
      <th scope="row" className={`${STICKY} min-w-32 ${strong ? "font-semibold" : "font-normal"}`}>{name}</th>
      <td className={`${NUM} border-r ${totalClass(line.total)}`}>{signedNet(line.total)}</td>
      {line.cells.map((v, i) => (
        <td key={i} className="p-px">
          <span className={`block whitespace-nowrap rounded-sm px-1 py-1 text-right tabular-nums ${shade(strong ? null : v, biggest)}`}>{signedNet(v)}</span>
        </td>
      ))}
      <td className={`${NUM} border-l`}>{heldText(line.held)}</td>
      <td className={NUM}>{shareText(line.share)}</td>
      <td className={`${NUM} pr-3`}>{shareText(line.shareBefore)}</td>
    </tr>
  );
}

export default function FpiSectorTable({ history, periodLabel }: { history: SectorHistory; periodLabel: string }) {
  const biggest = Math.max(0, ...history.lines.flatMap((l) => l.cells.map((v) => Math.abs(v ?? 0))));
  return (
    <Card tabIndex={0} className="min-w-0 overflow-x-auto p-0">
      <table className="w-full text-xs">
        <caption className="sr-only">Net equity bought or sold by foreign investors, by NSDL sector and fortnight, ₹ crore</caption>
        <thead>
          <tr className="border-b text-muted-foreground">
            <th scope="col" className={`${STICKY} align-bottom font-medium`}>NSDL sector</th>
            <th scope="col" className={`${HEAD} border-r text-foreground`}>{`Total, ${periodLabel}`}</th>
            {history.columns.map((f) => <th key={f} scope="col" className={HEAD}>{columnDate(f)}</th>)}
            <th scope="col" className={`${HEAD} border-l`}>Shares held, ₹ Cr</th>
            <th scope="col" className={HEAD}>Share of all</th>
            <th scope="col" className={`${HEAD} pr-3`}>A year before</th>
          </tr>
        </thead>
        <tbody>
          {history.lines.map((l) => <Row key={l.sector} line={l} biggest={biggest} name={<SectorName name={l.sector} />} />)}
          <Row line={history.all} biggest={biggest} name="All, NSDL total" strong />
        </tbody>
      </table>
      <p className="border-t p-3 text-xs text-muted-foreground">
        {`Shares held and shares of all are as on ${fullDate(history.last)}. A year before means ${fullDate(history.yearBefore)}.`}
      </p>
    </Card>
  );
}
