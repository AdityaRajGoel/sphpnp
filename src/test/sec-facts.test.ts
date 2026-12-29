import { describe, expect, it } from "vitest";
import { reportFacts } from "../../supabase/functions/_shared/sec-facts";

type Dims = Record<string, string>;
let n = 0;
/** One tagged figure with its own context, as a filing's data file has them. An invented company. */
function fact(tag: string, value: string, when: { end: string; start?: string }, dims: Dims = {}, unit = "usd"): string {
  const id = `c-${++n}`;
  const members = Object.entries(dims).map(([axis, member]) => `<xbrldi:explicitMember dimension="${axis}">${member}</xbrldi:explicitMember>`).join("");
  const period = when.start ? `<startDate>${when.start}</startDate><endDate>${when.end}</endDate>` : `<instant>${when.end}</instant>`;
  return `<context id="${id}"><entity><identifier scheme="http://www.sec.gov/CIK">0000000001</identifier>${members && `<segment>${members}</segment>`}</entity><period>${period}</period></context><${tag.includes(":") ? tag : `us-gaap:${tag}`} contextRef="${id}" decimals="-6" id="f-${n}" unitRef="${unit}">${value}</${tag.includes(":") ? tag : `us-gaap:${tag}`}>`;
}
const COVER = '<dei:DocumentPeriodEndDate contextRef="c-0" id="f-0">2025-12-31</dei:DocumentPeriodEndDate>';
const UNITS = '<unit id="usd"><measure>iso4217:USD</measure></unit><unit id="number"><measure>xbrli:pure</measure></unit>';
const YEAR = { start: "2025-01-01", end: "2025-12-31" }, BEFORE = { start: "2024-01-01", end: "2024-12-31" }, DAY = { end: "2025-12-31" }, DAY_BEFORE = { end: "2024-12-31" };
const LABELS = { instance: { "x.htm": { tag: { x_BuyerAMember: { lang: { "en-us": { role: { terseLabel: "Customer A" } } } }, x_SampleStoresIncMember: { lang: { "en-us": { role: { label: "Sample Stores, Inc. [Member]" } } } } } } } };
const buyer = (member: string, basis = "us-gaap:SalesRevenueNetMember", risk = "us-gaap:CustomerConcentrationRiskMember"): Dims => ({ "srt:MajorCustomersAxis": member, "us-gaap:ConcentrationRiskByBenchmarkAxis": basis, "us-gaap:ConcentrationRiskByTypeAxis": risk });
const read = (...facts: string[]) => reportFacts(`<xbrl>${COVER}${UNITS}${facts.join("")}</xbrl>`, LABELS);

describe("what a US yearly report says beyond its accounts", () => {
  it("gives the work contracted and not yet done, with the year before", () => {
    expect(read(fact("RevenueRemainingPerformanceObligation", "682207000000", DAY), fact("RevenueRemainingPerformanceObligation", "521000000000", DAY_BEFORE))?.contracted).toEqual({ value: 682_207_000_000, before: 521_000_000_000 });
  });
  it("does not take one part of it, or an older date, for the whole", () => {
    expect(read(fact("RevenueRemainingPerformanceObligation", "2100000000", DAY, { "us-gaap:TypeOfArrangementAxis": "x:OneMember" }), fact("RevenueRemainingPerformanceObligation", "5", DAY_BEFORE))).toBeNull();
  });
  it("names the customers above a tenth of sales, largest first", () => {
    expect(read(
      fact("ConcentrationRiskPercentage1", "0.13", YEAR, buyer("x:SampleStoresIncMember"), "number"), fact("ConcentrationRiskPercentage1", "0.22", YEAR, buyer("x:BuyerAMember"), "number"),
      fact("ConcentrationRiskPercentage1", "0.12", BEFORE, buyer("x:SampleStoresIncMember"), "number"),
    )?.customers).toEqual([{ name: "Customer A", share: 22, before: null }, { name: "Sample Stores, Inc.", share: 13, before: 12 }]);
  });
  it("leaves out shares of receivables, of one segment, of a supplier, and a name it cannot tell", () => {
    expect(read(
      fact("ConcentrationRiskPercentage1", "0.25", YEAR, buyer("x:BuyerAMember", "us-gaap:AccountsReceivableMember"), "number"),
      fact("ConcentrationRiskPercentage1", "0.41", YEAR, { ...buyer("x:BuyerAMember"), "us-gaap:StatementBusinessSegmentsAxis": "x:PartMember" }, "number"),
      fact("ConcentrationRiskPercentage1", "0.31", YEAR, buyer("x:BuyerAMember", undefined, "us-gaap:SupplierConcentrationRiskMember"), "number"),
      fact("ConcentrationRiskPercentage1", "0.31", YEAR, buyer("x:UnknownMember"), "number"),
    )).toBeNull();
  });
  it("reads a government's share, which some file as a risk of its own", () => {
    const government = { "srt:MajorCustomersAxis": "x:BuyerAMember", "us-gaap:ConcentrationRiskByBenchmarkAxis": "us-gaap:SalesMember", "us-gaap:ConcentrationRiskByTypeAxis": "x:BuyerAMember" };
    expect(read(fact("ConcentrationRiskPercentage1", "0.35", YEAR, government, "number"))?.customers).toEqual([{ name: "Customer A", share: 35, before: null }]);
    expect(read(fact("ConcentrationRiskPercentage1", "0.35", YEAR, { ...government, "us-gaap:ConcentrationRiskByTypeAxis": "us-gaap:GovernmentContractsConcentrationRiskMember" }, "number"))?.customers).toHaveLength(1);
  });
  it("gives the debt that falls due in each of the next years", () => {
    const parts = ["InNextTwelveMonths", "InYearTwo", "InYearThree", "InYearFour", "InYearFive", "AfterYearFive"].map((part, i) => fact(`LongTermDebtMaturitiesRepaymentsOfPrincipal${part}`, `${(i + 1) * 1_000_000_000}`, DAY));
    expect(read(...parts)?.debt).toEqual([1e9, 2e9, 3e9, 4e9, 5e9, 6e9]);
    expect(read(...parts.slice(1))).toBeNull();
    expect(read(...parts.slice(0, 5))?.debt).toEqual([1e9, 2e9, 3e9, 4e9, 5e9, null]);
  });
  it("gives the rate of tax it paid on its profit, with the year before", () => {
    expect(read(fact("EffectiveIncomeTaxRateContinuingOperations", "0.187", YEAR, {}, "number"), fact("EffectiveIncomeTaxRateContinuingOperations", "0.213", BEFORE, {}, "number"))?.tax).toEqual({ value: 18.7, before: 21.3 });
  });
  it("gives what it spent on research and on its own shares", () => {
    expect(read(fact("ResearchAndDevelopmentExpense", "8091000000", YEAR), fact("ResearchAndDevelopmentExpense", "6456000000", BEFORE), fact("ResearchAndDevelopmentExpense", "5", YEAR, { "us-gaap:StatementBusinessSegmentsAxis": "x:PartMember" }))?.research).toEqual({ value: 8_091_000_000, before: 6_456_000_000 });
    expect(read(fact("PaymentsForRepurchaseOfCommonStock", "862000000", YEAR), fact("PaymentsForRepurchaseOfCommonStock", "0", BEFORE))?.buybacks).toEqual({ value: 862_000_000, before: null });
    expect(read(fact("PaymentsForRepurchaseOfCommonStock", "0", YEAR))).toBeNull();
  });
  it("reads a foreign company's report, by the international names", () => {
    expect(read(fact("ifrs-full:AverageEffectiveTaxRate", "0.227", YEAR, {}, "number"), fact("ifrs-full:PaymentsToAcquireOrRedeemEntitysShares", "9091000000", YEAR), fact("ifrs-full:ResearchAndDevelopmentExpense", "70000000", YEAR)))
      .toMatchObject({ tax: { value: 22.7 }, buybacks: { value: 9_091_000_000 }, research: { value: 70_000_000 } });
  });
  it("goes by the company's own currency when one year is also given in dollars", () => {
    const xml = `<xbrl>${COVER}${UNITS}<unit id="cny"><measure>iso4217:CNY</measure></unit>${fact("ResearchAndDevelopmentExpense", "700", YEAR, {}, "cny")}${fact("ResearchAndDevelopmentExpense", "600", BEFORE, {}, "cny")}${fact("ResearchAndDevelopmentExpense", "100", YEAR)}</xbrl>`;
    expect(reportFacts(xml, LABELS)).toMatchObject({ currency: "CNY", research: { value: 700, before: 600 } });
  });
  it("is nothing for a report with none of it, or in another currency", () => {
    expect(read()).toBeNull();
    expect(reportFacts(`<xbrl>${UNITS}${fact("RevenueRemainingPerformanceObligation", "5000000", DAY)}</xbrl>`, LABELS)).toBeNull();
    expect(reportFacts(`<xbrl>${COVER}<unit id="usd"><measure>iso4217:EUR</measure></unit>${fact("RevenueRemainingPerformanceObligation", "5000000", DAY)}</xbrl>`, LABELS)).toMatchObject({ currency: "EUR" });
  });
});
