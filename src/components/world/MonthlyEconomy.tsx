import { useQuery } from "@tanstack/react-query";
import TrendChart, { type TrendSeries } from "@/components/economy/TrendChart";
import { SectionHeading } from "@/components/markets/chart-kit";
import { Card } from "@/components/ui/card";
import FactsTable from "@/components/world/FactsTable";
import { economyFigures, getMonthlyEconomy, periodLabel, type EconomyFigure, type FigureKey } from "@/lib/monthly-economy";
import { plain } from "@/lib/world-instruments";

const DAY = 24 * 60 * 60_000;
const percent = (v: number) => plain(v, "%", 1);
const index = (v: number) => plain(v, "", 1);

const LABELS: Record<FigureKey, string> = { cpi: "Inflation", une: "Unemployment", cli: "Leading indicator", hpi: "House prices", rhp: "House prices after inflation" };

type Chart = { title: string; note: string; keys: FigureKey[]; format: (v: number) => string; zeroLine?: boolean };
const CHARTS: Chart[] = [
  { title: "Inflation", note: "Consumer prices, change on a year earlier.", keys: ["cpi"], format: percent, zeroLine: true },
  { title: "Unemployment", note: "Share of those working or looking for work, adjusted for the season.", keys: ["une"], format: percent },
  { title: "Leading indicator", note: "Early signs that tend to turn before the economy does. 100 is the long-run trend.", keys: ["cli"], format: index },
  { title: "House prices", note: "Change on a year earlier, by the quarter: as sold, and after inflation.", keys: ["hpi", "rhp"], format: percent, zeroLine: true },
];

function reading(figure: EconomyFigure, at: EconomyFigure["yearBefore"]) {
  if (!at) return "—";
  const format = figure.key === "cli" ? index : percent;
  return <>{format(at.value)}<span className="block text-xs font-normal text-muted-foreground">{periodLabel(figure.key, at.period)}</span></>;
}

/** The lines of one chart on a shared time axis, oldest first. */
function chartRows(lines: EconomyFigure[]) {
  const periods = [...new Set(lines.flatMap((f) => f.points.map((p) => p.period)))].sort();
  const values = lines.map((f) => ({ key: f.key, at: new Map(f.points.map((p) => [p.period, p.value])) }));
  return periods.map((x) => ({ x, ...Object.fromEntries(values.map((v) => [v.key, v.at.get(x) ?? null])) }));
}

function ChartCard({ chart, figures }: { chart: Chart; figures: EconomyFigure[] }) {
  const lines = figures.filter((f) => chart.keys.includes(f.key));
  const data = chartRows(lines);
  if (data.length < 2) return null;
  const key = lines[0].key;
  const formatX = (x: string) => periodLabel(key, x);
  const series: TrendSeries[] = lines.map((f) => ({ key: f.key, name: LABELS[f.key] }));
  return (
    <Card className="min-w-0 p-4">
      <h3 className="text-sm font-semibold">{chart.title}</h3>
      <p className="text-xs text-muted-foreground">{chart.note}</p>
      <div className="mt-3">
        <TrendChart
          data={data} series={series} formatX={formatX} formatY={chart.format} zeroLine={chart.zeroLine} domain={["auto", "auto"]} height={200}
          label={`${chart.title} from ${formatX(data[0].x)} to ${formatX(data[data.length - 1].x)}`}
        />
      </div>
    </Card>
  );
}

/** A country's newest monthly and quarterly figures from the OECD, with ten years of each. Renders nothing without any. */
export default function MonthlyEconomy({ code, place }: { code: string; place: string }) {
  const { data } = useQuery({ queryKey: ["monthly-economy", code], queryFn: () => getMonthlyEconomy(code), staleTime: DAY });
  const figures = data ? economyFigures(data.points, data.newest, code) : [];
  if (figures.length === 0) return null;
  return (
    <section aria-labelledby="monthly-figures" className="mt-12 scroll-mt-28">
      <SectionHeading id="monthly-figures" title="Latest figures, month by month" subtitle="The newest month or quarter each figure is out for, and ten years of it." />
      <div className="mt-4 grid [&>*]:min-w-0">
        <FactsTable
          caption={`${place}: latest monthly and quarterly figures`}
          head="Figure" columns={["Latest", "A year earlier"]}
          rows={figures.map((f) => ({ key: f.key, name: LABELS[f.key], cells: [reading(f, f.latest), reading(f, f.yearBefore)] }))}
        />
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {CHARTS.map((chart) => <ChartCard key={chart.title} chart={chart} figures={figures} />)}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Figures from the OECD, CC BY 4.0. The change in house prices is worked out from the OECD's price index.</p>
    </section>
  );
}
