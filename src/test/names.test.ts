import { describe, expect, it } from "vitest";
import { addressText, companyName, partyName, personName } from "@/lib/names";

describe("names filed in capitals", () => {
  it("puts a person's name in ordinary case", () => {
    expect([personName("K V KAMATH"), personName("Mukesh D. Ambani"), personName("ANNE-MARIE D'SOUZA")]).toEqual(["K V Kamath", "Mukesh D. Ambani", "Anne-Marie D'Souza"]);
  });
  it("keeps a company's initials and lowers its small words", () => {
    expect([companyName("HDFC BANK LIMITED"), companyName("STATE BANK OF INDIA"), companyName("ICICI PRUDENTIAL LIFE INSURANCE CO LTD"), companyName("Ashok Leyland Limited")])
      .toEqual(["HDFC Bank Limited", "State Bank of India", "ICICI Prudential Life Insurance Co Ltd", "Ashok Leyland Limited"]);
  });
  it("keeps a brand written with digits, and initials with a vowel it knows", () => {
    expect([companyName("63SATS CYBERTECH LIMITED"), companyName("NCDEX LIMITED"), companyName("CULT.FIT LIMITED")]).toEqual(["63SATS Cybertech Limited", "NCDEX Limited", "Cult.Fit Limited"]);
  });
  it("tells a company from a person in a deal", () => {
    expect([partyName("SBI FUNDS LIMITED"), partyName("RAM LAL")]).toEqual(["SBI Funds Limited", "Ram Lal"]);
  });
  it("eases an address", () => {
    expect(addressText("34 COMMUNITY CENTRE, NEW DELHI")).toBe("34 Community Centre, New Delhi");
    expect(addressText("PLOT NO.14,RAJIV PARK,PHASE-III, MIDC, 5TH FLOOR")).toBe("Plot No.14, Rajiv Park, Phase-III, MIDC, 5th Floor");
    expect(addressText("401, DLF COURTYARD,, W 21/674BEACH RD, Chennai")).toBe("401, DLF Courtyard, W 21/674Beach Rd, Chennai");
  });
});
