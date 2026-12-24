-- What the public registers say about each unlisted company, for /unlisted-space/:slug,
-- collected by sync-unlisted-registers:
--   lei  Global LEI Index (GLEIF, CC0): legal name, registered office, parent company
--   mca  Ministry of Corporate Affairs company master data (data.gov.in, Government Open
--        Data License - India): capital, status, category
-- Companies only: neither register row holds a person's details.
create table if not exists unlisted_registers (
  -- companyKey(company name): the slug of the company's page.
  match_key  text not null,
  source     text not null check (source in ('lei', 'mca')),
  data       jsonb not null,
  source_url text not null check (source_url like 'https://%'),
  fetched_at timestamptz not null default now(),
  primary key (match_key, source)
);

alter table unlisted_registers enable row level security;

drop policy if exists "Public can view unlisted registers" on unlisted_registers;
create policy "Public can view unlisted registers" on unlisted_registers for select using (true);

revoke all on unlisted_registers from anon, authenticated;
grant select on unlisted_registers to anon, authenticated;
