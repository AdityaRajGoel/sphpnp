/**
 * The yearly sustainability report (SEBI's BRSR format): people, reach, products, energy,
 * emissions, water and waste, for this year and the last.
 *
 * Companies file in whatever unit they like (megajoules or gigajoules, tonnes or kilos), so
 * every figure is converted through its unit, and dropped when the unit is not one listed here.
 */
import { BUSINESS_FACTS, parseBusiness, type Business } from "./filing-business.ts";
import { clip, factGroups, readFacts, round, rowsOf, toDate, toNumber, toPercent, type Fact } from "./xbrl-facts.ts";

export type SustainabilityYear = {
  energy_gj: number | null;
  renewable_pct: number | null;
  /** Greenhouse gas, tonnes of CO2 equivalent. */
  scope1_t: number | null;
  scope2_t: number | null;
  scope3_t: number | null;
  water_kl: number | null;
  waste_t: number | null;
  attrition_pct: number | null;
  worker_attrition_pct: number | null;
  women_wages_pct: number | null;
  harassment_complaints: number | null;
  data_breaches: number | null;
  board_women_pct: number | null;
};
export type Sustainability = {
  year_end: string | null;
  boundary: string | null;
  current: SustainabilityYear;
  previous: SustainabilityYear;
  people: { employees: number | null; employees_women: number | null; permanent: number | null; workers: number | null; workers_women: number | null };
  reach: {
    countries: number | null; states: number | null; exports_pct: number | null;
    plants_india: number | null; offices_india: number | null; plants_abroad: number | null; offices_abroad: number | null;
  };
  products: { name: string; pct: number | null }[];
  /** The business, its customers, its buying and the companies it holds. Rows stored before 29 Dec 2026 lack it. */
  business?: Business;
};

const JOULES_TO_GJ: Record<string, number> = { joule: 1e-9, kilojoule: 1e-6, megajoule: 1e-3, gigajoule: 1, terajoule: 1e3, petajoule: 1e6, kwh: 0.0036, kilowatthour: 0.0036, mwh: 3.6, megawatthour: 3.6 };
// "MtCO2e" is typed for metric tonnes: companies filing it report tens of tonnes, not megatonnes.
const TO_TONNES_CO2: Record<string, number> = { tco2e: 1, mtco2e: 1, tco2: 1, tonne: 1, metrictonne: 1, kgco2e: 1e-3, ktco2e: 1e3 };
const TO_KILOLITRES: Record<string, number> = { kiloliter: 1, kilolitre: 1, cubicmeter: 1, cubicmetre: 1, liter: 1e-3, litre: 1e-3, megaliter: 1e3, megalitre: 1e3 };
const TO_TONNES: Record<string, number> = { tonne: 1, metrictonne: 1, ton: 1, mt: 1, kilogram: 1e-3, kg: 1e-3 };

const WANTED = /^(DateOfEndOfFinancialYear|ReportingBoundary|TotalScope[123]Emissions|TotalEnergyConsumedFrom\w*Sources|TotalVolumeOfWaterConsumption|TotalWasteGenerated|TurnoverRate|PercentageOfGrossWagesPaidToFemaleToTotalWagesPaid|TotalComplaintsReportedUnderSexualHarassmentOfWomenAtWorkplace|NumberOfInstancesOfDataBreachesAlongWithImpact|PercentageOfFemaleBoardOfDirectors|NumberOfEmployeesOrWorkersIncludingDifferentlyAbled|NumberOfLocations|NumberOf(States|Countries)WhereMarketServedByTheEntity|PercentageOfContributionOfExportsInTheTotalTurnoverOfTheEntity|ProductOrServiceSoldByTheEntity|PercentageOfTotalTurnoverForProductOrServiceSold)$/;

type Read = (name: string, context: string) => Fact | undefined;

function year(read: Read, main: "DCYMain" | "DPYMain", suffix: "CY" | "PY", hasWorkers: boolean): SustainabilityYear {
  const plain = (name: string) => toNumber(read(name, main)?.value);
  const percent = (name: string) => toPercent(plain(name));
  const measured = (name: string, units: Record<string, number>, digits = 2) => {
    const fact = read(name, main);
    const value = toNumber(fact?.value);
    const factor = units[(fact?.unit ?? "").toLowerCase().replace(/[^a-z0-9]/g, "").replace(/s$/, "")];
    return value === null || factor === undefined ? null : round(value * factor, digits);
  };
  // Turnover can pass 100% a year in retail and services; past 10 it was typed as a percentage.
  const turnover = (group: string) => {
    const rate = toNumber(read("TurnoverRate", `D_Gender_${group}_TableB_TurnOverRate_${suffix}`)?.value);
    return rate === null || rate < 0 ? null : round(rate <= 10 ? rate * 100 : rate, 1);
  };
  const energy = measured("TotalEnergyConsumedFromRenewableAndNonRenewableSources", JOULES_TO_GJ);
  const renewable = measured("TotalEnergyConsumedFromRenewableSources", JOULES_TO_GJ);
  return {
    energy_gj: energy,
    renewable_pct: energy && renewable !== null && renewable <= energy ? round((renewable / energy) * 100, 2) : null,
    scope1_t: measured("TotalScope1Emissions", TO_TONNES_CO2),
    scope2_t: measured("TotalScope2Emissions", TO_TONNES_CO2),
    scope3_t: measured("TotalScope3Emissions", TO_TONNES_CO2),
    water_kl: measured("TotalVolumeOfWaterConsumption", TO_KILOLITRES),
    waste_t: measured("TotalWasteGenerated", TO_TONNES),
    attrition_pct: turnover("PermanentEmployees"),
    worker_attrition_pct: hasWorkers ? turnover("PermanentWorkers") : null,
    women_wages_pct: percent("PercentageOfGrossWagesPaidToFemaleToTotalWagesPaid"),
    harassment_complaints: plain("TotalComplaintsReportedUnderSexualHarassmentOfWomenAtWorkplace"),
    data_breaches: plain("NumberOfInstancesOfDataBreachesAlongWithImpact"),
    board_women_pct: percent("PercentageOfFemaleBoardOfDirectors"),
  };
}

export function parseSustainability(xml: string): Sustainability | null {
  const facts = readFacts(xml, (name) => WANTED.test(name) || BUSINESS_FACTS.has(name));
  const index = new Map(facts.map((f) => [`${f.name}|${f.context}`, f]));
  const read: Read = (name, context) => index.get(`${name}|${context}`);
  const main = (name: string) => toNumber(read(name, "DCYMain")?.value);
  const heads = (who: string) => toNumber(read("NumberOfEmployeesOrWorkersIncludingDifferentlyAbled", `D_${who}_TableA`)?.value);
  const places = (kind: string) => toNumber(read("NumberOfLocations", `D_${kind}`)?.value);
  if (facts.length === 0) return null;

  // Offices with no workers file a worker turnover of 0, which would read as "nobody left".
  const hasWorkers = Boolean(heads("Gender_Workers"));
  const boundary = facts.find((f) => f.name === "ReportingBoundary")?.value;
  return {
    year_end: toDate(facts.find((f) => f.name === "DateOfEndOfFinancialYear")?.value),
    boundary: boundary ? clip(boundary, 80) : null,
    current: year(read, "DCYMain", "CY", hasWorkers),
    previous: year(read, "DPYMain", "PY", hasWorkers),
    people: {
      employees: heads("Gender_Employees"), employees_women: heads("Female_Employees"), permanent: heads("Gender_PermanentEmployees"),
      workers: heads("Gender_Workers"), workers_women: heads("Female_Workers"),
    },
    reach: {
      countries: main("NumberOfCountriesWhereMarketServedByTheEntity"),
      states: main("NumberOfStatesWhereMarketServedByTheEntity"),
      exports_pct: toPercent(main("PercentageOfContributionOfExportsInTheTotalTurnoverOfTheEntity")),
      plants_india: places("Plant_National"), offices_india: places("Office_National"),
      plants_abroad: places("Plant_International"), offices_abroad: places("Office_International"),
    },
    products: rowsOf(factGroups(facts), "ProductServiceSold").slice(0, 10).flatMap((row) => {
      const name = row.get("ProductOrServiceSoldByTheEntity");
      return name ? [{ name: clip(name, 140), pct: toPercent(toNumber(row.get("PercentageOfTotalTurnoverForProductOrServiceSold"))) }] : [];
    }),
    business: parseBusiness(xml, facts),
  };
}
