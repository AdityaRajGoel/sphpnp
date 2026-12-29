import type { Theme } from "./types";

export const SOLAR: Theme = {
  slug: "solar", title: "Solar power",
  lead: "The listed companies that make solar cells and panels, build solar plants and sell the electricity.",
  how: "Cells turn sunlight into electricity, and dozens of them are sealed into a panel, also called a module. Builders bolt panels onto land or roofs, and the owner sells the power, usually on a 25-year contract. Government projects may use only panels and cells from an approved list of factories.",
  steps: [
    {
      id: "panels", title: "Cells and panels", does: "Make the cells and seal them into panels.",
      companies: [
        { symbol: "WAAREEENER", name: "Waaree Energies", makes: "Solar panels", proof: { from: "segment", lines: ["Solar Photovoltaic Modules"] } },
        { symbol: "PREMIERENE", name: "Premier Energies", makes: "Cells and panels", proof: { from: "report", lines: ["Photovoltaic Solar Cells", "Photovoltaic Solar Modules"] } },
        { symbol: "EMMVEE", name: "Emmvee Photovoltaic", makes: "Solar panels", proof: { from: "segment", lines: ["Photovoltaics Modules (PV)"] } },
        { symbol: "SAATVIKGL", name: "Saatvik Green Energy", makes: "Solar panels", proof: { from: "report", lines: ["Solar PV Modules"] } },
        { symbol: "WEBELSOLAR", name: "Websol Energy", makes: "Cells and panels", proof: { from: "report", lines: ["Photovoltaic Solar Cells", "Photovoltaic Solar Modules"] } },
      ],
    },
    {
      id: "build", title: "Build the plants", does: "Design the plant, buy the parts, put it up and look after it.",
      companies: [
        { symbol: "SWSOLAR", name: "Sterling and Wilson Renewable", makes: "Solar plants and their upkeep", proof: { from: "segment", lines: ["EPC business", "Operation and maintenance service"] } },
        { symbol: "WAAREERTL", name: "Waaree Renewable Technologies", makes: "Solar plants", proof: { from: "segment", lines: ["EPC Contracts - Solar Power Plants"] } },
        { symbol: "KPIGREEN", name: "KPI Green Energy", makes: "Plants for others, and its own", proof: { from: "report", lines: ["Construction and maintenance of power plants", "Electric power generation using renewable energy"] } },
        { symbol: "HARSHA", name: "Harsha Engineers", makes: "Solar plants beside its bearing parts", proof: { from: "segment", lines: ["Solar-EPC and O&M"] } },
      ],
    },
    {
      id: "homes", title: "Rooftops and pumps", does: "Sell complete systems to homes, shops and farms.",
      companies: [
        { symbol: "UTLSOLAR", name: "Fujiyama Power Systems", makes: "Rooftop solar systems", proof: { from: "report", lines: ["Solar Power Generating System"] } },
        { symbol: "GKENERGY", name: "GK Energy", makes: "Solar water pumps", proof: { from: "notice", date: "2026-12-04", says: "Order of ₹118 crore for solar water pumps from Maharashtra's power distribution company", url: "https://nsearchives.nseindia.in/corporate/xbrl/REG30_PARA_B_25014_WebXMLFile_20261204_093851220.xml" } },
      ],
    },
    {
      id: "sell", title: "Own plants and sell power", does: "Own the plants and earn from each unit of electricity.",
      companies: [
        { symbol: "ADANIGREEN", name: "Adani Green Energy", makes: "Solar and wind power", proof: { from: "segment", lines: ["Renewable power generation and other related ancillary activities"] } },
        { symbol: "NTPCGREEN", name: "NTPC Green Energy", makes: "Solar power", proof: { from: "report", lines: ["Power Generation from - Solar"] } },
        { symbol: "ACMESOLAR", name: "ACME Solar", makes: "Solar and other renewable power", proof: { from: "report", lines: ["Electric power generation using renewable energy"] } },
        { symbol: "TATAPOWER", name: "Tata Power", makes: "Renewable plants, rooftops and panels", proof: { from: "segment", lines: ["Renewables"] } },
      ],
    },
  ],
  figures: [
    { value: "180.54 GW", label: "Solar capacity in India, up from 132.85 GW a year earlier", asOf: "30 November 2026", source: "PIB", url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2355165&reg=48&lang=2" },
    { value: "231 GW a year", label: "Panel factories on the government's approved list", asOf: "December 2026", source: "PIB", url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2355165&reg=48&lang=2" },
    { value: "49 GW a year", label: "Cell factories on the approved list", asOf: "December 2026", source: "PIB", url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2355165&reg=48&lang=2" },
  ],
  words: { stems: ["solar", "photovolt"], exact: /\bsolar|photovolt/i },
  links: {
    indices: ["Nifty Power"],
    etfs: ["GROWWPOWER", "POWERIETF"],
    funds: ["dsp-natural-resources-and-new-energy-fund", "icici-prudential-energy-opportunities-fund", "baroda-bnp-paribas-energy-opportunities-fund"],
    trusts: ["ANZEN", "INDIGRID"],
    bondIssuers: ["Indian Renewable Energy Development Agency Limited", "NTPC Green Energy Limited", "Tata Power Renewable Energy Limited"],
    ipos: ["rayzonsolar", "cosmicpvpower", "junipergreenenergy", "inoxcleanenergy", "soleosenergy"],
    commodities: [{ name: "Silver", href: "/global-markets/commodities/silver", why: "Carries the current off each cell" }, { name: "Aluminium", href: "/global-markets/commodities/aluminium", why: "Panel frames and mounts" }, { name: "Copper", href: "/global-markets/commodities/copper", why: "Cables and inverters" }],
    abroad: [],
  },
};
