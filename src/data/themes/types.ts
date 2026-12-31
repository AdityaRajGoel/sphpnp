/** Why a company sits at a step: a line of sales it reported itself, or a dated notice to the exchange. */
export type Proof =
  /** Lines of the yearly sustainability report's product list, or of the quarterly segment note. Their shares add up. */
  | { from: "report" | "segment"; lines: string[] }
  | { from: "notice"; date: string; says: string; url: string };

export type Placement = { symbol: string; name: string; /** What it supplies at this step, in plain words. */ makes: string; proof: Proof };
export type ThemeStep = { id: string; title: string; /** What happens at this step. */ does: string; companies: Placement[] };

/** A figure from a ministry or regulator, read at the page linked. */
export type OfficialFigure = { value: string; label: string; asOf: string; source: string; url: string };

/** Everything else on the site that touches the theme. Each list holds the key its own page uses. */
export type ThemeLinks = {
  /** NSE's name for the index, as in index_valuation_daily. */
  indices: string[];
  etfs: string[];
  /** Direct-plan slugs in mf_schemes. */
  funds: string[];
  trusts: string[];
  /** nse_bonds.issuer. */
  bondIssuers: string[];
  /** ipo_pipeline.key. */
  ipos: string[];
  commodities: { name: string; href: string; why: string }[];
  /** world_stocks.symbol. */
  abroad: string[];
};

export type Theme = {
  slug: string; title: string;
  /** One line under the title. */
  lead: string;
  /** How the business works, two or three sentences. */
  how: string;
  steps: ThemeStep[];
  figures: OfficialFigure[];
  /** Words that mark an announcement as part of the theme: stems for the database, the pattern for the exact match. */
  words: { stems: string[]; exact: RegExp; /** Work for a customer in the field that is not work in the field. */ not?: RegExp };
  links: ThemeLinks;
};
