import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/exportData";
import { csvTable } from "@/components/DownloadCsv";

describe("CSV escaping", () => {
  it("quotes commas, quotes and line breaks", () => {
    expect(toCsv(["a"], [["x,y"], ['say "hi"'], ["l1\nl2"], ["l1\r\nl2"]])).toBe('a\n"x,y"\n"say ""hi"""\n"l1\nl2"\n"l1\r\nl2"');
  });
  it("neutralises spreadsheet formulas in text but leaves numbers raw", () => {
    expect(toCsv(["a"], [["=SUM(A1)"], ["+1"], ["@x"], ["-cmd"], [-12.5], ["-3"], [1234567.5], [null]])).toBe("a\n'=SUM(A1)\n'+1\n'@x\n'-cmd\n-12.5\n-3\n1234567.5\n");
  });
  it("csvTable maps columns without formatting", () => {
    const t = csvTable([{ n: "A", v: 1500000 }], [{ header: "Name", value: (r) => r.n }, { header: "Value", value: (r) => r.v }]);
    expect(t).toEqual({ headers: ["Name", "Value"], cells: [["A", 1500000]] });
  });
});
