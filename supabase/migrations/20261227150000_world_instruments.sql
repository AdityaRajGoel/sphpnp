-- One row for each index, company, commodity, currency, bond and coin with a page under
-- /global-markets/<market>/<slug>: long-run returns and risk, a company's accounts and
-- valuation, and public reports such as futures positions. Written overnight by sync-world,
-- so page views and the site build read this table and not the sources behind it.
create table if not exists world_instruments (
  symbol     text primary key,
  market     text not null,
  -- Null for the Nifty 50, which is here only to be compared with.
  slug       text,
  name       text not null,
  -- LongStats in _shared/world-stats.ts.
  stats      jsonb,
  stats_at   timestamptz,
  -- Company and Facts in _shared/world-company.ts; companies only.
  company    jsonb,
  facts      jsonb,
  -- When the accounts were last asked for, whether or not there were any.
  company_at timestamptz,
  -- {"positions": …, "gas": …} or {"mood": …}, from _shared/world-reports.ts.
  extra      jsonb,
  extra_at   timestamptz,
  unique (market, slug)
);

alter table world_instruments enable row level security;
drop policy if exists "Public can view world instruments" on world_instruments;
create policy "Public can view world instruments" on world_instruments for select using (true);
revoke all on world_instruments from anon, authenticated;
grant select on world_instruments to anon, authenticated;
