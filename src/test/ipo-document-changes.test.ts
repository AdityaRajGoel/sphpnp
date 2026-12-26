import { describe, expect, it } from "vitest";
import { documentChanges, type PipelineFiling } from "@/lib/ipo-pipeline";

const filing = (kind: PipelineFiling["kind"], filed_on: string, url = `https://www.sebi.gov.in/filings/${kind}-${filed_on}.html`): PipelineFiling => ({ kind, detail: kind, filed_on, url, extra_links: [] });

describe("documentChanges", () => {
  it("lists addenda and corrigenda newest first, and leaves the offer documents to their own links", () => {
    const filings = [filing("drhp", "2026-01-01"), filing("addendum", "2026-03-01"), filing("corrigendum", "2026-06-01"), filing("rhp", "2026-07-01")];
    expect(documentChanges({ filings }).map((f) => f.kind)).toEqual(["corrigendum", "addendum"]);
  });
  it("ignores a link that is not SEBI's, and an IPO that never filed there", () => {
    expect(documentChanges({ filings: [filing("addendum", "2026-03-01", "https://example.com/a")] })).toEqual([]);
    expect(documentChanges(null)).toEqual([]);
  });
});
