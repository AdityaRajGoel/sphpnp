// Turns the locally fetched profiles.jsonl into one SQL file. It does NOT run it anywhere.
//   node scripts/import-unlisted-profiles.mjs [in.jsonl] [out.sql]
import { readFileSync, writeFileSync } from "node:fs";
import { upsertStatement } from "./lib/unlisted-sql.mjs";

const DIR = "/Users/adityarajgoel/Documents/Repo/Website/sphpnp-logo-staging/unlisted-a";
const input = process.argv[2] ?? `${DIR}/profiles.jsonl`;
const output = process.argv[3] ?? `${DIR}/import.sql`;

const byUrl = new Map();
for (const line of readFileSync(input, "utf8").split("\n")) {
  if (!line.trim()) continue;
  const row = JSON.parse(line);
  byUrl.set(row.page_url, row); // a later line for the same page wins
}
const body = [...byUrl.values()].map(upsertStatement).join("\n");
writeFileSync(output, `BEGIN;\n${body}\nCOMMIT;\n`);
console.log(`wrote ${byUrl.size} statements to ${output}`);
