import { shade } from "./shade";

const KEY = [
  { label: "No steady link", sample: 0 },
  { label: "Often the same way", sample: 0.45 },
  { label: "Very close", sample: 0.9 },
  { label: "Opposite ways (dashed)", sample: -0.45 },
];

export default function ShadeKey() {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground" aria-label="What the shading means">
      {KEY.map((k) => (
        <li key={k.label} className="flex items-center gap-1.5"><span aria-hidden className={`h-4 w-6 rounded ${shade(k.sample)}`} /><span>{k.label}</span></li>
      ))}
    </ul>
  );
}
