-- US drug approvals and recalls of Indian listed companies, five years of them, from openFDA (public domain).
-- One row an application approved or a product recalled. Written by sync-us-drugs.
create table if not exists us_drug_records (
  kind       text not null check (kind in ('approval', 'recall')),
  ref        text not null,
  symbol     text not null,
  day        date not null,
  product    text not null,
  detail     text,
  firm       text not null,
  class      text not null,
  event      text,
  open       boolean not null default false,
  fetched_at timestamptz not null default now(),
  primary key (kind, ref)
);
create index if not exists us_drug_records_symbol on us_drug_records (symbol, day desc);
create index if not exists us_drug_records_day on us_drug_records (kind, day desc);

alter table us_drug_records enable row level security;
drop policy if exists "Public can view US drug records" on us_drug_records;
create policy "Public can view US drug records" on us_drug_records for select using (true);
revoke all on us_drug_records from anon, authenticated;
grant select on us_drug_records to anon, authenticated;
