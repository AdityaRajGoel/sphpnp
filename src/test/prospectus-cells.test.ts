import { describe, expect, it } from "vitest";
import { agreedBoard, agreedCases, type PageTable, parseTables, type TableCell } from "../../supabase/functions/_shared/prospectus-cells";
import { cellValue, type ProspectusCases } from "../../supabase/functions/_shared/prospectus-cases";

/* Ruled tables as scripts/prospectus-tables.py writes them. Every company, person and number here is invented. */

const BOARD_AT = [[70, 150], [150, 270], [270, 330], [330, 520]] as const;
const boardRow = (...texts: (string | null)[]): TableCell[] => texts.flatMap((t, i): TableCell[] => (t === null ? [] : [[BOARD_AT[i][0], BOARD_AT[i][1], t]]));
const HEAD = boardRow("Name", "Designation", "DIN", "Address");
const ASHA = boardRow("Asha Ravi\nVerma", "Chairperson and\nManaging Director", "01234567", "12, Lake View Road, Testpur\nTel: 12345678");
const KIRAN = boardRow("Kiran Mehta", "Whole-Time Director", "02345678", "34, Hill Street");
const SUNIL = boardRow("Sunil Rao", "Independent Director", "03456789", "56, Park Lane");
const MEERA = boardRow("Meera", "Independent", "04567890", "78, Garden Row");
const names = (tables: PageTable[]) => parseTables(tables).directors.map((d) => `${d.name}: ${d.designation}`);

describe("a cell of the cases table", () => {
  it("reads a figure through its footnote marks", () => {
    expect(["12*^", "3(1)", "Nil#", "1,234.50(ii)*", "N.A.", "Pending"].map(cellValue)).toEqual([12, 3, 0, 1234.5, null, undefined]);
  });
  it("gets past a long rule of marks at once", () => {
    const start = performance.now();
    expect(cellValue(`${"*".repeat(28)}a`)).toBeUndefined();
    expect(performance.now() - start).toBeLessThan(50);
  });
});

describe("the board table", () => {
  it("carries on over the page, joining a name cut in two", () => {
    expect(names([{ page: 90, rows: [HEAD, ASHA, KIRAN, SUNIL, MEERA] }, { page: 91, rows: [HEAD, boardRow("Nair", "Director", null, null), boardRow("Vikram Shah", "Independent Director", "05678901", "90, River Road")] }]))
      .toEqual(["Asha Ravi Verma: Chairperson and Managing Director", "Kiran Mehta: Whole-time Director", "Sunil Rao: Independent Director", "Meera Nair: Independent Director", "Vikram Shah: Independent Director"]);
  });

  it("reads a heading left alone at the foot of a page, and a designation printed under the name", () => {
    expect(names([{ page: 90, rows: [HEAD] }, { page: 91, rows: [ASHA, KIRAN, SUNIL] }])).toHaveLength(3);
    const under = (text: string, din: string): TableCell[] => [[70, 270, text], [270, 330, din], [330, 520, "1, Any Road"]];
    expect(names([{ page: 90, rows: [[[70, 270, "Name & Designation"], [270, 330, "DIN"], [330, 520, "Address"]], under("Asha Verma\nManaging Director", "01234567"), under("Kiran Mehta\nWhole-Time Director", "02345678"), under("Sunil Rao\nIndependent Director", "03456789")] }]))
      .toEqual(["Asha Verma: Managing Director", "Kiran Mehta: Whole-time Director", "Sunil Rao: Independent Director"]);
  });

  it("never gives half a board: a first page that does not read spoils the second", () => {
    const broken = boardRow("34, Hill Street", "Testpur 400 002", "02345678", null);
    expect(names([{ page: 90, rows: [HEAD, ASHA, broken] }, { page: 91, rows: [HEAD, KIRAN, SUNIL, boardRow("Meera Nair", "Independent Director", "04567890", null)] }])).toEqual([]);
  });

  it("puts back together a person whom shaded lines cut into several rows", () => {
    const cut = [
      HEAD, ASHA,
      boardRow("Kiran", "Non-Executive", "02345678", "34, Hill Street"), boardRow("Lakshmi", "Independent Director", null, "Testpur 400 002"), boardRow("K", null, null, null),
      // The whole cell and its shaded lines, both.
      boardRow("Sunil Rao", "Non-Executive\nIndependent Director", "03456789", "56, Park Lane"), boardRow(null, "Independent Director", null, "Testpur 400 003"),
      boardRow("Meera Nair", "Whole-Time Director", "04567890", "78, Garden Row"),
    ];
    expect(names([{ page: 90, rows: cut }])).toEqual([
      "Asha Ravi Verma: Chairperson and Managing Director", "Kiran Lakshmi K: Non-Executive Independent Director",
      "Sunil Rao: Non-Executive Independent Director", "Meera Nair: Whole-time Director",
    ]);
  });

  it("does not take a company's own identification number, printed above the board, for the board's heading", () => {
    const company: TableCell[][] = [[[62, 186, "Name of Issuer"], [197, 533, "Example Limited"]], [[62, 186, "Corporate Identification Number"], [197, 533, "U12345MH2020PLC123456"]]];
    const next = { page: 91, rows: [HEAD, KIRAN, SUNIL, boardRow("Meera Nair", "Independent Director", "04567890", null)] };
    expect(names([{ page: 90, rows: company }, { page: 90, rows: [HEAD, ASHA] }, next])).toHaveLength(4);
    const mentions: TableCell[][] = [[[62, 186, "Name"], [197, 533, "DIN of each director is given below"]]];
    expect(names([{ page: 90, rows: mentions }, { page: 90, rows: [HEAD, ASHA] }, next])).toHaveLength(4);
  });

  it("leaves out addresses and numbers", () => {
    expect(JSON.stringify(parseTables([{ page: 90, rows: [HEAD, ASHA, KIRAN, SUNIL] }]))).not.toMatch(/\d{5}|Road|Street/);
  });
});

const EDGES = [90, 200, 260, 310, 370, 430, 490, 550];
const caseRow = (...texts: (string | null)[]): TableCell[] => texts.flatMap((t, i): TableCell[] => (t === null ? [] : [[EDGES[i], EDGES[i + 1], t]]));
const across = (text: string): TableCell[] => [[90, 550, text]];
const CASE_HEAD = [
  caseRow(null, "Criminal", "Tax", "Statutory or", "Disciplinary", "Material", "Aggregate"),
  caseRow("Name of Entity", "proceedings", "proceedings", "regulatory", "actions by SEBI", "civil", "amount involved"),
  caseRow(null, null, null, "(other than tax)", "against our Promoters", "litigation", "(₹ in million)*"),
];
const CASES = [
  ...CASE_HEAD, across("Company"),
  caseRow("By our\nCompany", "Nil", "N.A.", "N.A.", "N.A.", "2", "4.55"),
  caseRow("Against our", "1(2)", "12", null, null, "Nil", "1,250.00#"), caseRow("Company", null, null, "3*", "Not\napplicable", null, null),
  across("Directors (other than"), across("Promoters)"),
  caseRow("By our Directors", "Nil", "Nil", "Nil", "Nil", "Nil", "Nil"), caseRow("Against our Directors", "Nil", "4", "Nil", "Nil", "Nil", "0.01"),
  across("Key Managerial Personnel"), caseRow("Against our KMP", "9", "9", "9", "9", "9", "9.00"),
];

describe("the table of legal cases", () => {
  it("puts back together a row that a ruled line cut in two, and skips parties the page does not show", () => {
    const { cases } = parseTables([{ page: 40, rows: CASES }]);
    expect(cases.map((c) => `${c.party} ${c.side}`)).toEqual(["company by", "company against", "directors by", "directors against"]);
    expect(cases[1]).toEqual({ party: "company", side: "against", criminal: 1, tax: 12, regulatory: 3, disciplinary: null, civil: 0, amount: 1_250_000_000 });
  });

  it("matches figures to headings whatever the order of the columns", () => {
    const swap = (row: TableCell[]) => (row.length < 3 ? row : row.map(([l, r, t]): TableCell => (l === 370 ? [430, 490, t] : l === 430 ? [370, 430, t] : [l, r, t])));
    expect(parseTables([{ page: 40, rows: CASES.map(swap) }]).cases[1]).toMatchObject({ civil: 0, disciplinary: null, tax: 12 });
  });

  it("carries on over the page, past the headings printed again", () => {
    expect(parseTables([{ page: 40, rows: CASES.slice(0, 7) }, { page: 41, rows: [...CASE_HEAD, ...CASES.slice(7)] }]).cases).toHaveLength(4);
  });

  it("gives nothing when a figure is missing or stands under two headings", () => {
    expect(parseTables([{ page: 40, rows: CASES.map((r) => (r[0][2] === "Against our Directors" ? r.slice(0, 4) : r)) }]).cases).toEqual([]);
    expect(parseTables([{ page: 40, rows: CASES.map((r): TableCell[] => (r[0][2] === "Against our Directors" ? [r[0], [200, 310, "4"], ...r.slice(3)] : r)) }]).cases).toEqual([]);
  });
});

describe("cells the format lets a company leave open", () => {
  const withRow = (label: string, ...cells: (string | null)[]) => [{ page: 40, rows: CASES.map((r): TableCell[] => (r[0][2] === label ? caseRow(label, ...cells) : r)) }];
  const directors = (...cells: (string | null)[]) => parseTables(withRow("Against our Directors", ...cells)).cases.find((c) => c.party === "directors" && c.side === "against");

  it("takes no figure for disciplinary action, which is only asked about promoters, but no other blank", () => {
    expect(directors("Nil", "4", "Nil", null, "Nil", "0.01")).toMatchObject({ tax: 4, disciplinary: null, civil: 0 });
    expect(directors("Nil", null, "Nil", "Nil", "Nil", "0.01")).toBeUndefined();
    const promoters = CASES.map((r) => r.map(([l, t, text]): TableCell => [l, t, text.replace("Directors (other than", "Promoters").replace("Promoters)", "Promoters").replace("our Directors", "our Promoters")]));
    expect(parseTables([{ page: 40, rows: promoters.map((r) => (r[0][2] === "Against our Promoters" ? r.filter((c) => c[0] !== EDGES[4]) : r)) }]).cases).toEqual([]);
  });
  it("reads an amount with a unit of its own, and none where it is not worked out or in two currencies", () => {
    const amount = (text: string) => directors("Nil", "4", "Nil", "Nil", "Nil", text)?.amount;
    expect(amount("₹108,477\nmillion")).toBe(108_477_000_000);
    expect(amount("₹ 2.5 crores*")).toBe(25_000_000);
    expect(amount("Unascertaina\nble")).toBeNull();
    expect(amount("Not quantifiable")).toBeNull();
    expect(amount("₹440,631\nmillion\nUS$ 4.13\nbillion(2)")).toBeNull();
  });
  it("still gives nothing for an amount that is not one", () => {
    expect(directors("Nil", "4", "Nil", "Nil", "Nil", "1,2 see note")).toBeUndefined();
  });
});

const row = (over: Partial<ProspectusCases>): ProspectusCases => ({ party: "company", side: "against", criminal: 0, tax: 1, regulatory: 0, disciplinary: null, civil: 0, amount: null, ...over });

describe("agreedBoard", () => {
  const [asha, kiran, sunil] = ["Asha Ravi Verma", "Kiran Mehta", "Sunil Rao"].map((name) => ({ name, designation: "Independent Director" }));
  const DOCUMENT = "Our Directors are Asha Ravi\n  Verma, Kiran Mehta and Mr. Sunil   Rao; see page 200.";

  it("takes either reading when the other found nothing, and the ruled table when both are the same length", () => {
    expect(agreedBoard([], [asha, kiran], DOCUMENT)).toEqual([asha, kiran]);
    expect(agreedBoard([asha, kiran], [], DOCUMENT)).toEqual([asha, kiran]);
    expect(agreedBoard([asha, kiran], [asha, { ...kiran, name: "Kiran Meht" }], DOCUMENT)).toEqual([asha, kiran]);
  });

  it("keeps the longer board when the other lost people, and nothing when they name different people", () => {
    expect(agreedBoard([kiran, sunil], [asha, kiran, sunil], DOCUMENT)).toEqual([asha, kiran, sunil]);
    expect(agreedBoard([asha, kiran, sunil], [kiran], DOCUMENT)).toEqual([asha, kiran, sunil]);
    expect(agreedBoard([asha, { ...sunil, name: "Meera Nair" }], [asha, kiran, sunil], DOCUMENT)).toEqual([]);
  });

  it("gives nothing when a name stands nowhere in the document, unless both readings have it", () => {
    const shifted = [{ ...asha, name: "Asha Ravi" }, { ...kiran, name: "Verma Kiran Mehta" }, sunil];
    expect(agreedBoard([], shifted, DOCUMENT)).toEqual([]);
    expect(agreedBoard(shifted, shifted, DOCUMENT)).toEqual(shifted);
  });
});

describe("agreedCases", () => {
  it("joins what the two readers found, taking an amount from either", () => {
    const joined = agreedCases([row({}), row({ party: "directors" })], [row({ amount: 500 }), row({ party: "directors" }), row({ party: "promoters" })]);
    expect(joined.map((c) => [c.party, c.amount])).toEqual([["company", 500], ["directors", null], ["promoters", null]]);
  });

  it("gives nothing when they differ on a count, or when a party's cases against it are missing", () => {
    expect(agreedCases([row({})], [row({ tax: 2 })])).toEqual([]);
    expect(agreedCases([row({}), row({ party: "promoters", side: "by" })], [])).toEqual([]);
  });
});
