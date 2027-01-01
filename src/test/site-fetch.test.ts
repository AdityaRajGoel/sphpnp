import { readFileSync } from "node:fs";
import { describe, expect, test, vi } from "vitest";
import { siteFetchFor, siteUrl } from "@/lib/site-fetch";

const API = "https://api.sphpnp.com";
const LIVE = "www.sphpnp.com";
const json = (status = 200) => new Response("[]", { status, headers: { "Content-Type": "application/json" } });
const page = (status: number) => new Response("<html></html>", { status, headers: { "Content-Type": "text/html; charset=UTF-8" } });

describe("the address a data call goes to", () => {
  test("is the site's own on the live site, with the question unchanged", () => {
    expect(siteUrl(`${API}/rest/v1/eq_eod?select=close&symbol=eq.M%26M`, API, LIVE)).toBe("/rest/v1/eq_eod?select=close&symbol=eq.M%26M");
    expect(siteUrl(`${API}/functions/v1/fetch-market`, API, LIVE)).toBe("/functions/v1/fetch-market");
  });

  test("stays the API's own for sign-in, uploads and every other host", () => {
    expect(siteUrl(`${API}/auth/v1/token`, API, LIVE)).toBeNull();
    expect(siteUrl(`${API}/storage/v1/object/banners/a.png`, API, LIVE)).toBeNull();
    expect(siteUrl(`${API}/rest/v1/ipos`, API, "localhost")).toBeNull();
    expect(siteUrl("https://example.com/rest/v1/ipos", API, LIVE)).toBeNull();
    expect(siteUrl(`${API}.example.com/rest/v1/ipos`, API, LIVE)).toBeNull();
  });
});

describe("a data call on the live site", () => {
  const call = `${API}/rest/v1/ipos?select=slug`;

  test("is made once, to the site's own address, with its headers", async () => {
    const send = vi.fn().mockResolvedValue(json());
    await siteFetchFor(API, LIVE, send)(call, { headers: { apikey: "k" } });
    expect(send.mock.calls).toEqual([["/rest/v1/ipos?select=slug", { headers: { apikey: "k" } }]]);
  });

  test.each([403, 404])("goes to the API itself when a web page answers with %i, and so do the calls after it", async (status) => {
    const send = vi.fn().mockResolvedValueOnce(page(status)).mockImplementation(async () => json());
    const get = siteFetchFor(API, LIVE, send);
    expect((await get(call)).status).toBe(200);
    await get(call);
    expect(send.mock.calls.map(([url]) => url)).toEqual(["/rest/v1/ipos?select=slug", call, call]);
  });

  test("is not sent twice when the database itself refuses it, or the server is in trouble", async () => {
    for (const answer of [json(403), json(404), page(502), page(429), page(524)]) {
      const send = vi.fn().mockResolvedValue(answer);
      expect((await siteFetchFor(API, LIVE, send)(call, { method: "POST", body: "{}" })).status).toBe(answer.status);
      expect(send).toHaveBeenCalledTimes(1);
    }
  });

  test("passes the database's own answer on untouched", async () => {
    for (const answer of [json(), json(404), json(500)]) expect(await siteFetchFor(API, LIVE, async () => answer)(call)).toBe(answer);
  });

  test("gives words in place of the web server's page of HTML", async () => {
    for (const [status, words] of [[429, "Too many requests"], [502, "did not answer"]] as const) {
      const { message } = await (await siteFetchFor(API, LIVE, async () => page(status))(call)).json();
      expect(message).toContain(words);
      expect(message).not.toContain("<");
    }
    expect((await (await siteFetchFor(API, "localhost", async () => page(503))(call)).json()).message).toContain("did not answer");
  });

  test("is not sent twice when the connection drops", async () => {
    const send = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(siteFetchFor(API, LIVE, send)(call)).rejects.toThrow("Failed to fetch");
    expect(send).toHaveBeenCalledTimes(1);
  });
});

test("the web server offers the site's data on the site's own address, and Cloudflare may not keep it", () => {
  const conf = readFileSync("infra/vps/nginx/sphpnp-com.conf", "utf8");
  const block = /location ~ \^\/\(rest\|functions\)\/v1\/ \{([\s\S]*?)\n {4}\}/.exec(conf)?.[1] ?? "";
  expect(block).toContain("proxy_pass http://127.0.0.1:8000;");
  expect(block).toContain('add_header Cloudflare-CDN-Cache-Control "no-store" always;');
  expect(block).toContain("limit_req zone=sphpnp_api");
  expect(block).toContain("include /etc/nginx/snippets/sphpnp-headers.conf;");
});
