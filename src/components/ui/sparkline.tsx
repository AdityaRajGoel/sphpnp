import { useId } from "react";

type SparklineProps = {
  values: number[];
  width?: number;
  height?: number;
  /** Plain-language description for assistive tech; omit for a purely decorative sparkline. */
  label?: string;
  /** Fill under the line: a flat low-opacity wash, never a gradient. */
  area?: boolean;
  /** Dot on the last point. */
  dot?: boolean;
  /** Tone of the stroke. Price-change colours belong to real changes only: "auto" follows first-to-last. */
  tone?: "neutral" | "accent" | "auto";
  className?: string;
};

const TONE: Record<NonNullable<SparklineProps["tone"]>, string> = {
  neutral: "text-muted-foreground",
  accent: "text-secondary",
  auto: "",
};

/** A tiny line chart for table cells, stat tiles and cards. Plain SVG; the box is reserved so nothing shifts. */
export default function Sparkline({ values, width = 84, height = 28, label, area = true, dot = true, tone = "accent", className = "" }: SparklineProps) {
  const id = useId();
  const clean = values.filter((v) => Number.isFinite(v));
  if (clean.length < 2) return <span aria-hidden style={{ width, height }} className={`inline-block ${className}`} />;
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const span = max - min || 1;
  const pad = 2;
  const x = (i: number) => pad + (i / (clean.length - 1)) * (width - pad * 2);
  const y = (v: number) => pad + (1 - (v - min) / span) * (height - pad * 2);
  const pts = clean.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  const up = clean[clean.length - 1] >= clean[0];
  const colour = tone === "auto" ? (up ? "text-gain" : "text-destructive") : TONE[tone];
  return (
    <svg
      width={width} height={height} viewBox={`0 0 ${width} ${height}`}
      className={`inline-block align-middle ${colour} ${className}`}
      role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}
    >
      {area && <path id={id} d={`M${pts.join(" L")} L${x(clean.length - 1)},${height} L${x(0)},${height} Z`} fill="currentColor" fillOpacity={0.1} />}
      <polyline points={pts.join(" ")} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
      {dot && <circle cx={x(clean.length - 1)} cy={y(clean[clean.length - 1])} r="2" fill="currentColor" />}
    </svg>
  );
}
