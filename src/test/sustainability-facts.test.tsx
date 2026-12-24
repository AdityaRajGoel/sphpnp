import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import SustainabilityFacts from "@/components/stock/SustainabilityFacts";
import type { Filed } from "@/lib/filing-facts";
import type { Sustainability, SustainabilityYear } from "../../supabase/functions/_shared/filing-sustainability";

const year = (over: Partial<SustainabilityYear>): SustainabilityYear => ({
  energy_gj: null, renewable_pct: null, scope1_t: null, scope2_t: null, scope3_t: null, water_kl: null, waste_t: null, attrition_pct: null,
  worker_attrition_pct: null, women_wages_pct: null, harassment_complaints: null, data_breaches: null, board_women_pct: null, ...over,
} as SustainabilityYear);

const filing = (current: Partial<SustainabilityYear>, previous: Partial<SustainabilityYear>): Filed<Sustainability> => ({
  period_end: "2026-03-31", basis: null, source_url: null, filed_at: null,
  data: {
    boundary: null, current: year(current), previous: year(previous), products: [],
    people: { employees: 10, employees_women: 5, workers: null, workers_women: null },
    reach: { countries: null, states: null, exports_pct: null, plants_india: null, offices_india: null, plants_abroad: null, offices_abroad: null },
  } as Sustainability,
});

describe("SustainabilityFacts", () => {
  it("leaves out energy, water and waste filed as zero, which means the question was skipped", () => {
    render(<SustainabilityFacts filing={filing({ energy_gj: 0, renewable_pct: 0, water_kl: 0, waste_t: 0, harassment_complaints: 0 }, {})} />);
    for (const label of ["Energy used", "From renewable sources", "Water used", "Waste produced"]) expect(screen.queryByText(label)).toBeNull();
    // A count of complaints can really be none.
    expect(screen.getByText("Sexual-harassment complaints")).toBeInTheDocument();
  });

  it("shows the year before only when it was reported", () => {
    render(<SustainabilityFacts filing={filing({ energy_gj: 500, water_kl: 900 }, { energy_gj: 400, water_kl: 0 })} />);
    expect(screen.getByText("400 GJ the year before")).toBeInTheDocument();
    expect(screen.queryByText(/0 kL the year before/)).toBeNull();
  });
});
