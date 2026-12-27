-- What each IPO's prospectus says about the company: registration number, auditors, board, and
-- how many legal cases it discloses. Names and designations only: no director numbers, addresses
-- or birth dates are read. Written by sync-ipo-prospectus from .github/workflows/ipo-prospectus.yml.
create table if not exists ipo_company_facts (
  ipo_slug      text primary key,
  cin           text,
  auditors      jsonb not null default '[]',
  -- [{ "name", "designation" }], in the prospectus's order.
  directors     jsonb not null default '[]',
  -- ProspectusCases[] in _shared/prospectus-cases.ts.
  cases         jsonb not null default '[]',
  document_kind text not null check (document_kind in ('prospectus', 'rhp', 'drhp')),
  document_url  text not null,
  document_date date,
  -- The newest document tried. It differs from document_url when a later one read less completely.
  tried_url     text not null,
  read_at       timestamptz not null default now()
);

alter table ipo_company_facts enable row level security;
drop policy if exists "Public can view IPO company facts" on ipo_company_facts;
create policy "Public can view IPO company facts" on ipo_company_facts for select using (true);
revoke all on ipo_company_facts from anon, authenticated;
grant select on ipo_company_facts to anon, authenticated;
