import { describe, expect, it } from "vitest";
import { filterRows, gsmStage, stageRank, toRows, alsoFor } from "@/lib/surveillance";

const flag = (symbol: string, flag: "asm_long" | "asm_short" | "gsm" | "fo_ban", stage: string | null, detail: string | null = null) => ({ symbol, flag, stage, detail, as_of: "2026-12-11" });

describe("surveillance", () => {
  it("reads the GSM stage from the description, not NSE's list code", () => {
    expect(gsmStage("Graded Surveillance Measure - Stage VI")).toBe("VI");
    expect(gsmStage("LTASM Stage I and GSM Stage 0")).toBe("0");
    expect(gsmStage("GSM stage II and Insolvency and Bankruptcy Code (IBC) - Receipt of Disclosure or Recommenced scrip")).toBe("II");
    expect(gsmStage("Shortlisted under Graded Surveillance Measure")).toBe("0");
  });
  it("ranks stages numerically and unknown last", () => {
    expect(["IV", "I", "0", "x"].sort((a, b) => stageRank(a) - stageRank(b))).toEqual(["0", "I", "IV", "x"]);
    expect(stageRank("Stage III")).toBe(3);
    expect(stageRank(null)).toBe(99);
  });
  it("drops F&O ban rows and filters by measure, stage and symbol, highest stage first", () => {
    const rows = toRows([flag("AAA", "asm_long", "Stage I"), flag("BBB", "asm_long", "Stage IV"), flag("CCC", "gsm", "LXII", "x GSM Stage II"), flag("DDD", "fo_ban", null)]);
    expect(rows).toHaveLength(3);
    expect(filterRows(rows, { measure: "all", stage: "all", q: "" }).map((r) => r.symbol)).toEqual(["BBB", "CCC", "AAA"]);
    expect(filterRows(rows, { measure: "gsm", stage: "all", q: "" }).map((r) => r.symbol)).toEqual(["CCC"]);
    expect(filterRows(rows, { measure: "all", stage: "I", q: "a" }).map((r) => r.symbol)).toEqual(["AAA"]);
  });
});

describe("alsoFor", () => {
  it("keeps only what the measure and stage columns do not already say", () => {
    expect(["Graded Surveillance Measure - Stage VI", "Long Term Additional Surveillance Measure (LTASM) - Stage I", "Shortlisted under Graded Surveillance Measure"].map(alsoFor)).toEqual(["", "", ""]);
    expect(alsoFor("ESM Stage I and GSM Stage 0")).toBe("ESM Stage I");
    expect(alsoFor("Insolvency and Bankruptcy Code (IBC) - Receipt of Disclosure or Recommenced scrip and GSM stage 0")).toBe("Insolvency and Bankruptcy Code (IBC) - Receipt of Disclosure or Recommenced scrip");
    expect(alsoFor("ASM IBC Stage I and GSM Stage 0")).toBe("ASM insolvency (IBC) Stage I");
  });
  it("finds a stock by its company name", () => {
    const rows = toRows([{ symbol: "RAYMOND", flag: "asm_long", stage: "Stage I", detail: "", as_of: null } as never]);
    expect(filterRows(rows, { measure: "all", stage: "all", q: "raymond lim" }, new Map([["RAYMOND", "Raymond Limited"]]))).toHaveLength(1);
    expect(filterRows(rows, { measure: "all", stage: "all", q: "tata" }, new Map([["RAYMOND", "Raymond Limited"]]))).toHaveLength(0);
  });
});
