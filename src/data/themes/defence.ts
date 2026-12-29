import type { Theme } from "./types";

export const DEFENCE: Theme = {
  slug: "defence", title: "Defence",
  lead: "The listed companies that build India's aircraft, ships, missiles and military electronics, and the parts inside them.",
  how: "The Ministry of Defence approves a purchase, places an order with a main builder, and pays as work is completed over several years. The main builder buys electronics, explosives and precision parts from smaller companies. Exports are a growing second market.",
  steps: [
    {
      id: "aircraft", title: "Aircraft and helicopters", does: "Build the aircraft and keep them flying for decades.",
      companies: [
        { symbol: "HAL", name: "Hindustan Aeronautics", makes: "Aircraft, helicopters and their repair", proof: { from: "report", lines: ["Manufacture of Aircraft, Helicopters", "Repair and Maintenance of Aircraft, Helicopters and Engines"] } },
      ],
    },
    {
      id: "ships", title: "Warships and submarines", does: "Build and repair ships for the navy and coast guard.",
      companies: [
        { symbol: "MAZDOCK", name: "Mazagon Dock Shipbuilders", makes: "Submarines and ships", proof: { from: "report", lines: ["Manufacturing/building/fabrication of Submarine & Ships", "Repair activity"] } },
        { symbol: "GRSE", name: "Garden Reach Shipbuilders", makes: "Ships and ship repair", proof: { from: "report", lines: ["Shipbuilding", "Ship Repair"] } },
        { symbol: "COCHINSHIP", name: "Cochin Shipyard", makes: "Ships and ship repair, naval and commercial", proof: { from: "segment", lines: ["Ship building", "Ship Repair"] } },
      ],
    },
    {
      id: "weapons", title: "Missiles, explosives and vehicles", does: "Make what is fired and what carries it.",
      companies: [
        { symbol: "BDL", name: "Bharat Dynamics", makes: "Missiles and torpedoes", proof: { from: "report", lines: ["Manufacturing of Weapon Systems"] } },
        { symbol: "PREMEXPLN", name: "Premier Explosives", makes: "Rocket propellants and explosives", proof: { from: "report", lines: ["Defence and Space"] } },
        { symbol: "BEML", name: "BEML", makes: "Military vehicles and aerospace parts", proof: { from: "report", lines: ["High Mobility Vehicles, Armoured Recovery Vehicles, Aerospace components, Mine ploughs & Tank aggregates"] } },
        { symbol: "BHARATFORG", name: "Bharat Forge", makes: "Artillery guns and forgings", proof: { from: "segment", lines: ["Defence"] } },
      ],
    },
    {
      id: "electronics", title: "Radars and electronics", does: "Make the systems that find targets, guide weapons and carry messages.",
      companies: [
        { symbol: "BEL", name: "Bharat Electronics", makes: "Radars, communication, electronic warfare and weapon systems", proof: { from: "report", lines: ["Communication Systems/C4I", "Radar & Fire Control System", "Electronic Warfare Systems", "Weapon Systems"] } },
        { symbol: "DATAPATTNS", name: "Data Patterns", makes: "Radars, avionics and electronic warfare", proof: { from: "report", lines: ["Radar and Fire Control Systems", "Avionics and Electronic Warfare"] } },
        { symbol: "ASTRAMICRO", name: "Astra Microwave", makes: "Radar and navigation equipment", proof: { from: "report", lines: ["Manufacture of radar equipment, GPS devices, search, detection, navigation, aeronautical and nautical equipment"] } },
        { symbol: "PARAS", name: "Paras Defence", makes: "Optics and defence engineering", proof: { from: "report", lines: ["Optics and Optronics System", "Defence Engineering"] } },
        { symbol: "HBLENGINE", name: "HBL Engineering", makes: "Batteries for defence and aircraft", proof: { from: "segment", lines: ["Defence & Avation Batteries"] } },
      ],
    },
    {
      id: "drones", title: "Drones and training", does: "Fly without a crew, stop those that do, and train the people who operate both.",
      companies: [
        { symbol: "IDEAFORGE", name: "ideaForge Technology", makes: "Drones", proof: { from: "report", lines: ["Unmanned Aerial Vehicle and Unmanned Aerial Systems"] } },
        { symbol: "ZENTEC", name: "Zen Technologies", makes: "Training simulators and counter-drone systems", proof: { from: "report", lines: ["Training Solutions, Counter – Drone Solutions and Operational Equipment"] } },
      ],
    },
    {
      id: "parts", title: "Precision parts", does: "Machine parts to tight limits for aircraft and engine makers in India and abroad.",
      companies: [
        { symbol: "UNIMECH", name: "Unimech Aerospace", makes: "Aircraft tooling and defence products", proof: { from: "report", lines: ["Aero toolings and defence products"] } },
        { symbol: "MTARTECH", name: "MTAR Technologies", makes: "Parts for aircraft and spacecraft", proof: { from: "report", lines: ["Manufacture and Machining of high precision for aerospace, aircraft, spacecraft components."] } },
      ],
    },
  ],
  figures: [
    { value: "₹1.78 lakh crore", label: "Defence production, up 15.6% from ₹1.54 lakh crore a year earlier", asOf: "FY 2025-26", source: "PIB", url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2273824" },
    { value: "₹38,424 crore", label: "Defence exports", asOf: "FY 2025-26", source: "PIB", url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2273824" },
  ],
  words: { stems: ["defence", "defense", "navy", "naval", "army", "air force", "missile", "coast guard", "warship"], exact: /defen[cs]e|\bnavy\b|\bnaval\b|\barmy\b|air force|missile|coast guard|warship/i },
  links: {
    indices: ["Nifty India Defence"],
    etfs: ["DEFENCBEES", "GROWWDEFNC", "MODEFENCE", "DEFENCE", "SBIDEFETF"],
    funds: ["hdfc-defence-fund", "aditya-birla-sun-life-nifty-india-defence-index-fund", "axis-nifty-india-defence-index-fund", "groww-nifty-india-defence-etf-fof", "invesco-india-nifty-india-defence-index-fund"],
    trusts: [], bondIssuers: [],
    ipos: ["sagardefenceengineering"],
    commodities: [{ name: "Aluminium", href: "/global-markets/commodities/aluminium", why: "Aircraft bodies and ship superstructures" }],
    abroad: ["LMT", "GD", "BA.L"],
  },
};
