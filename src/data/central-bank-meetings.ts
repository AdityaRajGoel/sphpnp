/**
 * Days in 2027 on which big central banks announce their interest rate decision (the second day of a
 * two-day meeting), each read from the bank's own schedule page on the day in `read`.
 * NEEDS A YEARLY UPDATE: the list ends in December 2027. RBI's dates live in lib/economy-calendar.
 */
export type Meeting = { date: string; tentative?: boolean };
export type CentralBank = { bank: string; short: string; slug: string; dates: Meeting[]; source: string; read: string };

const READ = "2026-12-30";
const on = (days: string, tentative = false): Meeting[] => days.split(" ").map((d) => ({ date: `2027-${d}`, ...(tentative && { tentative }) }));

export const CENTRAL_BANKS: CentralBank[] = [
  // The Fed calls each date tentative until the meeting before it confirms it.
  {
    bank: "US Federal Reserve", short: "Fed", slug: "us", read: READ,
    source: "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm",
    dates: on("01-27 03-17 04-28 06-09 07-28 09-15 10-27 11-17", true),
  },
  {
    bank: "European Central Bank", short: "ECB", slug: "europe", read: READ,
    source: "https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html",
    dates: on("02-04 03-18 04-29 06-10 07-22 09-09 10-28 12-16"),
  },
  {
    bank: "Bank of England", short: "BoE", slug: "uk", read: READ,
    source: "https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates",
    dates: on("02-04 03-18 04-29 06-17 07-29 09-16 11-04 12-16"),
  },
  {
    bank: "Bank of Japan", short: "BoJ", slug: "japan", read: READ,
    source: "https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm",
    dates: on("01-22 03-18 04-28 06-11 07-22 09-22 10-29 12-17"),
  },
  {
    bank: "Reserve Bank of Australia", short: "RBA", slug: "australia", read: READ,
    source: "https://www.rba.gov.au/schedules-events/board-meeting-schedules.html",
    dates: on("02-09 03-23 05-04 06-22 08-10 09-28 11-02 12-14"),
  },
  {
    bank: "Bank of Canada", short: "BoC", slug: "canada", read: READ,
    source: "https://www.bankofcanada.ca/core-functions/monetary-policy/key-interest-rate/",
    dates: on("01-27 03-03 04-28 06-02 07-21 09-08 10-27 12-08"),
  },
  {
    bank: "Swiss National Bank", short: "SNB", slug: "switzerland", read: READ,
    source: "https://www.snb.ch/en/services-events/digital-services/event-schedule",
    dates: on("03-18 06-24 09-23 12-16"),
  },
];
