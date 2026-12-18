-- Company profiles for the unlisted company pages (/unlisted-space/:slug): description,
-- strengths and risks, board, shareholding, reported valuation and statements, read by
-- the sync-unlisted-profiles function from two public company directories. They supply
-- company information only; the site never names them, so where a row came from
-- (page_url, source) is kept out of every public read.
create table if not exists unlisted_profiles (
  page_url     text primary key,
  -- Internal code: "a" or "b". Never shown.
  source       text not null,
  isin         text,
  -- companyKey(company name): the same key the company pages use as their slug.
  name_key     text not null,
  -- Plain text only (unlisted-profile.ts Profile); profile.rank orders sources when merged.
  profile      jsonb not null default '{}'::jsonb,
  -- When the job last tried this page, saved or not: a failing page waits its turn.
  attempted_at timestamptz not null default now(),
  -- When a page last parsed and saved; null while it has never parsed.
  fetched_at   timestamptz
);

create index if not exists unlisted_profiles_isin_idx on unlisted_profiles (isin);
create index if not exists unlisted_profiles_name_key_idx on unlisted_profiles (name_key);

alter table unlisted_profiles enable row level security;

DROP POLICY IF EXISTS "Public can view unlisted profiles" ON unlisted_profiles;
CREATE POLICY "Public can view unlisted profiles" ON unlisted_profiles FOR SELECT USING (true);

-- Column-level: page_url and source are never public.
revoke select on unlisted_profiles from anon, authenticated;
grant select (isin, name_key, profile, fetched_at) on unlisted_profiles to anon, authenticated;
