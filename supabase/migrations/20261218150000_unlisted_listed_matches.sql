-- Unlisted companies that have since listed on NSE: the site labels them "Already listed",
-- shows no unlisted price, and links to the stock page. Filled by sync-unlisted-details
-- (match by ISIN where the company's details carry one, else by company name).
create table if not exists unlisted_listed_matches (
  match_key   text primary key,
  symbol      text not null,
  matched_by  text not null check (matched_by in ('isin', 'name')),
  checked_at  timestamptz not null default now()
);

alter table unlisted_listed_matches enable row level security;

DROP POLICY IF EXISTS "Public can view unlisted listed matches" ON unlisted_listed_matches;
create policy "Public can view unlisted listed matches"
  on unlisted_listed_matches for select
  using (true);
