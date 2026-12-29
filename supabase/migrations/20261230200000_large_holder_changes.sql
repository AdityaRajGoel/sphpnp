-- Large holders' disclosures under SEBI's takeover rules (Regulation 29), one row per NSE filing:
-- a holder reaching 5% of a company, and each further change of 2% or more. pct columns are percent
-- of the company's capital. A private person or family trust is never named: holder is null, and the
-- constraint keeps a name from being stored against one. Written by sync-market-data.
create table if not exists large_holder_changes (
  application_no text primary key,
  symbol         text not null,
  company        text not null,
  holder         text,
  holder_kind    text not null check (holder_kind in ('company', 'fund', 'trust', 'bank', 'government', 'person', 'family_trust')),
  promoter       boolean,
  side           text not null check (side in ('bought', 'sold', 'both', 'other')),
  mode           text,
  shares         numeric,
  pct            numeric,
  shares_after   numeric,
  pct_after      numeric,
  from_date      date,
  to_date        date,
  filed_at       timestamptz not null,
  regulation     text,
  document_url   text,
  fetched_at     timestamptz not null default now(),
  constraint large_holder_persons_unnamed check (holder is null or holder_kind not in ('person', 'family_trust'))
);

create index if not exists large_holder_changes_symbol_idx on large_holder_changes (symbol, filed_at desc);
create index if not exists large_holder_changes_filed_idx on large_holder_changes (filed_at desc);

alter table large_holder_changes enable row level security;
drop policy if exists "Public can view large holder changes" on large_holder_changes;
create policy "Public can view large holder changes" on large_holder_changes for select using (true);
revoke all on large_holder_changes from anon, authenticated;
grant select on large_holder_changes to anon, authenticated;
