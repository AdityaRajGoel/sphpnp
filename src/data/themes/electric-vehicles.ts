import type { Theme } from "./types";

const BSE = "https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=";
const NSE = "https://nsearchives.nseindia.com/corporate/";
const PIB = "https://www.pib.gov.in/PressReleasePage.aspx?PRID=";

export const ELECTRIC_VEHICLES: Theme = {
  slug: "electric-vehicles", title: "Electric vehicles",
  lead: "The listed companies that build electric vehicles in India, and those that make their batteries, motors, chargers and materials.",
  how: "An electric vehicle runs on a battery pack made of many cells, which feeds a motor through an electronic controller. Cell makers buy chemicals, vehicle makers fit the parts together, and chargers refill the battery.",
  steps: [
    {
      id: "cars", title: "Cars", does: "Design and sell electric cars and sport utility vehicles.",
      companies: [
        { symbol: "TMPV", name: "Tata Motors Passenger Vehicles", makes: "Electric cars", proof: { from: "notice", date: "2026-11-01", says: "Sold 16,244 electric vehicles in October 2026, in India and abroad", url: `${BSE}5aa95e40-8511-47de-9878-a53d1e73abec.pdf` } },
        { symbol: "M&M", name: "Mahindra & Mahindra", makes: "Electric sport utility vehicles", proof: { from: "notice", date: "2026-12-18", says: "Named a new flagship electric SUV, to be shown in January 2027", url: `${NSE}AmitDodani_18122026185504_SEIntimationPressNoteProductNameUnveil.pdf` } },
        { symbol: "MARUTI", name: "Maruti Suzuki", makes: "Electric cars, exported", proof: { from: "notice", date: "2026-10-29", says: "Crossed exports of 50,000 electric vehicles", url: `${BSE}95d1017a-3e9d-46db-ba54-ca6ae2c6dfbe.pdf` } },
        { symbol: "HYUNDAI", name: "Hyundai Motor India", makes: "A mass market electric car, not yet launched", proof: { from: "notice", date: "2026-10-28", says: "Said a mass market electric vehicle is due in January to March 2027", url: `${BSE}ab76fa33-8a70-4ada-b32f-98ad9affa868.pdf` } },
      ],
    },
    {
      id: "two-three", title: "Two and three-wheelers", does: "Build electric scooters, motorcycles and autos.",
      companies: [
        { symbol: "OLAELEC", name: "Ola Electric", makes: "Electric scooters", proof: { from: "report", lines: ["Manufacturing of Electric Scooters"] } },
        { symbol: "ATHERENERG", name: "Ather Energy", makes: "Electric scooters", proof: { from: "notice", date: "2026-08-29", says: "Introduced Konarc, a new electric scooter", url: `${BSE}d9304e6d-96ff-4119-968a-fa4b68afed27.pdf` } },
        { symbol: "GREAVESCOT", name: "Greaves Cotton", makes: "Electric scooters and three-wheelers, with other vehicles", proof: { from: "segment", lines: ["Electric Mobility & Other Vehicles"] } },
        { symbol: "TIINDIA", name: "Tube Investments of India", makes: "Electric vehicles", proof: { from: "segment", lines: ["Electric Vehicles"] } },
        { symbol: "HEROMOTOCO", name: "Hero MotoCorp", makes: "VIDA electric scooters", proof: { from: "notice", date: "2026-12-01", says: "Dispatched 24,708 VIDA units in November 2026", url: `${BSE}1b2db2bf-6fe8-4eb1-aad0-8301157d2583.pdf` } },
        { symbol: "BAJAJ-AUTO", name: "Bajaj Auto", makes: "Electric three-wheelers", proof: { from: "notice", date: "2026-11-26", says: "Said its WEGO electric three-wheeler rode from Kashmir to Kanyakumari", url: `${BSE}ba6ae4fe-de13-49ed-aade-9b15ff43c71a.pdf` } },
        { symbol: "TVSMOTOR", name: "TVS Motor", makes: "iQube electric scooters", proof: { from: "notice", date: "2026-08-06", says: "Launched the iQube electric scooter in Kenya", url: `${BSE}b20ac64e-aa80-4c0a-8e35-d06875151f58.pdf` } },
      ],
    },
    {
      id: "buses", title: "Buses", does: "Build electric buses, mostly bought by city and state transport bodies.",
      companies: [
        { symbol: "OLECTRA", name: "Olectra Greentech", makes: "Electric buses and trucks", proof: { from: "report", lines: ["Electric Vehicles"] } },
        { symbol: "JBMA", name: "JBM Auto", makes: "Electric buses", proof: { from: "report", lines: ["Electric Buses"] } },
      ],
    },
    {
      id: "batteries", title: "Cells and battery packs", does: "Make the cells that store the energy, and join them into packs.",
      companies: [
        { symbol: "EXIDEIND", name: "Exide Industries", makes: "Lithium-ion cells", proof: { from: "notice", date: "2026-11-04", says: "Said its subsidiary had completed a 6 GWh lithium-ion cell plant in September 2026", url: `${BSE}c1d25605-d793-407b-87b4-b5fe97e4877c.pdf` } },
        { symbol: "ARE&M", name: "Amara Raja Energy & Mobility", makes: "Battery packs and chargers, with a cell plant being built", proof: { from: "notice", date: "2026-11-02", says: "Said its large battery factory in Telangana remains on track", url: `${BSE}08992ff3-a06f-4793-b41d-fd1fdf7eaf8d.pdf` } },
        { symbol: "KABRAEXTRU", name: "Kabra Extrusiontechnik", makes: "Battery packs for electric vehicles and energy storage", proof: { from: "report", lines: ["Geon - Manufacturing of Battery pack"] } },
      ],
    },
    {
      id: "materials", title: "Battery materials", does: "Supply the chemicals that go inside a lithium-ion cell.",
      companies: [
        { symbol: "NEOGEN", name: "Neogen Chemicals", makes: "Lithium salts for the liquid inside a cell", proof: { from: "notice", date: "2026-11-01", says: "Reported more capacity for lithium electrolyte salts and additives", url: `${BSE}4e899efd-7e6a-41d6-afaa-62b9d9e86ec8.pdf` } },
        { symbol: "FLUOROCHEM", name: "Gujarat Fluorochemicals", makes: "Battery chemicals", proof: { from: "segment", lines: ["EV Products"] } },
        { symbol: "SUDEEPPHRM", name: "Sudeep Pharma", makes: "Iron phosphate for battery cells, under a new tie-up", proof: { from: "notice", date: "2026-12-28", says: "Tie-up to supply battery-grade iron phosphate to a Korean battery materials company", url: "https://nsearchives.nseindia.in/corporate/xbrl/REG30_PARA_B_26382_WebXMLFile_20261228_154025378.xml" } },
      ],
    },
    {
      id: "drive", title: "Motors and power electronics", does: "Make what turns the wheels and controls the flow of power.",
      companies: [
        { symbol: "SONACOMS", name: "Sona BLW", makes: "Motors, controllers and gears for electric vehicles", proof: { from: "notice", date: "2026-10-26", says: "Battery electric vehicles made up 51% of automotive revenue in July to September 2026", url: `${BSE}943274b4-e4d4-4705-a06b-59d3fb42274c.pdf` } },
        { symbol: "UNOMINDA", name: "Uno Minda", makes: "High voltage drive parts for electric cars", proof: { from: "notice", date: "2026-05-16", says: "Announced a second plant for electric car powertrain parts", url: `${BSE}e75b757a-d220-4e91-a23c-9af2934e229d.pdf` } },
        { symbol: "STERTOOLS", name: "Sterling Tools", makes: "Motor controllers and on-board chargers", proof: { from: "notice", date: "2026-10-27", says: "Reported progress on motor controllers and on-board chargers for electric vehicles", url: `${BSE}e218df45-3fd6-4bd3-9b4e-c87e0e2ec937.pdf` } },
      ],
    },
    {
      id: "charging", title: "Charging", does: "Make chargers and run the places where vehicles refill.",
      companies: [
        { symbol: "EXICOM", name: "Exicom Tele-Systems", makes: "Electric vehicle chargers", proof: { from: "segment", lines: ["EV Charger"] } },
        { symbol: "SERVOTECH", name: "Servotech Renewable Power System", makes: "Electric vehicle chargers", proof: { from: "report", lines: ["EV Charger"] } },
        { symbol: "TATAPOWER", name: "Tata Power", makes: "Public and fleet charging", proof: { from: "notice", date: "2025-09-29", says: "Its charging company tied up with VE Commercial Vehicles", url: `${BSE}7f4991b9-ab94-484e-95ef-cdd3c35fde13.pdf` } },
      ],
    },
  ],
  figures: [
    { value: "8.2%", label: "Share of electric vehicles, up from 0.7% in FY 2019-20", asOf: "FY 2025-26", source: "PIB", url: `${PIB}2290696` },
    { value: "52,718", label: "Public charging stations", asOf: "21 July 2026", source: "PIB", url: `${PIB}2287125` },
    { value: "₹10,900 crore", label: "Money set aside for the PM E-DRIVE scheme, which started on 1 April 2024", asOf: "4 August 2026", source: "PIB", url: `${PIB}2294482` },
  ],
  // A lithium battery on its own may be for an inverter or a phone tower, so only cells and cell chemistry count.
  words: {
    stems: ["electric veh", "electric bus", "electric scooter", "electric two", "electric three", "electric car", "e-bus", "EV charg", "lithium", "battery cell"],
    exact: /electric (vehicle|bus|scooter|car\b|suv|two|three|truck|mobility)|\be-(bus|scooter|rickshaw)|\bEVs?\b|lithium[- ]?ion (battery )?cell|lithium iron phosphate|battery cell/i,
    not: /locomotive|railway|energy storage|\bBESS\b/i,
  },
  links: {
    indices: ["Nifty EV & New Age Automotive"],
    etfs: ["EVINDIA", "EVIETF", "GROWWEV"],
    funds: ["axis-nifty-ev-and-new-age-automotive-index-fund", "icici-prudential-nifty-ev-and-new-age-automotive-etf-fof", "groww-nifty-ev-and-new-age-automotive-etf-fof"],
    trusts: [],
    bondIssuers: ["TVS Motor Company Limited"],
    ipos: [],
    commodities: [
      { name: "Copper", href: "/global-markets/commodities/copper", why: "Motor windings and wiring" },
      { name: "Aluminium", href: "/global-markets/commodities/aluminium", why: "Battery cases and lighter bodies" },
      { name: "Lithium", href: "/global-markets/commodities/mining#lithium", why: "Mine output by country, no price" },
    ],
    abroad: ["TSLA", "1211.HK", "XPEV", "300750.SZ", "373220.KS", "006400.KS", "ALB", "SQM"],
  },
};
