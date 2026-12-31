import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { approvalsUrl, parseApprovals, parseRecalls, recallsUrl } from "../../supabase/functions/_shared/us-drugs";
import * as drugs from "@/lib/us-drugs";
import UsDrugRecords from "@/components/stock/UsDrugRecords";
import UsDrugsPage from "@/pages/UsDrugsPage";

vi.mock("@/lib/us-drugs", async (actual) => ({ ...(await actual<typeof import("@/lib/us-drugs")>()), loadCompanyDrugs: vi.fn(), loadAllDrugs: vi.fn(), loadNames: vi.fn() }));
vi.mock("@/components/DataPageShell", () => ({ default: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
const show = (node: ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>{node}</MemoryRouter></QueryClientProvider>);

const FROM = "2021-12-31";
const application = (over: object = {}) => ({
  application_number: "ANDA214338", sponsor_name: "LUPIN",
  submissions: [{ submission_type: "SUPPL", submission_status: "AP", submission_status_date: "20260901" }, { submission_type: "ORIG", submission_status: "AP", submission_status_date: "20260728" }],
  products: [
    { brand_name: "SUGAMMADEX SODIUM", dosage_form: "SOLUTION", active_ingredients: [{ name: "SUGAMMADEX SODIUM", strength: "200MG/2ML" }] },
    { brand_name: "SUGAMMADEX SODIUM", dosage_form: "SOLUTION", active_ingredients: [{ name: "SUGAMMADEX SODIUM", strength: "EQ 500MG BASE/5ML (EQ 100MG BASE/ML)" }] },
  ], ...over,
});
const recall = (over: object = {}) => ({
  recall_number: "D-0202-2027", event_id: "100417", recalling_firm: "Lupin Pharmaceuticals Inc.", recall_initiation_date: "20261119", classification: "Class II", status: "Ongoing",
  product_description: "Prazosin Hydrochloride Capsules, USP, 2 mg, a) 100 capsules, NDC 1-2, Rx only, Manufactured by: X", reason_for_recall: "CGMP Deviations", ...over,
});

describe("parseApprovals", () => {
  it("takes the first approval, not a later change to it", () => {
    expect(parseApprovals([application()], "LUPIN", FROM)).toEqual([{
      kind: "approval", ref: "ANDA214338", symbol: "LUPIN", day: "2026-07-28", product: "Sugammadex Sodium", detail: "solution: 200 mg/2 ml; 500 mg/5 ml", firm: "LUPIN", class: "ANDA", event: null, open: false,
    }]);
  });
  it("leaves out old approvals, tentative ones and other companies", () => {
    const old = application({ submissions: [{ submission_type: "ORIG", submission_status: "AP", submission_status_date: "20100101" }] });
    const tentative = application({ submissions: [{ submission_type: "ORIG", submission_status: "TA", submission_status_date: "20260101" }] });
    expect(parseApprovals([old, tentative, application({ sponsor_name: "SUNOVION PHARMS INC" }), application({ submissions: undefined }), null], "LUPIN", FROM)).toEqual([]);
    expect(parseApprovals([application({ sponsor_name: "SUNOVION PHARMS INC" })], "SUNPHARMA", FROM)).toEqual([]);
    expect(parseApprovals([application({ sponsor_name: "CADILA PHARMS LTD" })], "ZYDUSLIFE", FROM)).toEqual([]);
  });
});

describe("parseRecalls", () => {
  it("keeps the product and drops the packing", () => {
    expect(parseRecalls([recall()], "LUPIN", FROM)[0]).toMatchObject({ ref: "D-0202-2027", day: "2026-11-19", product: "Prazosin Hydrochloride Capsules, USP, 2 mg", detail: "CGMP Deviations", class: "Class II", open: true });
  });
  it("names an unnumbered recall by its event and product, once", () => {
    const unnumbered = recall({ recall_number: "N/A" });
    expect(parseRecalls([unnumbered, unnumbered], "LUPIN", FROM).map((r) => r.ref)).toEqual(["100417:Prazosin Hydrochloride Capsules, USP, 2 mg"]);
  });
  it("matches a name whatever its punctuation", () => {
    expect(parseRecalls([recall({ recalling_firm: "Dr. Reddy'S Laboratories" })], "DRREDDY", FROM)).toHaveLength(1);
    expect(parseRecalls([recall({ recalling_firm: "Time-Cap Laboratories, Inc." })], "MARKSANS", FROM)).toHaveLength(1);
  });
});

describe("the requests", () => {
  it("ask by name and by day", () => {
    expect(decodeURIComponent(approvalsUrl("SUNPHARMA", FROM, "2026-12-31"))).toContain("sponsor_name:SUN*PHARM* OR sponsor_name:TARO*");
    expect(decodeURIComponent(recallsUrl("LUPIN", FROM, "2026-12-31"))).toContain("((recalling_firm:lupin*) OR (recalling_firm:novel* AND recalling_firm:lab*)) AND recall_initiation_date:[20211231 TO 20261231]");
  });
});

const row = (over: Partial<drugs.UsDrugRow>): drugs.UsDrugRow => ({ kind: "approval", ref: "ANDA1", symbol: "LUPIN", day: "2026-07-28", product: "Alpha", detail: null, firm: "LUPIN", class: "ANDA", event: null, open: false, ...over });
const rows = [
  row({}), row({ ref: "ANDA2", day: "2025-07-28", product: "Beta" }), row({ ref: "ANDA3", symbol: "CIPLA", product: "Gamma" }),
  row({ kind: "recall", ref: "D-1", event: "7", class: "Class I", product: "Delta 2 mg", detail: "Glass", open: true }), row({ kind: "recall", ref: "D-2", event: "7", class: "Class II", product: "Delta 5 mg" }),
];

describe("counting", () => {
  it("counts products recalled together once, and splits the two years", () => {
    expect(drugs.gather(rows).recalls).toMatchObject([{ product: "Delta 2 mg", others: 1 }]);
    const mixed = [row({ kind: "recall", ref: "D-3", event: "8", class: "Class II" }), row({ kind: "recall", ref: "D-4", event: "8", class: "Class I", open: true })];
    expect(drugs.gather(mixed).recalls).toMatchObject([{ class: "Class I", open: true, others: 1 }]);
    expect(drugs.countByCompany(rows, new Date("2026-12-31T00:00:00Z"))).toEqual([{ symbol: "CIPLA", approvals: 1, before: 0, recalls: 0 }, { symbol: "LUPIN", approvals: 1, before: 1, recalls: 1 }]);
  });
  it("links only to an application number it can read", () => {
    expect(drugs.applicationUrl("ANDA214338")).toContain("ApplNo=214338");
    expect(drugs.applicationUrl("D-0202-2027")).toBeNull();
  });
});

describe("what a visitor sees", () => {
  it("shows a company's approvals and recalls on its stock page", async () => {
    vi.mocked(drugs.loadCompanyDrugs).mockResolvedValue(drugs.gather(rows.filter((r) => r.symbol === "LUPIN")));
    show(<UsDrugRecords symbol="LUPIN" />);
    expect(await screen.findByText("Medicines in the US")).toBeInTheDocument();
    expect(screen.getByText("Delta 2 mg and 1 more")).toBeInTheDocument();
    expect(screen.getByText("Class I, could cause serious harm or death · still open")).toBeInTheDocument();
  });
  it("lists every company on the page", async () => {
    vi.mocked(drugs.loadAllDrugs).mockResolvedValue(rows);
    vi.mocked(drugs.loadNames).mockResolvedValue(new Map([["LUPIN", "Lupin"]]));
    show(<UsDrugsPage />);
    expect((await screen.findAllByRole("link", { name: "Lupin" })).length).toBeGreaterThan(1);
    expect(screen.getAllByRole("link", { name: "CIPLA" })[0]).toHaveAttribute("href", "/stock/CIPLA");
  });
});
