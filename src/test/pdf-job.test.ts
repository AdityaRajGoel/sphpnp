import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { postTo } from "../../scripts/lib/pdf-job.mts";

let server: Server | undefined;
afterEach(() => new Promise<void>((done) => { if (server) server.close(() => done()); else done(); server = undefined; }));

/** A server that hangs up on the first requests and answers the rest with a status. */
async function serve(hangUps: number, status = 200): Promise<{ url: string; asked: () => number }> {
  let asked = 0;
  server = createServer((req, res) => {
    asked += 1;
    if (asked <= hangUps) { req.socket.destroy(); return; }
    res.writeHead(status, { "Content-Type": "application/json", Connection: "close" }).end('{"ok":true}');
  });
  await new Promise<void>((ready) => server!.listen(0, "127.0.0.1", ready));
  return { url: `http://127.0.0.1:${(server!.address() as AddressInfo).port}/sync`, asked: () => asked };
}

describe("sending what was read", () => {
  it("sends again when the connection was closed while a document was being read", async () => {
    const { url, asked } = await serve(1);
    await expect(postTo(url, {})).resolves.toEqual({ ok: true });
    expect(asked()).toBe(2);
  });
  it("gives up when the second try is cut off too", async () => {
    const { url, asked } = await serve(5);
    await expect(postTo(url, {})).rejects.toThrow("fetch failed");
    expect(asked()).toBe(2);
  });
  it("does not repeat what the site refused", async () => {
    const { url, asked } = await serve(0, 500);
    await expect(postTo(url, {})).rejects.toThrow("HTTP 500");
    expect(asked()).toBe(1);
  });
});
