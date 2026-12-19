import { render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CompanyLogo } from "@/components/CompanyLogo";

type PrerenderWindow = Window & { __PRERENDER__?: boolean };

function renderLogo(symbol: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <CompanyLogo name="Acme Industries" symbol={symbol} />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete (window as PrerenderWindow).__PRERENDER__;
});

describe("CompanyLogo and the logo index", () => {
  it("asks only for files the index lists", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response(JSON.stringify(["ACME"]), { status: 200 }))));
    const listed = renderLogo("ACME");
    await waitFor(() => expect(listed.container.querySelector("img")).not.toBeNull());
    const absent = renderLogo("OTHER");
    await new Promise((r) => setTimeout(r, 50));
    expect(absent.container.querySelector("img")).toBeNull();
  });

  it("tries the file anyway in a browser when the index cannot be read", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response("not found", { status: 404 }))));
    const { container } = renderLogo("ACME");
    await waitFor(() => expect(container.querySelector("img")).not.toBeNull());
  });

  it("never bakes a guessed image into a prerendered page (each would 404 for visitors)", async () => {
    (window as PrerenderWindow).__PRERENDER__ = true;
    const fetchMock = vi.fn(() => Promise.resolve(new Response("not found", { status: 404 })));
    vi.stubGlobal("fetch", fetchMock);
    const { container } = renderLogo("ACME");
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 50));
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain("AI");
  });
});
