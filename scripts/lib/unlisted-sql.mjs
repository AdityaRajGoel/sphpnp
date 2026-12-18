// SQL text builders for scripts/import-unlisted-profiles.mjs. Pure.
import { randomBytes } from "node:crypto";

/** A SQL string literal: single quotes doubled, NUL removed. */
export function sqlString(value) {
  return `'${String(value).replace(/\0/g, "").replace(/'/g, "''")}'`;
}

/** Dollar-quoted text with a tag that does not occur in the text. */
export function dollarQuote(text) {
  const body = String(text).replace(/\0/g, "");
  let tag;
  do tag = `q${randomBytes(6).toString("hex")}`; while (body.includes(`$${tag}$`));
  return `$${tag}$${body}$${tag}$`;
}

/** One INSERT ... ON CONFLICT (page_url) DO UPDATE statement for a profile row. */
export function upsertStatement(row) {
  const isin = row.isin ? sqlString(row.isin) : "NULL";
  return (
    "INSERT INTO unlisted_profiles (page_url, source, isin, name_key, profile, attempted_at, fetched_at) VALUES (" +
    `${sqlString(row.page_url)}, ${sqlString(row.source)}, ${isin}, ${sqlString(row.name_key)}, ` +
    `${dollarQuote(JSON.stringify(row.profile))}::jsonb, ${sqlString(row.fetched_at)}, ${sqlString(row.fetched_at)}) ` +
    "ON CONFLICT (page_url) DO UPDATE SET source = EXCLUDED.source, isin = EXCLUDED.isin, name_key = EXCLUDED.name_key, " +
    "profile = EXCLUDED.profile, attempted_at = EXCLUDED.attempted_at, fetched_at = EXCLUDED.fetched_at;"
  );
}
