import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { daysListed, daysListUrls, dayUrl, formsOfDay, insiderSets, nextInsiderWork, parseForm4, parseInsiderSet, personName, withoutMistypedPrices, type InsiderTrade } from "../../supabase/functions/_shared/sec-insiders";
import { unzipFile, unzipFirstFile } from "../../supabase/functions/_shared/unzip";

const deal = (code: string, shares: number, price: string, date = "2026-12-21", own = "D", held = 500) => `<nonDerivativeTransaction><transactionDate><value>${date}</value></transactionDate><transactionCoding><transactionCode>${code}</transactionCode></transactionCoding><transactionAmounts><transactionShares><value>${shares}</value></transactionShares><transactionPricePerShare>${price ? `<value>${price}</value>` : "<footnoteId id=\"F1\"/>"}</transactionPricePerShare></transactionAmounts><sharesOwnedFollowingTransaction><value>${held}</value></sharesOwnedFollowingTransaction><directOrIndirectOwnership><value>${own}</value></directOrIndirectOwnership></nonDerivativeTransaction>`;
const form = (deals: string, { type = "4", plan = "<aff10b5One>1</aff10b5One>", role = "<isOfficer>1</isOfficer><officerTitle>EVP &amp; CFO</officerTitle>" } = {}) => `<SEC-DOCUMENT><ownershipDocument><documentType>${type}</documentType><issuer><issuerCik>0000320193</issuerCik></issuer><reportingOwner><rptOwnerName>PAREKH KEVAN</rptOwnerName>${role}</reportingOwner>${plan}${deals}</ownershipDocument>`;
const trade = (cik: number, price: number | null, shares = 10): InsiderTrade => ({ accession: `${cik}-${price}`, cik, traded: "2026-01-01", kind: "sold", filed: "2026-01-02", name: "A", role: null, shares, price, value: price && price * shares, held: null, planned: null });

describe("one insider form", () => {
  it("adds the pieces of one day's sale together at their average price", () => {
    expect(parseForm4(form(deal("S", 100, "10", undefined, "D", 900) + deal("S", 300, "20", undefined, "D", 600) + deal("S", 1, "20", undefined, "I", 7)), "a-1", "2026-12-23")).toEqual([
      { accession: "a-1", cik: 320193, filed: "2026-12-23", name: "Kevan Parekh", role: "EVP & CFO", planned: true, traded: "2026-12-21", kind: "sold", shares: 401, price: 17.5062, value: 7020, held: 600 },
    ]);
  });

  it("counts purchases and sales only, not pay, gifts or tax", () => expect(parseForm4(form(deal("A", 5, "0") + deal("G", 5, "0") + deal("F", 5, "9") + deal("M", 5, "1")), "a", "2026-12-23")).toEqual([]));
  it("leaves out corrected forms, and a deal dated after its form", () => {
    expect(parseForm4(form(deal("P", 5, "9"), { type: "4/A" }), "a", "2026-12-23")).toEqual([]);
    expect(parseForm4(form(deal("P", 5, "9", "2062-12-21")), "a", "2026-12-23")).toEqual([]);
  });
  it("gives no worth when a piece has no price, and says nothing about a plan the form is silent on", () => {
    expect(parseForm4(form(deal("P", 5, "9") + deal("P", 5, ""), { plan: "", role: "<isDirector>true</isDirector>" }), "a", "2026-12-23")).toMatchObject([{ kind: "bought", shares: 10, price: null, value: null, planned: null, role: "Director" }]);
  });
  it("puts first names first and leaves firms alone", () => {
    expect(["HUANG JEN HSUN", "GATES WILLIAM H III", "O'BRIEN DEIRDRE", "BERKSHIRE HATHAWAY INC", "Newstead Jennifer"].map(personName)).toEqual(["Jen Hsun Huang", "William H Gates III", "Deirdre O'Brien", "BERKSHIRE HATHAWAY INC", "Jennifer Newstead"]);
  });
});

describe("the daily list of forms", () => {
  const LIST = ["Form Type   Company Name      CIK    Date Filed  File Name", "4                APPLE INC      320193      20261223    edgar/data/320193/0001-26-2.txt      ", "4                COOK TIMOTHY      1214156      20261223    edgar/data/1214156/0001-26-2.txt      ", "4/A              APPLE INC      320193      20261223    edgar/data/320193/0001-26-3.txt      ", "424B2            APPLE INC      320193      20261223    edgar/data/320193/0001-26-4.txt      "].join("\n");
  it("finds our companies' forms once each", () => expect(formsOfDay(LIST, new Set([320193]))).toEqual([{ accession: "0001-26-2", url: "https://www.sec.gov/Archives/edgar/data/320193/0001-26-2.txt" }]));
  it("knows a day's quarter and the days that have a list", () => {
    expect(dayUrl("2026-10-01")).toBe("https://www.sec.gov/Archives/edgar/daily-index/2026/QTR4/form.20261001.idx");
    expect(daysListUrls("2026-09-30", "2027-01-06").map((u) => u.slice(-20))).toEqual(["2026/QTR3/index.json", "2026/QTR4/index.json", "2027/QTR1/index.json"]);
    expect(daysListUrls("2026-03-31", "2026-03-31")).toEqual(["https://www.sec.gov/Archives/edgar/daily-index/2026/QTR1/index.json"]);
    expect(daysListed({ directory: { item: [{ name: "form.20261223.idx" }, { name: "master.20261223.idx" }, { name: "form.20261222.idx" }] } })).toEqual(["2026-12-22", "2026-12-23"]);
    expect(daysListed(null)).toEqual([]);
  });
});

describe("the quarterly archives", () => {
  const HTML = ["2026q3", "2026q2", "2026q1", "2025q4", "2025q3"].map((q) => `<a href="/files/x/${q}_form345.zip">${q}</a>`).join("");
  it("are read newest first, a year of them, before the days since", () => {
    const sets = insiderSets(HTML);
    const first = nextInsiderWork(sets, null);
    expect(first).toEqual({ set: { quarter: "2026q3", end: "2026-09-30", url: "https://www.sec.gov/files/x/2026q3_form345.zip" }, next: { sets: ["2026q3"], day: "2026-09-30" } });
    const second = nextInsiderWork(sets, first.next);
    expect(second.set?.quarter).toBe("2026q2");
    expect(second.next.day).toBe("2026-09-30");
    const done = { sets: ["2026q3", "2026q2", "2026q1", "2025q4"], day: "2026-12-23", part: { day: "2026-12-24", after: "a-1" } };
    expect(nextInsiderWork(sets, done)).toEqual({ set: null, next: done });
    expect(() => nextInsiderWork([], null)).toThrow();
    // A new archive takes the place of the days it covers, half-read ones too; days after it stay read.
    const behind = { sets: ["2026q2", "2026q1", "2025q4"], day: "2026-08-04", part: { day: "2026-08-05", after: "a-1" } };
    expect(nextInsiderWork(sets, behind).next).toEqual({ sets: [...behind.sets, "2026q3"], day: "2026-09-30" });
    expect(nextInsiderWork(sets, { ...behind, day: "2026-10-04" }).next).toEqual({ ...behind, day: "2026-10-04", sets: [...behind.sets, "2026q3"] });
  });

  it("gives the same rows as the forms themselves", () => {
    const tables = {
      submissions: "ACCESSION_NUMBER\tFILING_DATE\tDOCUMENT_TYPE\tISSUERCIK\tAFF10B5ONE\r\na\t23-DEC-2026\t4\t0000320193\t1\r\nb\t23-DEC-2026\t4/A\t0000320193\t\r\nc\t23-DEC-2026\t4\t0000000005\t\r\n",
      owners: "ACCESSION_NUMBER\tRPTOWNERNAME\tRPTOWNER_RELATIONSHIP\tRPTOWNER_TITLE\na\tPAREKH KEVAN\tOfficer\tCFO\na\tSECOND SIGNER\tDirector\t\n",
      deals: "ACCESSION_NUMBER\tTRANS_DATE\tTRANS_CODE\tTRANS_SHARES\tTRANS_PRICEPERSHARE\tSHRS_OWND_FOLWNG_TRANS\tDIRECT_INDIRECT_OWNERSHIP\na\t21-DEC-2026\tS\t100\t10\t900\tD\na\t21-DEC-2026\tM\t100\t10\t900\tD\nb\t21-DEC-2026\tS\t100\t10\t900\tD\nc\t21-DEC-2026\tS\t100\t10\t900\tD",
    };
    expect(parseInsiderSet(tables, new Set([320193]))).toEqual([{ accession: "a", cik: 320193, filed: "2026-12-23", name: "Kevan Parekh", role: "CFO", planned: true, traded: "2026-12-21", kind: "sold", shares: 100, price: 10, value: 1000, held: 900 }]);
    expect(() => parseInsiderSet({ ...tables, deals: "OTHER\n1" }, new Set([1]))).toThrow(/columns/);
  });
});

describe("mistyped prices", () => {
  it("lose their price and worth when they fit neither the share price nor the other deals", () => {
    const fixed = withoutMistypedPrices([trade(1, 40e6), trade(1, 9), trade(2, 12), trade(2, 13), trade(2, 11), trade(2, null)], new Map([[1, 10], [2, 100]]));
    expect(fixed.map((t) => t.price)).toEqual([null, 9, 12, 13, 11, null]);
    expect(fixed[0]).toMatchObject({ value: null, shares: 10 });
  });
});

/** A zip of deflated files, as small as the format allows. */
function zipOf(files: Record<string, string>): Uint8Array {
  const parts: Buffer[] = [], directory: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = deflateRawSync(Buffer.from(text)), local = Buffer.alloc(30), entry = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt16LE(name.length, 26);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(8, 10); entry.writeUInt32LE(data.length, 20); entry.writeUInt16LE(name.length, 28); entry.writeUInt32LE(offset, 42);
    parts.push(local, Buffer.from(name), data); directory.push(entry, Buffer.from(name));
    offset += 30 + name.length + data.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...parts, ...directory, end]));
}
describe("an archive of several files", () => {
  it("gives the first, or one by name, and says when a name is missing", async () => {
    const zip = zipOf({ "A.tsv": "first", "B.tsv": "second" });
    expect(await unzipFirstFile(zip)).toBe("first");
    expect(await unzipFile(zip, "B.tsv")).toBe("second");
    await expect(unzipFile(zip, "C.tsv")).rejects.toThrow("C.tsv is not in the zip archive");
    await expect(unzipFirstFile(new Uint8Array(40))).rejects.toThrow("not a zip archive");
  });
});
