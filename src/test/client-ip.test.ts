import { describe, expect, it } from "vitest";
import { clientIp, safeEqual } from "../../supabase/functions/_shared/client-ip";

const req = (xff?: string) => new Request("https://api.example/functions/v1/x", { headers: xff ? { "x-forwarded-for": xff } : {} });

describe("clientIp", () => {
  it("takes the address nginx recorded, ahead of the one Envoy appends", () => {
    expect(clientIp(req("49.36.1.2, 172.18.0.1"))).toBe("49.36.1.2");
  });

  it("ignores anything a visitor forged at the front of the header", () => {
    expect(clientIp(req("203.0.113.7, 49.36.1.2, 172.18.0.1"))).toBe("49.36.1.2");
    expect(clientIp(req("1.1.1.1, 2.2.2.2, 49.36.1.2, 172.18.0.1"))).toBe("49.36.1.2");
  });

  it("falls back to a lone entry, then to a fixed key", () => {
    expect(clientIp(req("49.36.1.2"))).toBe("49.36.1.2");
    expect(clientIp(req())).toBe("unknown");
  });
});

describe("safeEqual", () => {
  it("matches only identical strings", async () => {
    expect(await safeEqual("s3cret-pass", "s3cret-pass")).toBe(true);
    expect(await safeEqual("s3cret-pass", "s3cret-pasS")).toBe(false);
    expect(await safeEqual("short", "s3cret-pass")).toBe(false);
    expect(await safeEqual("", "s3cret-pass")).toBe(false);
  });
});
