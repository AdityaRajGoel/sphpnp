/**
 * The quarterly governance filing: board, committees, meetings, investor complaints, fines
 * and unlisted companies bought.
 *
 * The filing also carries each director's PAN and date of birth. Neither is ever read: the
 * fields used are the ones named in this file.
 */
import { clip, factGroups, readFacts, rowsOf, toDate, toNumber, toPercent } from "./xbrl-facts.ts";

export type Director = {
  name: string;
  /** MCA director number: links one person's seats on several boards. */
  din: string | null;
  category: "Executive" | "Independent" | "Non-executive" | null;
  roles: string[];
  appointed: string | null;
  reappointed: string | null;
  /** Seats on listed companies' boards, this one included. */
  listed_boards: number | null;
};
export type Committee = { name: string; members: { name: string; chair: boolean }[] };
export type BoardMeeting = { date: string; present: number | null; total: number | null };
export type Complaints = { opening: number | null; received: number | null; resolved: number | null; pending: number | null };
export type Penalty = { authority: string; date: string | null; action: string; reason: string | null; impact: string | null };
export type Acquisition = { company: string; date: string | null; pct: number | null };
export type Governance = {
  directors: Director[];
  committees: Committee[];
  board_meetings: BoardMeeting[];
  complaints: Complaints | null;
  cyber_incidents: number | null;
  penalties: Penalty[];
  acquisitions: Acquisition[];
};

const TEXT_MAX = 400;
const MAX_ROWS = 20;
const WANTED = new Set([
  "NameOftheDirector", "DirectorIdentificationNumberOfDirector", "PositionOfDirectorInBoardOne", "PositionOfDirectorInBoardTwo", "PositionOfDirectorInBoardThree",
  "CurrentStatusDirector", "DateOfAppointmentOfDirector", "DateOfReappointmentOfDirector", "NumberOfDirectorshipInListedEntitiesIncludingThisListedEntity",
  "NameOfCommittee", "NameOfOtherCommittee", "NameOfCommitteeMembers", "PositionOfDirectorInCommitteeTwo", "DateOfCessationOfDirectorInCommittee",
  "DatesOfMeetingInThePreviousQuarter", "DatesOfMeetingIfAnyInTheRelevantQuarter", "TotalNumberOfDirectorsAsOnDateOfTheMeeting", "NumberOfDirectorsPresentInMeetingOfBoardOfDirectors",
  "NoOfInvestorComplaints", "NoOfInvestorComplaintsReceivedDuringThePeriod", "NoOfInvestorComplaintsDisposedOffDuringThePeriod",
  "NumberOfCyberSecurityIncidenceOrBreachesOrLossOfDataEventOccurredDuringTheQuarter",
  "WhetherAsPerSubRegulation2baOfRegulation27OfSEBILODRThereHasBeenCyberSecurityIncidentsDuringTheQuarter",
  "NameOfTheAuthority", "NatureAndDetailsOfTheActionTakenOrOrderPassed", "DetailsOfTheViolationOrContraventionCommittedOrAllegedToBeCommitted",
  "DateOfReceiptOfDirectionOrOrderIncludingAnyAdInterimOrInterimOrdersOrAnyOtherCommunicationFromTheAuthority",
  "ImpactOnFinancialOrOperationOrOtherActivitiesOfTheListedEntityQuantifiableInMonetaryTermsToTheExtentPossible",
  "NameOfTheUnlistedCompanyInWhichSharesOrVotingRightsHaveBeenAcquired", "DateOfAcquisition", "PercentageOfSharesOrVotingRightsAcquiredDuringTheQuarter",
]);

type Row = Map<string, string>;

function category(position: string | undefined): Director["category"] {
  if (!position) return null;
  // "Non-Executive - Non Independent Director" also contains "Independent".
  if (/non[\s-]*independent/i.test(position)) return "Non-executive";
  if (/independent/i.test(position)) return "Independent";
  if (/non[\s-]*executive/i.test(position)) return "Non-executive";
  return /executive/i.test(position) ? "Executive" : null;
}

function roles(row: Row): string[] {
  return [row.get("PositionOfDirectorInBoardTwo"), row.get("PositionOfDirectorInBoardThree")].flatMap((r) => {
    if (!r || /not applicable/i.test(r)) return [];
    if (/chair/i.test(r)) return ["Chairperson"];
    if (/^md\b|managing/i.test(r)) return ["Managing Director"];
    if (/^ceo\b|chief executive/i.test(r)) return ["CEO"];
    return [r];
  });
}

function director(row: Row): Director[] {
  const name = row.get("NameOftheDirector");
  const status = row.get("CurrentStatusDirector");
  if (!name || (status && !/^active/i.test(status))) return [];
  const din = row.get("DirectorIdentificationNumberOfDirector")?.replace(/\D/g, "").padStart(8, "0");
  return [{
    name,
    din: din && /^\d{8}$/.test(din) && din !== "00000000" ? din : null,
    category: category(row.get("PositionOfDirectorInBoardOne")),
    roles: [...new Set(roles(row))],
    appointed: toDate(row.get("DateOfAppointmentOfDirector")),
    reappointed: toDate(row.get("DateOfReappointmentOfDirector")),
    listed_boards: toNumber(row.get("NumberOfDirectorshipInListedEntitiesIncludingThisListedEntity")),
  }];
}

function committees(rows: Row[]): Committee[] {
  const byName = new Map<string, Committee["members"]>();
  for (const row of rows) {
    const filed = row.get("NameOfCommittee");
    // Committees outside the standard five are all filed as "Other Committee", with the name beside it.
    const name = filed && /^other/i.test(filed) ? row.get("NameOfOtherCommittee") ?? filed : filed;
    const member = row.get("NameOfCommitteeMembers");
    const members = name ? byName.get(name) ?? [] : [];
    if (!name || !member || toDate(row.get("DateOfCessationOfDirectorInCommittee")) || members.some((m) => m.name === member)) continue;
    byName.set(name, [...members, { name: member, chair: /chair/i.test(row.get("PositionOfDirectorInCommitteeTwo") ?? "") }]);
  }
  return [...byName].map(([name, members]) => ({ name, members: [...members].sort((a, b) => Number(b.chair) - Number(a.chair)) }));
}

function cyberIncidents(main: Row): number | null {
  const count = toNumber(main.get("NumberOfCyberSecurityIncidenceOrBreachesOrLossOfDataEventOccurredDuringTheQuarter"));
  if (count !== null) return count;
  const any = main.get("WhetherAsPerSubRegulation2baOfRegulation27OfSEBILODRThereHasBeenCyberSecurityIncidentsDuringTheQuarter");
  return any === "false" ? 0 : null;
}

export function parseGovernance(xml: string): Governance | null {
  const groups = factGroups(readFacts(xml, (name) => WANTED.has(name)));
  // Whole-filing facts sit in MainD (the period) and MainI (its last day).
  const main: Row = new Map([...(groups.get("MainI") ?? []), ...(groups.get("MainD") ?? [])]);
  const directors = rowsOf(groups, "CompBOD").flatMap(director);
  if (directors.length === 0) return null;

  const opening = toNumber(groups.get("PY_I")?.get("NoOfInvestorComplaints"));
  const received = toNumber(main.get("NoOfInvestorComplaintsReceivedDuringThePeriod"));
  const resolved = toNumber(main.get("NoOfInvestorComplaintsDisposedOffDuringThePeriod"));
  // The filed "during the period" balance leaves out the opening one (TCS: 18 in, 24 closed,
  // "-6"), so what is still open is worked out from the three counts.
  const pending = opening === null || received === null || resolved === null ? null : opening + received - resolved;
  const complaints: Complaints = { opening, received, resolved, pending: pending !== null && pending >= 0 ? pending : null };
  return {
    directors,
    committees: committees(rowsOf(groups, "CompComit")),
    board_meetings: rowsOf(groups, "MeetingBOD").flatMap((row) => {
      const date = toDate(row.get("DatesOfMeetingIfAnyInTheRelevantQuarter")) ?? toDate(row.get("DatesOfMeetingInThePreviousQuarter"));
      return date ? [{ date, present: toNumber(row.get("NumberOfDirectorsPresentInMeetingOfBoardOfDirectors")), total: toNumber(row.get("TotalNumberOfDirectorsAsOnDateOfTheMeeting")) }] : [];
    }).sort((a, b) => b.date.localeCompare(a.date)),
    complaints: received === null ? null : complaints,
    cyber_incidents: cyberIncidents(main),
    penalties: rowsOf(groups, "ImpositionOfFineOrPenalty").slice(0, MAX_ROWS).flatMap((row) => {
      const authority = row.get("NameOfTheAuthority");
      const action = row.get("NatureAndDetailsOfTheActionTakenOrOrderPassed");
      const reason = row.get("DetailsOfTheViolationOrContraventionCommittedOrAllegedToBeCommitted");
      const impact = row.get("ImpactOnFinancialOrOperationOrOtherActivitiesOfTheListedEntityQuantifiableInMonetaryTermsToTheExtentPossible");
      if (!authority || !action) return [];
      return [{
        authority: clip(authority, 120), action: clip(action, TEXT_MAX),
        date: toDate(row.get("DateOfReceiptOfDirectionOrOrderIncludingAnyAdInterimOrInterimOrdersOrAnyOtherCommunicationFromTheAuthority")),
        reason: reason ? clip(reason, TEXT_MAX) : null, impact: impact ? clip(impact, TEXT_MAX) : null,
      }];
    }),
    acquisitions: rowsOf(groups, "AcquisitionShares").slice(0, MAX_ROWS).flatMap((row) => {
      const company = row.get("NameOfTheUnlistedCompanyInWhichSharesOrVotingRightsHaveBeenAcquired");
      return company ? [{ company, date: toDate(row.get("DateOfAcquisition")), pct: toPercent(toNumber(row.get("PercentageOfSharesOrVotingRightsAcquiredDuringTheQuarter"))) }] : [];
    }),
  };
}
