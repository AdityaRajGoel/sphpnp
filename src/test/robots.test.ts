import { describe, expect, it } from "vitest";
import { mayRead } from "../../supabase/functions/_shared/robots";

const FILE = "User-agent: SomeBot\nDisallow: /\n\nUser-agent: *\nDisallow: /private/ # not here\nAllow: /private/reports/\nDisallow: /*.zip$\nDisallow:\n";
describe("a site's robots file", () => {
  it.each([["/investors/", true], ["/private/a", false], ["/private/reports/2026.pdf", true], ["/a/b.zip", false], ["/a/b.zip?x=1", true]])("%s: %s", (path, allowed) => {
    expect(mayRead(FILE, `https://www.sample.example${path}`)).toBe(allowed);
  });
  it("lets everything be read without one, and nothing when it closes the site", () => {
    expect(mayRead("", "https://www.sample.example/a")).toBe(true);
    expect(mayRead("User-agent: Other\nUser-agent: *\nDisallow: /", "https://www.sample.example/a")).toBe(false);
  });
});
