import { Link } from "react-router-dom";
import { diagramPicks, stepPath, type Connection, type LinkType } from "@/lib/connections";

const WIDTH = 900;
const NODE_W = 244;
const NODE_H = 46;
const ROW = 60;
const HUB_W = 164;
const HUB_X = (WIDTH - HUB_W) / 2;
const NAME_CHARS = 28;
const HUB_CHARS = 18;

const LABELS: Record<LinkType, string> = {
  parent: "Parent", subsidiary: "Subsidiary", associate: "Associate", joint_venture: "Joint venture", dealing: "Dealings",
  customer: "Customer", supplier: "Supplier", order: "Order notice", director: "Same director", investor: "Share deal",
};

/** SVG text has no `translate` in React's types; names stay as written in every language. */
const KEEP = { translate: "no" };

const clip = (text: string, most: number) => (text.length <= most ? text : `${text.slice(0, most - 1).trimEnd()}…`);

/** Words onto at most three lines. */
function wrap(text: string): string[] {
  const lines = text.split(/\s+/).reduce<string[]>((done, word) => {
    const last = done.at(-1);
    return last !== undefined && `${last} ${word}`.length <= HUB_CHARS ? [...done.slice(0, -1), `${last} ${word}`] : [...done, word];
  }, []);
  return lines.length > 3 ? [...lines.slice(0, 2), `${lines[2]}…`] : lines;
}

function Node({ entry, x, y, trail }: { entry: Connection; x: number; y: number; trail: readonly string[] }) {
  const to = entry.symbol ? stepPath(entry.symbol, trail) : entry.href;
  const box = (
    <>
      <title>{entry.name}</title>
      <rect x={x} y={y} width={NODE_W} height={NODE_H} rx={10} className={to ? "fill-card stroke-border group-hover:stroke-secondary group-focus-visible:stroke-ring group-focus-visible:[stroke-width:3]" : "fill-muted/40 stroke-border"} />
      <text x={x + NODE_W / 2} y={y + NODE_H / 2 + 5} textAnchor="middle" {...KEEP} className="fill-foreground text-[14px] font-medium">{clip(entry.name, NAME_CHARS)}</text>
    </>
  );
  return to ? <Link to={to} className="group outline-none">{box}</Link> : <g>{box}</g>;
}

/** The company in the middle and up to fourteen linked ones around it. The list below holds every one. */
export default function ConnectionsDiagram({ name, entries, trail }: { name: string; entries: Connection[]; trail: readonly string[] }) {
  const picks = diagramPicks(entries);
  const left = picks.slice(0, Math.ceil(picks.length / 2));
  const right = picks.slice(left.length);
  const height = Math.max(left.length, 2) * ROW + 16;
  const middle = height / 2;
  const hub = wrap(name);
  const sides = [{ list: left, x: 0, edge: NODE_W, hubEdge: HUB_X }, { list: right, x: WIDTH - NODE_W, edge: WIDTH - NODE_W, hubEdge: HUB_X + HUB_W }];
  return (
    <figure className="max-md:hidden">
      <svg viewBox={`0 0 ${WIDTH} ${height}`} role="group" aria-labelledby="diagram-title diagram-about" className="mx-auto h-auto w-full max-w-[60rem]">
        <title id="diagram-title">Picture of the linked companies</title>
        <desc id="diagram-about">The chosen company is in the middle, with lines to companies linked to it. Each line says the kind of link. The same companies are listed in full below.</desc>
        {sides.map(({ list, x, edge, hubEdge }) => list.map((entry, i) => {
          const y = middle - (list.length * ROW) / 2 + i * ROW + (ROW - NODE_H) / 2;
          const at = y + NODE_H / 2;
          // Flat beside the box, so the label sits on a level stretch.
          const flat = edge + (hubEdge - edge) * 0.7;
          return (
            <g key={entry.key}>
              <path d={`M ${edge} ${at} H ${flat} L ${hubEdge} ${middle}`} fill="none" className="stroke-border" strokeWidth={1.25} />
              <text x={(edge + flat) / 2} y={at - 5} textAnchor="middle" className="fill-muted-foreground text-[13px]">{LABELS[entry.facts[0].type]}</text>
              <Node entry={entry} x={x} y={y} trail={trail} />
            </g>
          );
        }))}
        <rect x={HUB_X} y={middle - 40} width={HUB_W} height={80} rx={12} className="fill-card stroke-secondary" strokeWidth={2} />
        {hub.map((line, i) => (
          <text key={line} x={WIDTH / 2} y={middle + 5 + (i - (hub.length - 1) / 2) * 18} textAnchor="middle" {...KEEP} className="fill-foreground text-[15px] font-semibold">{line}</text>
        ))}
      </svg>
      {entries.length > picks.length && <figcaption className="mt-2 text-center text-xs text-muted-foreground">{`The picture shows ${picks.length} of ${entries.length}. All of them are listed below.`}</figcaption>}
    </figure>
  );
}
