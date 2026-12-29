/** Whether a site's robots.txt lets any visitor read an address (RFC 9309): the longest matching rule wins, and Allow wins a tie. */
type Rule = { allow: boolean; path: string };

function rulesForAll(robots: string): Rule[] {
  const rules: Rule[] = [];
  let agents: string[] = [], reading = false;
  for (const line of robots.split(/\r?\n/)) {
    const [, field, value] = /^\s*([a-z-]+)\s*:\s*([^#]*)/i.exec(line) ?? [];
    if (!field) continue;
    const name = field.toLowerCase(), text = value.trim();
    if (name === "user-agent") {
      agents = reading ? [text] : [...agents, text];
      reading = false;
    } else if (name === "allow" || name === "disallow") {
      reading = true;
      // An empty Disallow forbids nothing.
      if (agents.includes("*") && text) rules.push({ allow: name === "allow", path: text });
    }
  }
  return rules;
}

const matches = (path: string, rule: string): boolean => {
  const ends = rule.endsWith("$");
  const pattern = (ends ? rule.slice(0, -1) : rule).split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp(`^${pattern}${ends ? "$" : ""}`).test(path);
};

export function mayRead(robots: string, url: string): boolean {
  const { pathname, search } = new URL(url);
  const [first] = rulesForAll(robots).filter((r) => matches(pathname + search, r.path)).sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow));
  return first?.allow ?? true;
}
