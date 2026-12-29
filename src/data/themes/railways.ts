import type { Theme } from "./types";

export const RAILWAYS: Theme = {
  slug: "railways", title: "Railways",
  lead: "The listed companies that lay India's track, build its trains, make them safer and run freight on them.",
  how: "Parliament votes the railway budget each February, and Indian Railways spends it through tenders for track, stations, wagons, coaches and signalling. Most of these companies therefore have one large customer. A few earn from running trains or lending instead.",
  steps: [
    {
      id: "money", title: "Lend the money", does: "Raise money in the bond market and lease trains and track to the railways.",
      companies: [{ symbol: "IRFC", name: "Indian Railway Finance Corporation", makes: "Leases to Indian Railways", proof: { from: "report", lines: ["Other financial service activities- Financial Leasing"] } }],
    },
    {
      id: "track", title: "Design and lay track", does: "Survey the line, then build track, bridges and stations.",
      companies: [
        { symbol: "RVNL", name: "Rail Vikas Nigam", makes: "Railway projects", proof: { from: "report", lines: ["Railway"] } },
        { symbol: "IRCON", name: "Ircon International", makes: "Railways and rail bridges", proof: { from: "report", lines: ["Construction & maintenance of Railways & Rail Bridges"] } },
        { symbol: "RITES", name: "RITES", makes: "Engineering advice, train leasing and exports", proof: { from: "report", lines: ["Architectural and engineering activities; technical testing and analysis- Engineering design", "Rental and leasing activities-Leasing of locomotives and other railway rolling stock", "Wholesale trade-Export of railway rolling stock"] } },
        { symbol: "KEC", name: "KEC International", makes: "Railway construction and electrification", proof: { from: "report", lines: ["Construction of railways"] } },
      ],
    },
    {
      id: "trains", title: "Wagons, coaches and metros", does: "Build the vehicles that run on the track.",
      companies: [
        { symbol: "TITAGARH", name: "Titagarh Rail Systems", makes: "Wagons, metro and passenger coaches", proof: { from: "segment", lines: ["Freight Rail Systems", "Passenger Rail Systems"] } },
        { symbol: "TEXRAIL", name: "Texmaco Rail", makes: "Wagons and castings", proof: { from: "segment", lines: ["Freight Car Division"] } },
        { symbol: "JWL", name: "Jupiter Wagons", makes: "Wagons", proof: { from: "report", lines: ["Manufacture of railway rolling stock (wagons)"] } },
        { symbol: "BEML", name: "BEML", makes: "Metro cars and rail maintenance machines", proof: { from: "report", lines: ["Metro Cars/ Maintenance equipment"] } },
        { symbol: "SIEMENS", name: "Siemens", makes: "Locomotives, trains and signalling", proof: { from: "segment", lines: ["Mobility"] } },
      ],
    },
    {
      id: "parts", title: "Drives, brakes and parts", does: "Make what moves, stops and connects the train.",
      companies: [
        { symbol: "SONACOMS", name: "Sona BLW", makes: "Brakes, couplers and suspension", proof: { from: "report", lines: ["Railway Components"] } },
        { symbol: "HIRECT", name: "Hind Rectifiers", makes: "Motors and electronics for locomotives", proof: { from: "notice", date: "2026-12-19", says: "Order for 900 traction motors from Chittaranjan Locomotive Works", url: "https://nsearchives.nseindia.in/corporate/xbrl/REG30_PARA_B_2481_WebXMLFile_20261219_112210811.xml" } },
      ],
    },
    {
      id: "signals", title: "Signalling and telecom", does: "Tell trains when to stop, and stop them if the driver does not. Kavach is India's automatic braking system.",
      companies: [
        { symbol: "QUADFUTURE", name: "Quadrant Future Tek", makes: "Train control and signalling", proof: { from: "segment", lines: ["TCS Division"] } },
        { symbol: "RAILTEL", name: "RailTel", makes: "Telecom network along the track", proof: { from: "segment", lines: ["Telecom Services"] } },
      ],
    },
    {
      id: "freight", title: "Run the freight", does: "Move containers by rail between ports and inland depots.",
      companies: [
        { symbol: "CONCOR", name: "Container Corporation", makes: "Container trains", proof: { from: "report", lines: ["Freight Transport on Rail Networks"] } },
        { symbol: "GATEWAY", name: "Gateway Distriparks", makes: "Container trains and depots", proof: { from: "report", lines: ["Rail Transportation"] } },
      ],
    },
  ],
  figures: [
    { value: "₹2,93,030 crore", label: "Railway spending granted for the year; 39% was spent by July 2026", asOf: "FY 2026-27", source: "PIB", url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2294805" },
    { value: "2,633 km", label: "Routes with Kavach 4.0 working", asOf: "5 August 2026", source: "PIB", url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2294805" },
    { value: "21,937 km", label: "Routes where Kavach work has been taken up", asOf: "22 July 2026", source: "PIB", url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2287638" },
  ],
  words: { stems: ["railw", "metro", "wagon", "kavach", "locomotive", "rail "], exact: /railw|\brail\b|\bmetro\b(?! ?(cash|brands|area|cit))|wagon|kavach|locomotive/i, not: /hospital|advertis/i },
  links: {
    indices: ["Nifty India Railways PSU"],
    etfs: ["GROWWRAIL"], funds: ["groww-nifty-india-railways-psu-index-fund"], trusts: [],
    bondIssuers: ["Indian Railway Finance Corporation Limited"],
    ipos: [],
    commodities: [{ name: "Copper", href: "/global-markets/commodities/copper", why: "Overhead wires and motors" }, { name: "Aluminium", href: "/global-markets/commodities/aluminium", why: "Bodies of newer trains and metros" }],
    abroad: ["601766.SS", "WAB", "SIE.DE", "6501.T"],
  },
};
