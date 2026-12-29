import { describe, expect, it, vi } from "vitest";
import { askAgain } from "../../supabase/functions/_shared/ask-again";

const answer = (status: number) => new Response("{}", { status });

describe("asking a source that stalls now and then", () => {
  it("asks again after a stalled connection or a server error, each time with its own limit", async () => {
    const get = vi.fn().mockRejectedValueOnce(new Error("timed out")).mockResolvedValueOnce(answer(200));
    expect((await askAgain("https://x.test/a", {}, [5, 10], get)).status).toBe(200);
    expect(get).toHaveBeenCalledTimes(2);
    const failing = vi.fn().mockResolvedValueOnce(answer(503)).mockResolvedValueOnce(answer(200));
    expect((await askAgain("https://x.test/a", {}, [5, 10], failing)).status).toBe(200);
  });
  it("takes a refusal as the answer, and gives up after the last limit", async () => {
    const refused = vi.fn().mockResolvedValue(answer(404));
    expect((await askAgain("https://x.test/a", {}, [5, 10], refused)).status).toBe(404);
    expect(refused).toHaveBeenCalledTimes(1);
    await expect(askAgain("https://x.test/a", {}, [5, 10], vi.fn().mockRejectedValue(new Error("timed out")))).rejects.toThrow("timed out");
    expect((await askAgain("https://x.test/a", {}, [5, 10], vi.fn().mockImplementation(async () => answer(502)))).status).toBe(502);
  });
});
