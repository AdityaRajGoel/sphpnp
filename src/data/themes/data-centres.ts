import type { Theme } from "./types";

const BSE = "https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=";
const NSE = "https://nsearchives.nseindia.in/corporate/xbrl/";

export const DATA_CENTRES: Theme = {
  slug: "data-centres", title: "Data centres",
  lead: "The listed companies that build, power, cool, wire and run India's data centres.",
  how: "A data centre is a building full of computers that must never lose power or overheat. An operator secures land and a power connection, contractors put up the hall, and suppliers fit backup generators, cooling, fibre and servers before customers move in.",
  steps: [
    {
      id: "operators", title: "Own and run the halls", does: "Secure the land and power, then rent space or computing to customers.",
      companies: [
        { symbol: "RELIANCE", name: "Reliance Industries", makes: "AI data centre in Jamnagar", proof: { from: "notice", date: "2026-06-10", says: "Reliance and Meta to develop an AI data centre in Jamnagar", url: `${BSE}f58e5c61-0763-4343-be1d-e4827267261e.pdf` } },
        { symbol: "BHARTIARTL", name: "Bharti Airtel", makes: "AI hub with Google", proof: { from: "notice", date: "2025-10-14", says: "Airtel partners with Google on an AI hub in India", url: `${BSE}eb560d09-1b97-4c1c-b7e1-557b5490a08c.pdf` } },
        { symbol: "TCS", name: "Tata Consultancy Services", makes: "Data centre campus in Telangana, through HyperVault", proof: { from: "notice", date: "2026-09-05", says: "TCS's HyperVault to set up an AI data centre campus in Telangana", url: `${BSE}d2265f8f-d782-4d5d-8e42-e6ac804e3112.pdf` } },
        { symbol: "LT", name: "Larsen & Toubro", makes: "Computing on long contracts, through LTN Compute", proof: { from: "notice", date: "2026-11-23", says: "LTN Compute won a multi-year contract", url: `${NSE}REG30_PARA_B_2203_WebXMLFile_20261123_122511343.xml` } },
        { symbol: "HCLTECH", name: "HCL Technologies", makes: "AI data centre in Bhubaneswar", proof: { from: "notice", date: "2026-07-24", says: "HCLTech announced an AI data centre in Bhubaneswar with Sarvam and the Odisha government", url: `${BSE}19217930-a770-454b-971c-44caf3785842.pdf` } },
        { symbol: "E2E", name: "E2E Networks", makes: "Rented AI computing", proof: { from: "notice", date: "2026-11-12", says: "Secured about 12.8 MW more data centre capacity, on top of about 14.6 MW", url: "https://nsearchives.nseindia.com/corporate/E2E_12112026140237_General_Update_Data_Center.pdf" } },
      ],
    },
    {
      id: "electricity", title: "Supply the electricity", does: "Sell power to the site, more and more of it from solar and wind.",
      companies: [
        { symbol: "TATAPOWER", name: "Tata Power", makes: "Power for data centre customers", proof: { from: "notice", date: "2026-10-14", says: "Reported talks with 18 data centre companies for more than 2.8 GW", url: `${BSE}08084342-de1f-448a-90bd-964006876f78.pdf` } },
        { symbol: "NTPCGREEN", name: "NTPC Green Energy", makes: "Renewable power for CtrlS", proof: { from: "notice", date: "2025-10-31", says: "Signed a first agreement with CtrlS Datacenters on renewable projects", url: `${BSE}385667c0-7fb7-48af-bf04-b326d1437a81.pdf` } },
      ],
    },
    {
      id: "build", title: "Design and build", does: "Put up the building and fit out the electrical and mechanical systems.",
      companies: [
        { symbol: "AURIONPRO", name: "Aurionpro Solutions", makes: "Complete data centre projects", proof: { from: "notice", date: "2026-12-18", says: "Order of ₹150 crore from Princeton Digital Group for an AI-ready data centre", url: `${NSE}REG30_PARA_B_2329_WebXMLFile_20261218_151105808.xml` } },
        { symbol: "STLNETWORK", name: "STL Networks", makes: "Design and building work", proof: { from: "notice", date: "2026-12-23", says: "Order of ₹50 crore to design and build a data centre of about 1 MW", url: `${NSE}REG30_PARA_B_25888_WebXMLFile_20261223_142657832.xml` } },
      ],
    },
    {
      id: "power", title: "Backup power and switchgear", does: "Keep the lights on when the grid fails, and split the power safely across the hall.",
      companies: [
        { symbol: "CUMMINSIND", name: "Cummins India", makes: "Diesel generator sets", proof: { from: "report", lines: ["Generators/generating sets, manufacturing"] } },
        { symbol: "KIRLOSENG", name: "Kirloskar Oil Engines", makes: "Generator sets", proof: { from: "report", lines: ["Gensets"] } },
        { symbol: "GREAVESCOT", name: "Greaves Cotton", makes: "Generator sets", proof: { from: "report", lines: ["Gensets"] } },
        { symbol: "POWERICA", name: "Powerica", makes: "Generator sets", proof: { from: "segment", lines: ["Segment - Generator Set Business"] } },
        { symbol: "ABB", name: "ABB India", makes: "Switchgear and power distribution", proof: { from: "segment", lines: ["Electrification"] } },
        { symbol: "SCHNEIDER", name: "Schneider Electric Infrastructure", makes: "Transformers and switchgear", proof: { from: "report", lines: ["Manufacture of electric motors, generators, transformers and electricity distribution and control apparatus"] } },
      ],
    },
    {
      id: "cooling", title: "Cooling", does: "Carry the heat of the computers out of the building.",
      companies: [
        { symbol: "BLUESTARCO", name: "Blue Star", makes: "Large air conditioning and electro-mechanical projects", proof: { from: "segment", lines: ["Electro - mechanical projects and commercial air conditioning systems"] } },
        { symbol: "VOLTAS", name: "Voltas", makes: "Electro-mechanical projects", proof: { from: "segment", lines: ["b ) Segment - B ( Electro - Mechanical Projects and Services )"] } },
        { symbol: "KRN", name: "KRN Heat Exchanger", makes: "Heat exchangers", proof: { from: "report", lines: ["Revenue from sale of Heat Exchangers and HVAC Products"] } },
        { symbol: "AEROFLEX", name: "Aeroflex Industries", makes: "Liquid cooling units", proof: { from: "notice", date: "2025-12-18", says: "Expanding its plant for liquid cooling skids for data centres", url: `${BSE}fa8f38e8-d807-4967-837d-91241b2591e2.pdf` } },
      ],
    },
    {
      id: "network", title: "Cables and fibre", does: "Bring power to the racks and join the computers to each other and the outside world.",
      companies: [
        { symbol: "STLTECH", name: "Sterlite Technologies", makes: "Optical fibre, cable and connectors", proof: { from: "report", lines: ["Optical fibre cable", "Optical fibre", "Optical Interconnect"] } },
        { symbol: "HFCL", name: "HFCL", makes: "Optical fibre cable", proof: { from: "report", lines: ["Optical Fiber Cables"] } },
        { symbol: "DIACABS", name: "Diamond Power Infrastructure", makes: "Power cables for data centres in Hyderabad", proof: { from: "notice", date: "2026-07-05", says: "Order for power cables for data centre projects in Hyderabad", url: `${BSE}a95fe974-e551-4428-ade3-f765204a9e0f.pdf` } },
      ],
    },
    {
      id: "servers", title: "Servers and storage", does: "Build and install the computers that do the work.",
      companies: [
        { symbol: "NETWEB", name: "Netweb Technologies", makes: "AI servers, supercomputers and private cloud", proof: { from: "report", lines: ["Supercomputing/High performance Computing", "Private Cloud and hyperconverged infrastructure", "AI and enterprises work solutions", "High Performance Storage Solutions", "Data Centre Servers"] } },
        { symbol: "DSSL", name: "Dynacons Systems", makes: "Private cloud installation", proof: { from: "notice", date: "2026-05-04", says: "Order from the Reserve Bank of India for private cloud in its data centres", url: `${BSE}4d0f9a2f-a681-4113-8dbe-2f72ededecf6.pdf` } },
      ],
    },
  ],
  figures: [
    { value: "1.57 GW", label: "Data centre capacity in India", asOf: "August 2026", source: "PIB", url: "https://www.pib.gov.in/PressNoteDetails.aspx?NoteId=160629&ModuleId=3&reg=3&lang=1" },
    { value: "Nearly 8 GW", label: "Government projection of capacity by 2030", asOf: "29 October 2026", source: "PIB", url: "https://www.pib.gov.in/PressNoteDetails.aspx?NoteId=160629&ModuleId=3&reg=3&lang=1" },
    { value: "About $70 billion", label: "Investment under way in the sector", asOf: "29 October 2026", source: "PIB", url: "https://www.pib.gov.in/PressNoteDetails.aspx?NoteId=160629&ModuleId=3&reg=3&lang=1" },
  ],
  words: { stems: ["data cent", "datacent", "GPU"], exact: /data ?cent(re|er)|\bGPU\b/i },
  links: {
    indices: [], etfs: [], funds: [], trusts: [],
    bondIssuers: ["Bharti Telecom Limited", "Larsen & Toubro Limited"],
    ipos: ["sifyinfinitspace", "esdssoftwaresolution"],
    commodities: [{ name: "Copper", href: "/global-markets/commodities/copper", why: "In every power cable and busbar" }, { name: "Diesel (heating oil)", href: "/global-markets/commodities/heating-oil", why: "Fuel for the backup generators" }],
    abroad: ["EQIX", "DLR", "VRT", "ETN", "SU.PA", "DELL", "ANET", "GLW", "CMI"],
  },
};
