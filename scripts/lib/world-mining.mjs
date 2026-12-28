// Reads the US Geological Survey's Mineral Commodity Summaries table: which countries mine each
// metal, this year and last, and their reserves. Tested in src/test/world-mining.test.ts.

/** The chapters kept, and which of a chapter's statistics is "what comes out of the ground" (for aluminium, out of the smelter). */
const METALS = [
  { chapter: 'GOLD', slug: 'gold', name: 'Gold', symbol: 'GC=F' },
  { chapter: 'SILVER', slug: 'silver', name: 'Silver', symbol: 'SI=F' },
  { chapter: 'PLATINUM-GROUP METALS', slug: 'platinum', name: 'Platinum', symbol: 'PL=F', made: 'Mine production: Platinum', left: null },
  { chapter: 'PLATINUM-GROUP METALS', slug: 'palladium', name: 'Palladium', symbol: 'PA=F', made: 'Mine production: Palladium', left: null },
  { chapter: 'COPPER', slug: 'copper', name: 'Copper', symbol: 'HG=F' },
  { chapter: 'ALUMINUM', slug: 'aluminium', name: 'Aluminium', symbol: 'ALI=F', made: 'Smelter production', left: null, smelted: true },
  { chapter: 'BAUXITE AND ALUMINA', slug: 'bauxite', name: 'Bauxite', symbol: null, made: 'Bauxite, mine production', left: 'Bauxite reserves' },
  { chapter: 'IRON ORE', slug: 'iron-ore', name: 'Iron ore', symbol: null, made: 'Mine production: Usable ore', left: 'Reserves (million metric tons): Crude ore' },
  { chapter: 'ZINC', slug: 'zinc', name: 'Zinc', symbol: null },
  { chapter: 'LEAD', slug: 'lead', name: 'Lead', symbol: null },
  { chapter: 'NICKEL', slug: 'nickel', name: 'Nickel', symbol: null },
  { chapter: 'TIN', slug: 'tin', name: 'Tin', symbol: null },
  { chapter: 'LITHIUM', slug: 'lithium', name: 'Lithium', symbol: null },
  { chapter: 'COBALT', slug: 'cobalt', name: 'Cobalt', symbol: null },
  { chapter: 'MANGANESE', slug: 'manganese', name: 'Manganese', symbol: null },
  { chapter: 'GRAPHITE (NATURAL)', slug: 'graphite', name: 'Graphite', symbol: null },
  { chapter: 'RARE EARTHS', slug: 'rare-earths', name: 'Rare earths', symbol: null },
];
/** Everything is stored in tonnes. */
const TONNES = { 'metric tons': 1, 'thousand metric tons': 1000, 'thousand metric dry tons': 1000, 'million metric tons': 1e6, kilograms: 0.001 };
const NAMES = { 'Congo (Kinshasa)': 'DR Congo', 'Congo (Brazzaville)': 'Congo', Burma: 'Myanmar', 'Korea, Republic of': 'South Korea', 'Korea, North': 'North Korea' };
const WORLD = 'World total';
const OTHER = 'Other countries';

/** Lines to cells, honouring quotes. */
function cells(line) {
  return [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1].replace(/^"|"$/g, '').replace(/""/g, '"').trim());
}

/** "13,000" to a number, the survey's dash to none; "W" (withheld) and "NA" stay unknown. */
const figure = (text) => (text === '\u2014' ? 0 : /^[\d,.]+$/.test(text ?? '') ? Number(text.replace(/,/g, '')) : null);

export function parseMining(csv) {
  const [head, ...lines] = csv.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean).map(cells);
  const at = (name) => head.indexOf(name);
  const [chapter, section, country, detail, unit, yearAt, value] = ['MCS chapter', 'Section', 'Country', 'Statistics_detail', 'Unit', 'Year', 'Value'].map(at);
  const rows = lines.filter((c) => c[section]?.startsWith('World')).map((c) => ({
    chapter: c[chapter], country: c[country], detail: c[detail].replace(/[:,]\s*rounded$/, ''), year: Number(c[yearAt]),
    value: figure(c[value]) === null || !TONNES[c[unit]] ? null : Number((figure(c[value]) * TONNES[c[unit]]).toPrecision(6)),
  }));
  const year = Math.max(...rows.map((r) => r.year));
  const metals = METALS.flatMap(({ chapter: name, made = 'Mine production', left = 'Reserves', ...metal }) => {
    const own = rows.filter((r) => r.chapter === name);
    const of = (place, statistic, y) => own.find((r) => r.country === place && r.detail === statistic && r.year === y)?.value ?? null;
    const facts = (place) => ({ now: of(place, made, year), before: of(place, made, year - 1), reserves: left ? of(place, left, year) : null });
    const world = facts(WORLD);
    if (world.now === null) return [];
    const places = [...new Set(own.filter((r) => r.detail === made || r.detail === left).map((r) => r.country))].filter((p) => p !== WORLD && p !== OTHER);
    // A country that neither mines nor has reserves is in the table only for its refineries.
    const mines = (p) => facts(p).now !== 0 || facts(p).reserves > 0;
    const countries = places.filter(mines).map((p) => ({ name: NAMES[p] ?? p, ...facts(p) })).sort((a, b) => (b.now ?? -1) - (a.now ?? -1));
    return [{ ...metal, world, countries }];
  });
  if (metals.length === 0) throw new Error('No metals found: is this the Mineral Commodity Summaries table?');
  return { year, metals };
}
