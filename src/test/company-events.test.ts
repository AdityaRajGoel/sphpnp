import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseCompanyEvent, parseEventList } from "../../supabase/functions/_shared/company-events";
import { dealRupees, eventKey, partyName, rupees, targetFigures, timeText } from "../../supabase/functions/_shared/company-event-text";

/** Real NSE filings from 2026, cut to their facts. */
const event = (name: string) => parseCompanyEvent(readFileSync(resolve(__dirname, `fixtures/filings/events/${name}.xml`), "utf8"))!;

const xml = (facts: Record<string, string>) => Object.entries(facts).map(([k, v]) => `<in-capmkt:${k} contextRef="OneD">${v}</in-capmkt:${k}>`).join("");

describe("rupees", () => {
  it("takes a large figure as rupees", () => {
    expect(rupees(13_477_100_000, "1347.71")).toBe(13_477_100_000);
  });
  it("reads a small figure in the unit the text gives", () => {
    expect(rupees(20.82, "Approx. Rs 20.82 Cr. (Excl. GST)")).toBe(208_200_000);
    expect(rupees(384, "Total Annual Fixed charge for 330MW Capacity Rs 384 crore")).toBe(3_840_000_000);
    expect(rupees(45, "Rs. 45 lakhs")).toBe(4_500_000);
  });
  it("does not guess when nothing gives the unit", () => {
    expect(rupees(445, "445")).toBeNull();
    expect(rupees(0, "REFER ABOVE")).toBeNull();
    expect(rupees(null, null)).toBeNull();
  });
  it("reads the text when the field is empty", () => {
    expect(rupees(0, "An amount of Rs. 30 crore shall be discharged")).toBe(300_000_000);
    expect(rupees(null, "Cash consideration of INR 27,75,50,000/- (Rupees Twenty Seven Crore)")).toBe(277_550_000);
  });
  it("leaves an amount out when the text contradicts it", () => {
    // Filed as 55 billion rupees for a guarantee of 55 million dollars.
    expect(rupees(55_000_000_000, "up to USD 55 mn")).toBeNull();
    expect(rupees(1_000_000_000, "Rs. 10 crore")).toBeNull();
    expect(rupees(5.09e16, null)).toBeNull();
    expect(rupees(0, "Aggregate consideration of INR 8,932 million")).toBe(8_932_000_000);
  });
});

/** Forms on deals and new companies take the amount in crore; five companies typed plain rupees into that box (1 Jan 2027). */
describe("rupees typed into a box marked crore", () => {
  const CRORE = 1e7;
  it("takes the rupee figure the text gives", () => {
    expect(dealRupees(100_000 * CRORE, "Subscription to shares", "Paid-up share capital of Rs. 1,00,000/- (Rupees One Lakh only ) divided into 10,000 equity shares of Rs. 10/- each")).toBe(100_000);
    expect(dealRupees(100_000 * CRORE, "subscription", "with paid up share capital of Rs. 100000 (10000 equity shares of 10 each)")).toBe(100_000);
  });
  it("leaves out a round figure too large to believe that no text confirms", () => {
    expect(dealRupees(450_000 * CRORE, "Cash")).toBeNull();
    expect(dealRupees(25_000 * CRORE, "Cash consideration")).toBeNull();
    expect(dealRupees(338_950 * CRORE, "Subscription to share capital not exceeding CAD 5,000")).toBeNull();
  });
  it("keeps a large deal the text confirms, or that is stated to the lakh", () => {
    expect(dealRupees(16_300 * CRORE, "Aggregate consideration of INR 16,300 Crores (Indian Rupees Sixteen Thousand Three Hundred Crores Only).")).toBe(16_300 * CRORE);
    expect(dealRupees(363_866_100_000, "Paid in cash to shareholders who have tendered shares in Tender Offer")).toBe(363_866_100_000);
    expect(dealRupees(800 * CRORE, "Cash consideration")).toBe(800 * CRORE);
  });
  it("is not put off by a price per share beside the deal", () => {
    expect(dealRupees(483.91 * CRORE, "Rs. 38.55 per share aggregating to Rs. 483.91 Cr.")).toBe(483.91 * CRORE);
    expect(dealRupees(25 * CRORE, "Cash consideration", "₹25 crore, representing subscription money to acquire 2,50,00,000 equity shares of ₹10 each.")).toBe(25 * CRORE);
  });
  it("leaves out a figure whose words say another amount", () => {
    expect(dealRupees(3_995 * CRORE, "consideration of INR 39,95,00,00,000/- (Indian Rupees Thirty-Nine Crore Ninety-Five Lakh Only).")).toBeNull();
    expect(dealRupees(460 * CRORE, "INR 460,00,00,000 (Indian Rupees Four Hundred Sixty Crores only)")).toBe(460 * CRORE);
  });
});

describe("accounts of a company being bought", () => {
  const cr = (n: number) => n * 1e7;
  it("drops figures that cannot belong to one company", () => {
    expect(targetFigures(cr(45_808), cr(-837_754), cr(7)).target_profit).toBeNull();
    expect(targetFigures(null, null, cr(100_000)).target_net_worth).toBeNull();
    expect(targetFigures(0, cr(-90_000), cr(10_000)).target_net_worth).toBeNull();
  });
  it("keeps a large bank's and a small company's", () => {
    expect(targetFigures(cr(709_617), cr(85_168), cr(472_895)).target_turnover).toBe(cr(709_617));
    expect(targetFigures(cr(142_471), cr(2_483), cr(29_910)).target_net_worth).toBe(cr(29_910));
    expect(targetFigures(cr(12), cr(-40), 0)).toEqual({ target_turnover: cr(12), target_profit: cr(-40), target_net_worth: null });
  });
});

describe("partyName", () => {
  it("drops what is not a name", () => {
    for (const filed of ["NOT APPLICABLE", "Please refer Remarks", "Not Disclosed", "Cumilative Order", "International Clients", "A global multinational corporation.",
      "Renowned customer who is a leading energy solutions provider.", "Due to commercial issue, the Company cannot disclose the name of the Customer.", "Received orders from one renowned Independent Power producers", "-", "0"]) {
      expect(partyName(filed), filed).toBeNull();
    }
  });
  it("keeps a company or an authority", () => {
    expect(partyName("M/s. Hindalco Industries Limited")).toBe("Hindalco Industries Limited");
    expect(partyName("Cemindia Projects Limited (formerly ITD Cementation India Limited). Order to be executed under the EPC contracts")).toBe("Cemindia Projects Limited (formerly ITD Cementation India Limited)");
    expect(partyName("Daulatram Engineering Services Ltd. Having office at 10/2, NH-12 Simrai")).toBe("Daulatram Engineering Services Ltd.");
    expect(partyName("K. Raheja Corp Real Estate Pvt Ltd")).toBe("K. Raheja Corp Real Estate Pvt Ltd");
    expect(partyName("The Purchase Orders have been received from various approved vendors of Prestige Group.")).toBeNull();
    expect(partyName("Entity/ Organization (This is information is classified and protected from disclosure)")).toBeNull();
    expect(partyName("International Finance Corporation")).toBe("International Finance Corporation");
    expect(partyName("Hindustan Aeronautics Limited")).toBe("Hindustan Aeronautics Limited");
    expect(partyName("National Highways Authority of India")).toBe("National Highways Authority of India");
  });
  it("drops the short name a filing gives a party for its own use, and sentences about the parties", () => {
    expect(partyName('DENSO Corporation, Japan ("DENSO")')).toBe("DENSO Corporation, Japan");
    expect(partyName("Fides Food Systems B.V. (“Fides”)")).toBe("Fides Food Systems B.V.");
    expect(partyName("Waaree Transpower Private Limited (formerly known as Kotsons Private Limited)")).toContain("formerly known as");
    expect(partyName("The Agreements have been executed among: (a) Vyoma.AI Limited; and (b) NVIDIA Corporation")).toBeNull();
  });
  it("never names a private person", () => {
    expect(partyName("Mr. Ramesh Kumar")).toBeNull();
    expect(partyName("Smt. Asha Devi and others")).toBeNull();
  });
});

describe("parseCompanyEvent: orders", () => {
  it("reads who gave the order, its size and how long it takes", () => {
    expect(event("order-bdl")).toMatchObject({
      kind: "order", date: "2026-06-24", party: "Hindustan Aeronautics Limited", party_symbol: "HAL", country: "India", abroad: false,
      amount: 13_477_100_000, title: "For Helina Launcher & LRUS and CMDS LRUs", timeline: "24-60 months", update: false,
    });
  });
  it("ignores a customer's symbol that is the company's own", () => {
    const e = event("order-nbcc");
    expect(e.party_symbol).toBeNull();
    expect(e.amount).toBe(208_200_000);
    // "Project Management Consultancy" says how it is paid for, not what is built.
    expect(e.title).toMatch(/^Construction of Hostels/);
  });
  it("says nothing about a customer the company did not name", () => {
    expect(event("order-kec")).toMatchObject({ party: null, country: null, timeline: null });
    expect(event("order-kec").title).toMatch(/secured new orders of Rs\. 1,303 crores/);
  });
  it("leaves the size out when the company only calls the order significant", () => {
    expect(event("order-lt")).toMatchObject({ party: "Bharat Coal Gasification and Chemicals Ltd", amount: null });
  });
  it("marks a customer abroad", () => {
    expect(event("order-tcs")).toMatchObject({ party: "Porsche AG", country: "Germany", abroad: true });
  });
  it("tells an order placed and an order cancelled from an order won", () => {
    expect(event("order-given-global")).toMatchObject({ kind: "order_given", party: "Candour India Services, Maharashtra" });
    expect(event("order-changed-grinfra").kind).toBe("order_changed");
  });
});

describe("parseCompanyEvent: companies bought, sold and formed", () => {
  it("reads an acquisition with the target's own figures", () => {
    expect(event("acquisition-lt")).toMatchObject({
      kind: "acquisition", party: "L&T-MHI Power Boilers Private Limited", amount: 5_615_500_000, pct: 49, country: "India",
      extra: { existing_pct: 51, target_turnover: 13_584_000_000, target_profit: -3_381_500_000, target_net_worth: 11_838_000_000 },
    });
  });
  it("names the group company that did it when it was not the company itself", () => {
    expect(event("new-company-adaniports")).toMatchObject({
      kind: "new_company", party: "Continental Energy Terminals B.V.", country: "Netherlands", pct: 100, title: "Ports and logistics",
      extra: { by: "Adani International Port Holdings Pte. Ltd." },
    });
    expect(event("acquisition-lt").extra.by).toBeUndefined();
  });
  it("reads a sale's price from its wording", () => {
    expect(event("sale-lt")).toMatchObject({ kind: "sale", party: "L&T Network Services Private Limited", amount: 300_000_000 });
  });
  it("reads the form used before May 2026, which names the same facts differently", () => {
    const e = parseCompanyEvent(xml({
      TypeOfAnnouncementPertainingToRegulation30Restructuring: "New", EventOfAnnouncementPertainingToRegulation30Restructuring: "Sale or disposal of unit(s)/division(s)/subsidiary",
      DateOfEventOfAnnouncementPertainingToRegulation30Restructuring: "2026-04-13", NameOfSaleOrDisposalUnitOrDivisionOrSubsidiaryOfTheListedEntity: "Acme Services Limited",
      PreviousYearPercentageOfTurnoverOfSaleOrDisposalUnitOrDivisionOrSubsidiaryOfTheListedEntity: "0.006", BriefDetailsOfBuyers: "Jaipur Enclave Private Limited",
    }));
    expect(e).toMatchObject({ kind: "sale", date: "2026-04-13", party: "Acme Services Limited", extra: { turnover_pct: 0.6, buyer: "Jaipur Enclave Private Limited" } });
    expect(parseCompanyEvent(xml({
      TypeOfAnnouncementPertainingToRegulation30Restructuring: "Update", BriefDetailsOfInitialAnnouncement: "Execution of a term sheet to sell the unit", ReasonForUpdate: "Transaction Completed",
    }))).toMatchObject({ kind: "sale", update: true, title: "Transaction completed" });
  });
  it("does not take the placeholder amount of a completed deal", () => {
    expect(event("update-waaree")).toMatchObject({ kind: "acquisition", update: true, amount: null, title: "Transaction completed" });
  });
  it("says which company merges into which", () => {
    expect(event("merger-waaree")).toMatchObject({ kind: "merger", party: "Indosolar Limited", title: "Indosolar Limited merges into Waaree Energies Limited", extra: { ratio: "1:11" } });
  });
  it("lists the other side of a joint venture, not the company itself", () => {
    expect(event("agreement-dixon")).toMatchObject({ kind: "agreement", party: "vivo Mobile India Private Limited", title: "Joint venture agreement" });
  });
});

describe("parseCompanyEvent: growing and closing", () => {
  it("reads new capacity with what exists and what it costs", () => {
    expect(event("capacity-ultracemco")).toMatchObject({ kind: "capacity", amount: 137_790_000_000, extra: { capacity_now: "210.1 mtpa" } });
    expect(event("capacity-ultracemco").title).toMatch(/^30 mtpa/);
  });
  it("reads a plant that started, a launch, a licence, a closure, a fire and a new line of business", () => {
    expect(event("started-waaree")).toMatchObject({ kind: "started", party: "Solar module manufacturing lines at Brookshire, Texas, USA", date: "2026-10-29" });
    expect(event("launch-e2e")).toMatchObject({ kind: "launch", party: "BlazeBox", title: "Fast isolated computers for AI agents" });
    expect(event("licence-gpil")).toMatchObject({ kind: "licence", party: "Chhattisgarh Environment Conservation Board", extra: { stage: "Granting" } });
    expect(event("closure-praxis")).toMatchObject({ kind: "closure", party: "Retail Store at Lucknow, Uttar Pradesh", date: "2026-12-22" });
    expect(event("disruption-ina")).toMatchObject({ kind: "disruption", title: "Fire", extra: { insured: true } });
    expect(event("new-business-pgel")).toMatchObject({ kind: "new_business", amount: 4_000_000_000 });
  });
});

describe("parseCompanyEvent: what is left out", () => {
  it("skips staff options, court cases, loans and pacts between shareholders", () => {
    const type = "TypeOfEventAsPerRegulation30ParaBOfPartAOfScheduleIII";
    expect(parseCompanyEvent(xml({ [type]: "Options to purchase securities ESOPS (Sub-para 10-Para B)" }))).toBeNull();
    expect(parseCompanyEvent(xml({ [type]: "Pendency of any litigation(s) or dispute(s) (Sub-para 8-Para B)" }))).toBeNull();
    expect(parseCompanyEvent(xml({ [type]: "Agreements (Sub-para 5-Para B)", TypeOfExecutionOfAgreement: "Loan agreement" }))).toBeNull();
    expect(parseCompanyEvent(xml({ TypeOfAgreement: "Shareholder agreements" }))).toBeNull();
    expect(parseCompanyEvent("<html>not a filing</html>")).toBeNull();
  });
});

describe("parseEventList", () => {
  const row = (over: Record<string, unknown>) => ({
    appId: "1", symbol: "bel", companyName: "Bharat Electronics Limited", eventType: "Bagging/Receiving of orders/contracts  (Sub-para 4-Para B)", typeOfAnn: "Original",
    broadcastDateTime: "22-Jun-2026 16:14:04", attachment: "https://nsearchives.nseindia.in/corporate/x.pdf", xbrl: "https://nsearchives.nseindia.in/corporate/xbrl/REG30_1.xml", ...over,
  });
  it("queues the document of every kind the site shows", () => {
    expect(parseEventList([row({})])).toEqual([{
      xbrl_url: "https://nsearchives.nseindia.in/corporate/xbrl/REG30_1.xml", symbol: "BEL", company: "Bharat Electronics Limited", filed_at: "2026-06-22T10:44:04.000Z", revision: false,
    }]);
    // The older lists carry the document as the attachment.
    expect(parseEventList({ data: [row({ xbrl: undefined, attachment: "https://nsearchives.nseindia.in/corporate/xbrl/A.xml", typeOfAnn: "Revision" })] })[0]).toMatchObject({ revision: true });
  });
  it("leaves out what the site does not show, and any address outside NSE", () => {
    expect(parseEventList([row({ eventType: "Options to purchase securities ESOPS (Sub-para 10-Para B)" }), row({ eventType: "Giving of guarantees or indemnity" }),
      row({ xbrl: "https://example.com/a.xml", attachment: null }), row({ xbrl: null }), row({ broadcastDateTime: "-" })])).toEqual([]);
  });
});

describe("timeText", () => {
  it("keeps a time, sets a bare date as a date, and drops what says nothing", () => {
    expect(timeText("34 Months")).toBe("34 Months");
    expect(timeText("12-10-2026")).toBe("2026-10-12");
    for (const filed of ["Yet To Be Decided", "To be finalised", "As per terms of contract", "NA", "0"]) expect(timeText(filed), filed).toBeNull();
  });
});

describe("eventKey", () => {
  it("gives a corrected filing the key of the one it corrects", () => {
    const base = event("acquisition-lt");
    expect(eventKey("LT", { ...base, amount: 1 })).toBe(eventKey("LT", base));
    expect(eventKey("LT", event("sale-lt"))).not.toBe(eventKey("LT", base));
    // Two orders on one day from one customer are two orders.
    expect(eventKey("NBCC", { ...event("order-nbcc"), title: "Another building" })).not.toBe(eventKey("NBCC", event("order-nbcc")));
  });
});
