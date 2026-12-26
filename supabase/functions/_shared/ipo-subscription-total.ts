/**
 * An issue's overall subscription, against the shares the public could bid for.
 *
 * The source's subscription page divides by the whole issue, anchor investors' shares included,
 * so Atomberg read 73.13x at the top of a page whose own table says 132.64x, and Hotel Polo
 * Towers looked undersubscribed at 0.78x when it was 1.12x (Dec 2026).
 */
type Section = { title: string; tables?: string[][][] };
type Category = { category: string; times: number };

const figure = (text: string | undefined): number | null => {
  const n = Number((text ?? "").replace(/[,\sx]/gi, ""));
  return text && Number.isFinite(n) ? n : null;
};
/** One name for each bidder group: the two pages word them differently. Parts of a group (bNII, sNII) are left out. */
const group = (name: string): string | null =>
  /anchor/i.test(name) && !/ex\W*anchor/i.test(name) ? null
    : /^(QIB|Qualified Inst)/i.test(name) ? "qib"
    : /^(NII|Non[- ]Inst)/i.test(name) ? "nii"
    : /^(Retail|Individual)/i.test(name) ? "retail"
    : /^Employee/i.test(name) ? "employee"
    : /^(Shareholder|Policyholder)/i.test(name) ? name.slice(0, 5).toLowerCase()
    : null;

/** How far the groups' shares may be from the table's own total for the groups to stand for all of it. */
const COVERS = 0.01;

export function subscriptionTotal(sections: readonly Section[] | null | undefined, live: readonly Category[] = []): number | null {
  const table = (sections ?? []).filter((s) => /subscription/i.test(s.title)).flatMap((s) => s.tables ?? [])
    .find((t) => /subscription/i.test(t[0]?.[1] ?? "") && /offered/i.test(t[0]?.[2] ?? ""));
  if (!table) return null;
  const totalRow = table.find((row) => /^total/i.test(row[0] ?? ""));
  const stated = figure(totalRow?.[1]);
  const offered = figure(totalRow?.[2]);
  // While bidding runs the category page is read more often than this table: weigh its figures by the shares on offer.
  const shares = table.slice(1).flatMap((row) => {
    const name = group(row[0] ?? "");
    const n = figure(row[2]);
    return name && n ? [{ name, n }] : [];
  });
  const covered = shares.reduce((sum, s) => sum + s.n, 0);
  const times = new Map(live.flatMap((c) => { const name = group(c.category); return name ? [[name, c.times] as const] : []; }));
  if (offered && Math.abs(covered / offered - 1) <= COVERS && shares.every((s) => times.has(s.name))) {
    return Math.round((shares.reduce((sum, s) => sum + s.n * times.get(s.name)!, 0) / covered) * 100) / 100;
  }
  return stated;
}
