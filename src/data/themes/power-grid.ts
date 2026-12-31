import type { Theme } from "./types";

export const POWER_GRID: Theme = {
  slug: "power-grid", title: "Power grid",
  lead: "The listed companies that own India's power lines, and make the towers, wires, transformers and meters.",
  how: "Electricity leaves a power plant at high voltage, travels on transmission lines, and is stepped down by transformers before it reaches a home. New lines are awarded by bidding, and the winner earns a fixed yearly fee for 35 years. The builders and equipment makers are paid as each line goes up.",
  steps: [
    {
      id: "owners", title: "Own the lines", does: "Win the right to a line, build it and collect a yearly fee.",
      companies: [
        { symbol: "POWERGRID", name: "Power Grid Corporation", makes: "National transmission network", proof: { from: "report", lines: ["Transmission"] } },
        { symbol: "ADANIENSOL", name: "Adani Energy Solutions", makes: "Transmission lines and smart meters", proof: { from: "segment", lines: ["Transmission", "Smart Meter"] } },
      ],
    },
    {
      id: "build", title: "Put up lines and substations", does: "Raise the towers, string the wires and build substations.",
      companies: [
        { symbol: "KEC", name: "KEC International", makes: "Lines, towers and their parts", proof: { from: "report", lines: ["Construction/erection and maintenance of power and transmission lines", "Manufacturing of T&D structures, distribution poles"] } },
        { symbol: "TRANSRAILL", name: "Transrail Lighting", makes: "Lines and towers", proof: { from: "report", lines: ["Construction, erection, and maintenance of power transmission and distribution lines", "Manufacture of metal frameworks or skeletons for construction and parts thereof"] } },
      ],
    },
    {
      id: "transformers", title: "Transformers and switchgear", does: "Raise and lower the voltage, and cut the power when something goes wrong.",
      companies: [
        { symbol: "POWERINDIA", name: "Hitachi Energy India", makes: "Transformers and switchgear", proof: { from: "report", lines: ["Manufacture of electric motors, generators, transformers and electricity distribution and control apparatus"] } },
        { symbol: "GVT&D", name: "GE Vernova T&D India", makes: "Transformers, switches and line equipment", proof: { from: "report", lines: ["Manufacture of electric power distribution transformers", "Manufacture of other electricity distribution and control apparatus", "Construction, erection, and maintenance of power transmission and distribution lines"] } },
        { symbol: "ENRIN", name: "Siemens Energy India", makes: "Transmission equipment", proof: { from: "segment", lines: ["Power Transmission"] } },
        { symbol: "CGPOWER", name: "CG Power", makes: "Transformers and switchgear", proof: { from: "segment", lines: ["Power Systems"] } },
        { symbol: "TARIL", name: "Transformers and Rectifiers", makes: "Transformers", proof: { from: "report", lines: ["Transformers"] } },
        { symbol: "VOLTAMP", name: "Voltamp Transformers", makes: "Transformers", proof: { from: "report", lines: ["Electrical Transformers"] } },
        { symbol: "ATLANTAELE", name: "Atlanta Electricals", makes: "Transformers", proof: { from: "notice", date: "2026-11-25", says: "Order of ₹523 crore for 95 power transformers from Andhra Pradesh's transmission company", url: "https://nsearchives.nseindia.in/corporate/xbrl/REG30_PARA_B_25360_WebXMLFile_20261125_193628052.xml" } },
      ],
    },
    {
      id: "wires", title: "Conductors and cables", does: "Make the bare wire on the towers and the insulated cable underground.",
      companies: [
        { symbol: "APARINDS", name: "Apar Industries", makes: "Conductors, transformer oil and cables", proof: { from: "segment", lines: ["Conductor", "Transformer and speciality oils", "Power / Telecom cables"] } },
        { symbol: "POLYCAB", name: "Polycab India", makes: "Wires and cables, much of it for buildings", proof: { from: "segment", lines: ["Wires and Cables"] } },
        { symbol: "KEI", name: "KEI Industries", makes: "Wires and cables", proof: { from: "segment", lines: ["Segment - Cables & Wires"] } },
        { symbol: "DIACABS", name: "Diamond Power Infrastructure", makes: "Cables and conductors", proof: { from: "report", lines: ["Cables and Conductors"] } },
      ],
    },
    {
      id: "meters", title: "Smart meters", does: "Read each home's use without a visit, and let it pay in advance.",
      companies: [
        { symbol: "GENUSPOWER", name: "Genus Power", makes: "Smart meters", proof: { from: "report", lines: ["Electronic and Smart Meters"] } },
        { symbol: "GMRP&UI", name: "GMR Power and Urban Infra", makes: "Smart meter installation", proof: { from: "segment", lines: ["Smart Meter Infrastructure"] } },
      ],
    },
  ],
  figures: [
    { value: "14,238 km", label: "Transmission lines added, 220 kV and above, measured by circuit", asOf: "2026", source: "PIB", url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2352234&reg=3&lang=1" },
    { value: "5.13 lakh km", label: "Network by circuit length, planned to reach 5.9 lakh km by 2032", asOf: "October 2026", source: "PIB", url: "https://www.pib.gov.in/PressReleseDetailm.aspx?PRID=2356340&reg=48&lang=2" },
    { value: "20.87 crore", label: "Smart meters sanctioned for homes and shops", asOf: "December 2026", source: "PIB", url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2352234&reg=3&lang=1" },
  ],
  words: { stems: ["transmission", "substation", "sub-station", "transformer", "smart meter", "conductor", "KV"], exact: /power transmission|transmission (line|system|project|corporation|tower)|sub-?station|transformer|smart meter|(?<!semi)conductor|\d ?kV\b/i },
  links: {
    indices: ["Nifty Power"],
    etfs: ["GROWWPOWER", "POWERIETF"],
    funds: ["groww-bse-power-etf-fof"],
    trusts: ["PGINVIT", "INDIGRID", "ANZEN"],
    bondIssuers: ["Power Grid Corporation of India Limited", "REC Limited", "Power Finance Corporation Limited"],
    ipos: ["sterliteelectric", "ompowertransmission", "kanoharelectrical", "tmctransformer", "laserpowerandinfra", "oswalcable"],
    commodities: [{ name: "Copper", href: "/global-markets/commodities/copper", why: "Transformer windings and cables" }, { name: "Aluminium", href: "/global-markets/commodities/aluminium", why: "The bare wire on the towers" }],
    abroad: ["6501.T", "SIE.DE", "ABBN.SW", "GEV", "ETN", "HUBB", "PWR", "PRY.MI"],
  },
};
