import type { Theme } from "./types";

const BSE = "https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=";
const PIB = "https://www.pib.gov.in/PressReleasePage.aspx?PRID=";

export const ELECTRONICS: Theme = {
  slug: "electronics", title: "Electronics manufacturing",
  lead: "The listed companies that design chips, make circuit boards and parts, and build phones, televisions and appliances in India.",
  how: "A product starts as a design. Chips are packaged and tested, bare boards are made, parts are soldered on to them, and the boards go into a finished device. Many factories here build for other companies, which sell the product under their own brand.",
  steps: [
    {
      id: "chips", title: "Chips and wafers", does: "Turn silicon or silicon carbide into chips, then package and test them.",
      companies: [
        { symbol: "CGPOWER", name: "CG Power", makes: "Chip assembly and testing, and chip design", proof: { from: "segment", lines: ["Semiconductors"] } },
        { symbol: "CARBORUNIV", name: "Carborundum Universal", makes: "Silicon carbide wafers, a plant still to be built", proof: { from: "notice", date: "2026-12-10", says: "Partnership with Infineon to set up a silicon carbide wafer plant", url: `${BSE}480f0bde-8866-49d5-b0ca-da3c13333288.pdf` } },
      ],
    },
    {
      id: "design", title: "Chip design services", does: "Design chips and the software inside them for other companies.",
      companies: [
        { symbol: "MOSCHIP", name: "Moschip Technologies", makes: "Silicon engineering for chips", proof: { from: "segment", lines: ["Silicon Engineering Solutions"] } },
        { symbol: "CYIENT", name: "Cyient", makes: "Semiconductor design work", proof: { from: "segment", lines: ["Semiconductors"] } },
      ],
    },
    {
      id: "boards", title: "Circuit boards and parts", does: "Make the boards that carry the circuits, and materials that go into parts.",
      companies: [
        { symbol: "BPL", name: "BPL", makes: "Printed circuit boards", proof: { from: "segment", lines: ["PCB"] } },
        { symbol: "AMBER", name: "Amber Enterprises", makes: "Bare and assembled circuit boards, in its electronics division", proof: { from: "segment", lines: ["Electronics Division"] } },
        { symbol: "XPROINDIA", name: "Xpro India", makes: "Films for capacitors, among other plastic films", proof: { from: "report", lines: ["Semi-finished plastic products Dielectric/Capacitor Films"] } },
      ],
    },
    {
      id: "contract", title: "Contract manufacturing", does: "Solder parts on to boards and assemble equipment to a customer's design.",
      companies: [
        { symbol: "KAYNES", name: "Kaynes Technology", makes: "Bare and assembled circuit boards", proof: { from: "report", lines: ["Manufacture of bare printed circuit boards"] } },
        { symbol: "SYRMA", name: "Syrma SGS Technology", makes: "Assembled boards, full units and components", proof: { from: "report", lines: ["Manufacture of Printed Circuits Board Assembly (PCBA)", "Manufacture of electronic capacitors", "Manufacture of other electronic components"] } },
        { symbol: "AVALON", name: "Avalon Technologies", makes: "Assembled boards, full units and cables", proof: { from: "report", lines: ["Manufacture of Printed Circuits Board Assembly (PCBA)"] } },
        { symbol: "CYIENTDLM", name: "Cyient DLM", makes: "Assembled boards for aerospace, defence, medical and industrial customers", proof: { from: "report", lines: ["Electronics Manufacturing Services"] } },
        { symbol: "CENTUM", name: "Centum Electronics", makes: "Contract manufacturing of electronics", proof: { from: "report", lines: ["Contract Manufacturing"] } },
      ],
    },
    {
      id: "devices", title: "Phones, screens and appliances for brands", does: "Build finished goods that another company sells under its name.",
      companies: [
        { symbol: "DIXON", name: "Dixon Technologies", makes: "Televisions, appliances, lights and phones", proof: { from: "report", lines: ["Consumer Electronics", "Home Appliances & Engineering", "Lighting Solutions", "Mobile Phones"] } },
        { symbol: "PGEL", name: "PG Electroplast", makes: "Air conditioners, washing machines, coolers and electronics", proof: { from: "report", lines: ["Room Air Conditioners", "Washing machine", "Air cooler", "Electronics (non-TV)"] } },
        { symbol: "EPACK", name: "EPACK Durable", makes: "Air conditioners and kitchen appliances", proof: { from: "report", lines: ["Air Conditioner & Components", "Induction Cooktop", "Mixer Grinder", "Water Dispenser", "Air Cooler", "Air Fryer"] } },
        { symbol: "IKIO", name: "IKIO Technologies", makes: "LED lighting designed for brands", proof: { from: "report", lines: ["Manufacturing and designing of LED lights"] } },
        { symbol: "OPTIEMUS", name: "Optiemus Infracom", makes: "Telecom and electronics manufacturing", proof: { from: "segment", lines: ["b) Manufacturing Business"] } },
      ],
    },
  ],
  figures: [
    { value: "₹13.11 lakh crore", label: "Electronics made in India, estimated", asOf: "FY 2025-26", source: "PIB", url: `${PIB}2353332` },
    { value: "₹4.24 lakh crore", label: "Electronics exported", asOf: "FY 2025-26", source: "PIB", url: `${PIB}2353332` },
    { value: "₹77,051 crore", label: "Investment expected from 118 approvals to make electronic components", asOf: "November 2026", source: "PIB", url: `${PIB}2353332` },
    { value: "5 of 12", label: "Approved semiconductor projects in commercial production", asOf: "October 2026", source: "PIB", url: `${PIB}2333716` },
  ],
  words: {
    stems: ["semiconductor", "printed circuit", "PCB", "electronics manufactur", "OSAT", "silicon carbide", "mobile phone"],
    exact: /semiconductor|printed circuit|\bPCBA?s?\b|electronics? manufactur|\bOSAT\b|silicon carbide|mobile (phone|handset)/i,
    not: /pollution/i,
  },
  links: {
    indices: [], etfs: [], funds: [], trusts: [], bondIssuers: [],
    ipos: ["iljinelectronic"],
    commodities: [{ name: "Copper", href: "/global-markets/commodities/copper", why: "The tracks on every circuit board" }, { name: "Silver", href: "/global-markets/commodities/silver", why: "Solder and electrical contacts" }],
    abroad: ["2317.TW", "FLEX", "JBL", "TSM", "ASX", "3037.TW", "6981.T", "6762.T", "SNPS", "CDNS"],
  },
};
