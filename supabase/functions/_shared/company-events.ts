/**
 * What companies tell the exchange as it happens, from NSE's structured announcements: orders won
 * (with the customer), companies bought, sold and formed, joint ventures, new capacity, plants
 * started, launches, licences, closures. Pure: no I/O.
 *
 * Left out: staff options, court cases, employee fraud, loans, guarantees and pacts between
 * shareholders. They name private people or say nothing about the business.
 */
import { dealRupees, countryName, partyName, rupees, said, short, targetFigures, timeText } from "./company-event-text.ts";
import { nseTimestamp } from "./nse-disclosures.ts";
import { clip, readFacts, toDate, toNumber, toPercent } from "./xbrl-facts.ts";

export type EventKind =
  | "order" | "order_given" | "order_changed"
  | "acquisition" | "new_company" | "sale" | "merger" | "restructuring" | "agreement"
  | "capacity" | "started" | "new_business" | "launch" | "licence" | "closure" | "disruption";

export type EventExtra = {
  /** The group company that did it, when it was not the listed company itself. */
  by?: string;
  existing_pct?: number;
  /** The company bought: its last year's figures, rupees. */
  target_turnover?: number;
  target_profit?: number;
  target_net_worth?: number;
  /** The unit sold or shut, as a share of the company's turnover. */
  turnover_pct?: number;
  ratio?: string;
  capacity_now?: string;
  utilisation?: string;
  funding?: string;
  stage?: string;
  insured?: boolean;
  buyer?: string;
};
export type CompanyEvent = {
  kind: EventKind;
  date: string | null;
  /** Customer, company bought, partner, plant, product or authority, by kind. */
  party: string | null;
  party_symbol: string | null;
  country: string | null;
  abroad: boolean | null;
  /** Rupees. */
  amount: number | null;
  /** Percent of the other company. */
  pct: number | null;
  title: string | null;
  detail: string | null;
  timeline: string | null;
  /** News about an event announced earlier. */
  update: boolean;
  extra: EventExtra;
};
export type ListedEvent = { xbrl_url: string; symbol: string; company: string | null; filed_at: string; revision: boolean };

const KINDS: [RegExp, EventKind][] = [
  [/bagging|receiving of order/i, "order"],
  [/amendment or termination of order/i, "order_changed"],
  [/awarding of order/i, "order_given"],
  [/to be incorporated|^incorporation/i, "new_company"],
  [/sale or disposal|slump sale/i, "sale"],
  [/amalgamation|merger/i, "merger"],
  [/acquisition/i, "acquisition"],
  [/other restructuring/i, "restructuring"],
  [/capacity addition/i, "capacity"],
  [/product launch/i, "launch"],
  [/commencement or postponement/i, "started"],
  [/adoption of new line/i, "new_business"],
  [/key licen/i, "licence"],
  [/closure of operations/i, "closure"],
  [/disruption of operations/i, "disruption"],
  [/joint venture agreement|arrangements?\b|^agreements \(|^agreements? ?(?:-|$)|^others$/i, "agreement"],
];
const SKIPPED = /options to purchase|litigation|fraud|guarantee|regulatory framework|shareholder agreement|media compan|family settlement|management or control/i;
/** Parts of an agreement form that are not about the business. */
const FINANCE = /\b(?:loan|guarantee|pledge|hypothecation|sanction letter|debenture)\b/i;

function kindOf(type: string | null): EventKind | null {
  if (!type || SKIPPED.test(type)) return null;
  return KINDS.find(([pattern]) => pattern.test(type))?.[1] ?? null;
}

const rowsIn = (payload: unknown): Record<string, unknown>[] => {
  const data = Array.isArray(payload) ? payload : (payload as { data?: unknown } | null)?.data;
  return Array.isArray(data) ? data as Record<string, unknown>[] : [];
};
const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** One of NSE's announcement lists, as documents to read. Only NSE's archive is ever fetched, whatever a list says. */
export function parseEventList(payload: unknown): ListedEvent[] {
  return rowsIn(payload).flatMap((r): ListedEvent[] => {
    const url = [text(r.xbrl), text(r.attachment)].find((u) => /^https:\/\/nsearchives\.nseindia\.(?:in|com)\/[\w./%-]+\.xml$/i.test(u));
    const symbol = text(r.symbol).toUpperCase();
    const filedAt = nseTimestamp(r.broadcastDateTime);
    const type = text(r.eventType).replace(/^Update-/i, "").replace(/-XBRL$/i, "");
    if (!url || !symbol || !filedAt || !kindOf(type)) return [];
    return [{ xbrl_url: url, symbol, company: text(r.companyName) || null, filed_at: filedAt, revision: /^revis/i.test(text(r.typeOfAnn)) }];
  });
}

type Doc = { one: (...names: string[]) => string | null; starting: (prefix: string) => string | null; all: (name: string) => string[]; num: (name: string) => number | null; pct: (name: string) => number | null };

function reader(xml: string): Doc {
  const values = new Map<string, string[]>();
  for (const f of readFacts(xml, () => true)) if (f.value !== "") values.set(f.name, [...(values.get(f.name) ?? []), f.value]);
  const one = (...names: string[]) => names.flatMap((n) => values.get(n) ?? [])[0] ?? null;
  const starting = (prefix: string) => [...values].find(([name]) => name.startsWith(prefix))?.[1][0] ?? null;
  return { one, starting, all: (name) => values.get(name) ?? [], num: (name) => toNumber(one(name)), pct: (name) => toPercent(toNumber(one(name))) };
}

/** "One time", "EPC" and "General contract" answer how, not what. */
const HOW_NOT_WHAT = /^(?:one[- ]time(?: order)?|domestic|international|cum+[iu]lative|commercial|agreement|turnkey|multiple orders|epc\b.{0,14}|hybrid annuity mode|project management consultancy|(?:general|standard)\b.{0,60}|(?:fixed|item)[- ](?:cost|price|rate)|(?:supply|manufacturing|purchase|service|work|domestic|global)[- ](?:orders?|contracts?|agreements?)|letter of (?:award|intent|acceptance))\.?$/i;
const TITLE_MAX = 260;
const DETAIL_MAX = 700;
const SHORT_TITLE = 20;
const ORGANISATION = /\b(?:limited|ltd|llp|llc|inc|plc|corp(?:oration)?|company|fund|trust|bank|gmbh|pte|ag|s\.?a|b\.?v)\b/i;

function orderTitle(doc: Doc): string | null {
  const nature = said(doc.one("NatureOfOrdersOrContracts"));
  const terms = said(doc.one("SignificantTermsAndConditionsOfOrdersOrContractsIsAwarded"));
  const useful = [nature, terms].filter((t): t is string => t !== null && !HOW_NOT_WHAT.test(t));
  const best = useful.find((t) => t.length >= SHORT_TITLE) ?? useful[0];
  return best ? clip(best, TITLE_MAX) : null;
}

const sizeText = (doc: Doc) => doc.one("BroadConsiderationForTheOrdersOrContracts", "BroadCommercialConsiderationOrSizeOfTheOrdersOrContracts");
const sameCompany = (a: string, b: string | null) => b !== null && a.toLowerCase().replace(/\b(?:limited|ltd)\b|[^a-z0-9]/g, "") === b.toLowerCase().replace(/\b(?:limited|ltd)\b|[^a-z0-9]/g, "");
/** Names typed in capitals, set as names; a short code such as "NTPC" is left alone. */
const nameCase = (name: string) => (name === name.toUpperCase() && / /.test(name) ? name.toLowerCase().replace(/(^|[\s(&-])([a-z])/g, (_, before: string, c: string) => before + c.toUpperCase()) : name);
const compact = (extra: Record<string, unknown>): EventExtra => Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== null && v !== undefined)) as EventExtra;

const sentence = (text: string) => (text === text.toUpperCase() ? text.charAt(0) + text.slice(1).toLowerCase() : text);

type Parts = Partial<Omit<CompanyEvent, "kind" | "date" | "update">>;

function order(doc: Doc, given: boolean): Parts {
  const own = doc.one("NSESymbol");
  const symbol = (doc.one("NSESymbolOfTheCounterparty") ?? "").toUpperCase();
  const country = countryName(doc.one("NameOfTheCountryInWhichCounterpartyIsExists"));
  const where = doc.one("WhetherOrdersOrContractsIsAwardedByDomesticOrInternationalEntity", "WhetherOrdersOrContractsIsAwardedToDomesticOrInternationalEntity");
  const party = partyName(doc.one(given ? "NameOfTheEntityToWhichOrdersOrContractsIsAwarded" : "NameOfTheEntityAwardingTheOrdersOrContracts"));
  return {
    party, country,
    // Some companies type their own symbol, or "NOTLISTED".
    party_symbol: party && /^[A-Z0-9&-]{2,15}$/.test(symbol) && symbol !== own?.toUpperCase() && symbol !== "NOTLISTED" && !/^N\.?A\.?$/.test(symbol) ? symbol : null,
    abroad: country ? country !== "India" : where ? /international/i.test(where) : null,
    amount: rupees(doc.num("AmountOfTheOrdersOrContracts"), sizeText(doc)),
    title: orderTitle(doc),
    timeline: timeText(doc.one("TimePeriodByWhichTheOrdersOrContractsIsToBeExecuted", "TimePeriodToWhichOrdersOrContractsIsAssociated")),
  };
}

function acquisition(doc: Doc): Parts {
  const company = doc.one("NameOfTheCompany");
  const acquirer = partyName(doc.one("NameOfAcquirer"));
  const country = countryName(doc.one("CountryInWhichTheAcquiredEntityHasPresence"));
  return {
    party: partyName(doc.one("NameOfTheTargetEntity")), country, abroad: country ? country !== "India" : null,
    amount: dealRupees(doc.num("CostOfAcquisitionOrThePriceAtWhichTheSharesAreAcquired") || doc.num("AmountOfCashConsiderationForAcquisitionEvent"), doc.one("DetailsOfConsiderationForAcquisitionEvent")),
    pct: doc.pct("PercentageOfControlAcquired") || null,
    title: short(doc.one("IndustryToWhichTheEntityBeingAcquiredBelongs"), TITLE_MAX),
    detail: short(doc.one("BriefBackgroundAboutTheEntityAcquiredInTermsOfProductsLineOfBusinessAcquired"), DETAIL_MAX)
      ?? short(doc.starting("ObjectsAnd"), DETAIL_MAX),
    timeline: timeText(doc.one("IndicativeTimePeriodForCompletionOfTheAcquisition")),
    extra: compact({
      by: acquirer && !sameCompany(acquirer, company) && !/self/i.test(doc.one("RelationshipOfAcquirerWithTheListedEntity") ?? "") ? acquirer : null,
      existing_pct: doc.pct("ExistingPercentageOfShareholdingHeldByAcquirer") || null,
      ...targetFigures(doc.num("TurnoverOfTargetEntity"), doc.num("ProfitAfterTaxOfTargetEntity"), doc.num("NetWorthOfTargetEntity")),
    }),
  };
}

function newCompany(doc: Doc): Parts {
  const country = countryName(doc.one("CountryInWhichTheEntityIsIncorporated"));
  const holder = partyName(doc.one("NameOfHoldingCompany"));
  return {
    party: partyName(doc.one("NameOfTheIncorporatedEntity")), country, abroad: country ? country !== "India" : null,
    amount: dealRupees(doc.num("AmountOfCashConsiderationForIncorporation"), doc.one("DetailsOfConsiderationForIncorporation"), doc.one("DetailsOfCostOfSubscriptionOrThePriceAtWhichTheSharesAreSubscribed")),
    pct: doc.pct("PercentageOfShareholdingOrControl") || null,
    title: short(doc.one("IndustryToWhichTheEntityBeingIncorporatedBelongs"), TITLE_MAX),
    detail: short(doc.one("BriefBackgroundAboutTheEntityIncorporatedInTermsOfProductsOrLineOfBusiness"), DETAIL_MAX),
    extra: compact({ by: holder && !sameCompany(holder, doc.one("NameOfTheCompany")) ? holder : null }),
  };
}

function sale(doc: Doc): Parts {
  const price = doc.one("DetailsOfConsiderationForSaleOrDisposal", "DetailsOfConsiderationForSlumpSaleEvent");
  const buyer = doc.one("BriefDetailsOfBuyers", "BriefDetailsOfBuyersSlumpSaleEvent");
  return {
    // Forms filed before May 2026 name the same facts "...OfSaleOrDisposalUnit...".
    party: partyName(doc.one("NameOfUnitOrDivisionOrSubsidiaryOfTheListedEntity", "NameOfSaleOrDisposalUnitOrDivisionOrSubsidiaryOfTheListedEntity")),
    amount: dealRupees(doc.num("AmountOfCashConsiderationForSaleOrDisposal") ?? doc.num("AmountOfCashConsiderationForSlumpSaleEvent"), price),
    title: short(doc.one("AreaOfBusinessOfTheSlumpSaleEntities"), TITLE_MAX),
    detail: short(price, DETAIL_MAX),
    timeline: toDate(doc.one("TheExpectedDateOfCompletionOfSaleOrDisposal", "TheExpectedDateOfCompletionOfSlumpSaleEvent")),
    extra: compact({
      turnover_pct: doc.pct("PreviousYearPercentageOfTurnoverOfUnitOrDivisionOrSubsidiaryOfTheListedEntity") || doc.pct("PreviousYearPercentageOfTurnoverOfSaleOrDisposalUnitOrDivisionOrSubsidiaryOfTheListedEntity") || null,
      // Often a paragraph about the buyer; only a plain company name is taken.
      buyer: buyer && buyer.length <= 90 && ORGANISATION.test(buyer) ? partyName(buyer) : null,
    }),
  };
}

function merger(doc: Doc): Parts {
  const names = doc.all("NameOfTheAmalgamatedEntity").map((n) => partyName(n)).map((n) => n && nameCase(n));
  const roles = doc.all("TypeOfAmalgamatedEntity");
  const by = (role: RegExp) => names.filter((n, i): n is string => n !== null && role.test(roles[i] ?? ""));
  const from = by(/transferor|demerged/i), into = by(/transferee|resulting/i);
  const others = names.filter((n): n is string => n !== null && !sameCompany(n, doc.one("NameOfTheCompany")));
  const joined = (list: string[]) => clip(list.join(", "), 160);
  return {
    party: others.length > 0 ? joined(others) : null,
    title: from.length > 0 && into.length > 0 ? `${joined(from)} ${from.length > 1 ? "merge" : "merges"} into ${joined(into)}` : null,
    detail: short(doc.one("RationaleForAmalgamationOrMerger", "RationaleForDemerger"), DETAIL_MAX),
    extra: compact({ ratio: short(doc.one("ShareExchangeRatioForAmalgamationOrMerger"), 60) }),
  };
}

const AGREEMENT_TITLES: [RegExp, string][] = [[/joint venture/i, "Joint venture agreement"], [/arrangements? for strategic/i, "Tie-up"]];

function agreement(doc: Doc, type: string): Parts | null {
  const named = doc.one("DetailsOfOtherTypeOfAnnouncement", "TypeOfExecutionOfAgreement", "TypeOfArrangement");
  const what = named && !/^others?$|^agreement$/i.test(named) ? short(named, 120) : null;
  if (what && FINANCE.test(what)) return null;
  const own = doc.one("NameOfTheCompany");
  const names = [...doc.all("NameOfPartiesOrCounterPartiesOfTheAgreement"), ...doc.all("NameOfEntitiesWithWhomAgreementOrJointVentureIsSigned")]
    .map((n) => partyName(n)).filter((n): n is string => n !== null && !sameCompany(n, own) && !/^shareholders? of\b/i.test(n));
  const where = doc.one("WhetherArrangementIsDomesticOrInternational");
  return {
    party: names.length > 0 ? clip([...new Set(names)].join(", "), 200) : null,
    abroad: where ? /international/i.test(where) : null,
    amount: rupees(null, doc.one("DetailsOfConsiderationPaidOrReceivedInAgreementOrJointVenture")),
    title: AGREEMENT_TITLES.find(([p]) => p.test(type))?.[1] ?? (what && sentence(what)) ?? "Agreement",
    detail: short(doc.one("ScopeOfBusinessOperationOfAgreementOrJointVenture", "DetailsOfExecutionOfAgreement", "PurposeOfEnteringIntoTheAgreement", "DetailsOfReasonAndImpactForOtherStageOfTheAgreement"), DETAIL_MAX),
  };
}

function growing(doc: Doc, kind: EventKind): Parts {
  switch (kind) {
    case "capacity": return {
      title: short(doc.one("ProposedCapacityAdditionInProjectOrPlant"), TITLE_MAX),
      amount: rupees(doc.num("InvestmentRequiredForProposedCapacityAddition"), null),
      detail: short(doc.one("RationaleForCapacityAddition"), DETAIL_MAX), timeline: timeText(doc.one("PeriodWithinWhichCapacityIsToBeAdded")),
      extra: compact({
        capacity_now: short(doc.one("ExistingCapacityOfProjectOrPlant"), 160), utilisation: short(doc.one("ExistingCapacityUtilizationByProjectOrPlant"), 120),
        funding: short(doc.one("ModeOfFinancingForCapacityAddition"), 80),
      }),
    };
    case "started": return { party: short(doc.one("NameOfUnitOrDivisionOfTheCompany"), 160), title: short(doc.one("DetailsOfCommencement", "DetailsOfPostponement"), TITLE_MAX) };
    case "new_business": return {
      title: short(doc.one("IndustryOrAreaAndDetailsOfNewLineOfBusiness"), TITLE_MAX), detail: short(doc.one("ExpectedBenefitsFromNewLineOfBusiness"), DETAIL_MAX),
      amount: rupees(doc.num("EstimatedAmountToBeInvestedInNewLineOfBusiness"), null),
    };
    case "launch": return { party: short(doc.one("NameOfProductLaunched"), 160), title: short(doc.one("CategoryOfProductLaunched"), TITLE_MAX), country: short(doc.one("NameOfCountriesWhereProductIsLaunched"), 80) };
    case "licence": return {
      party: partyName(doc.one("NameOfRegulatoryOrLicensingAuthority")), title: short(doc.one("BriefDetailsOfApprovalOrLicenseObtainedOrWithdrawnOrSurrendered"), 500),
      extra: compact({ stage: short(doc.one("StageOfDisclosureOfKeyLicenseOrRegulatoryApproval"), 40) }),
    };
    case "closure": return {
      party: short(doc.one("DetailsOfUnitOrDivisionOrSubsidiaryOfTheListedEntity", "NameOfUnitOrDivisionOrSubsidiaryOfTheListedEntity"), 160), title: short(doc.one("ReasonForClosureOfOperations"), 400),
      extra: compact({ turnover_pct: doc.pct("PreviousYearPercentageOfTurnoverOfUnitOrDivisionOrSubsidiaryOfTheListedEntity") || null }),
    };
    default: {
      const insured = doc.one("WhetherLossOrDamageCoveredByInsurance");
      return {
        party: short(doc.one("DetailsOfFactoryOrUnitAffectedByDisruption"), 160), title: short(doc.one("TypeOfDisruption"), 80), detail: short(doc.one("ExpectedQuantumOfLossOrDamageCaused"), DETAIL_MAX),
        extra: compact({ insured: insured === null ? null : insured === "true" }),
      };
    }
  }
}

/** News on an earlier event. Its "amount completed" is often a placeholder (100000), so no amount is taken. */
function follow(doc: Doc): Parts {
  const reason = said(doc.one("ReasonForUpdate"));
  const news = short(doc.one("OtherUpdates", "ReasonForCancellation", "ReasonForDelay", "BriefDetailsOfTransactionModification"), DETAIL_MAX);
  const before = short(doc.one("BriefDetailsOfInitialAnnouncement"), DETAIL_MAX);
  const title = reason && !/^others?$/i.test(reason) ? reason.charAt(0).toUpperCase() + reason.slice(1).toLowerCase() : "Update";
  return { title, detail: news ?? before, party: null };
}

function partsOf(kind: EventKind, type: string, doc: Doc): Parts | null {
  switch (kind) {
    case "order": return order(doc, false);
    case "order_given": return order(doc, true);
    case "order_changed": return {
      party: partyName(doc.one("NameOfTheEntityAwardingTheOrdersOrContracts")), title: short(doc.one("NatureOfOrdersOrContracts"), TITLE_MAX),
      detail: short(doc.one("DetailsOfAmendmentOrReasonsForTerminationsAndImpactOfTheOrdersOrContracts"), DETAIL_MAX),
    };
    case "acquisition": return acquisition(doc);
    case "new_company": return newCompany(doc);
    case "sale": return sale(doc);
    case "merger": return merger(doc);
    case "restructuring": return { party: partyName(doc.one("NameOfRestructuringEntity")), detail: short(doc.one("DetailsAndReasonsForOtherRestructuring"), DETAIL_MAX) };
    case "agreement": return agreement(doc, type);
    default: return growing(doc, kind);
  }
}

/** The older update form does not say what it updates; its summary of the first announcement does. */
function olderUpdate(doc: Doc): string | null {
  const before = /^update$/i.test(doc.one("TypeOfAnnouncementPertainingToRegulation30Restructuring") ?? "") ? doc.one("BriefDetailsOfInitialAnnouncement") : null;
  if (!before) return null;
  if (/amalgamation|merger|scheme of/i.test(before)) return "Amalgamation";
  return /\b(?:sale|sell|divest|disposal|transfer of)\b/i.test(before) && !/acqui/i.test(before) ? "Sale or disposal" : "Acquisition";
}

export function parseCompanyEvent(xml: string): CompanyEvent | null {
  const doc = reader(xml);
  const updated = doc.one("UpdateForTheEvent") ?? olderUpdate(doc);
  const type = doc.one("SubTypeOfEventAsPerRegulation30ParaBOfPartAOfScheduleIII", "TypeOfEventAsPerRegulation30ParaBOfPartAOfScheduleIII",
    "TypeOfEventOfAnnouncementPertainingToRegulation30Restructuring", "EventOfAnnouncementPertainingToRegulation30Restructuring", "TypeOfEvent") ?? updated ?? doc.one("TypeOfAgreement");
  const kind = kindOf(type);
  const parts = kind && type ? (updated ? follow(doc) : partsOf(kind, type, doc)) : null;
  if (!kind || !parts) return null;
  const date = toDate(doc.one("DateOfCommencement", "DateOfClosureOfOperations", "DateOfProductLaunch", "DateOfTransactionCompleted", "DateOfTerminationOrAmendmentOfTheOrdersOrContracts"))
    ?? toDate(doc.one("DateOfOccurrenceOfEventOrInformation", "DateOfOccurrenceOfEvent", "DateOfEventOfAnnouncementPertainingToRegulation30Restructuring", "DateOfBoardMeeting", "DateOnWhichAgreementWasEntered"));
  const found: CompanyEvent = {
    kind, date, update: updated !== null, party: null, party_symbol: null, country: null, abroad: null, amount: null, pct: null, title: null, detail: null, timeline: null, extra: {}, ...parts,
  };
  // A form with nothing in it but its type tells a reader nothing.
  return found.party || found.title || found.detail || found.amount ? found : null;
}
