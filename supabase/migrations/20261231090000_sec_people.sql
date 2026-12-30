-- The people behind the US companies under /global-markets, from their filings with the SEC
-- (public documents): insiders' own purchases and sales, the chief executive's pay, and holders
-- above 5%. Written by sync-sec.

-- One row for each form, day and direction (InsiderTrade in _shared/sec-insiders.ts).
create table if not exists sec_insider_trades (
  accession text not null,
  traded    date not null,
  kind      text not null check (kind in ('bought', 'sold')),
  cik       integer not null,
  filed     date not null,
  name      text not null,
  role      text,
  shares    numeric not null,
  -- Null when the form gives none, or one that is plainly mistyped.
  price     numeric,
  value     numeric,
  held      numeric,
  planned   boolean,
  primary key (accession, traded, kind)
);
create index if not exists sec_insider_trades_company on sec_insider_trades (cik, traded desc);

alter table sec_insider_trades enable row level security;
drop policy if exists "Public can view SEC insider trades" on sec_insider_trades;
create policy "Public can view SEC insider trades" on sec_insider_trades for select using (true);
revoke all on sec_insider_trades from anon, authenticated;
grant select on sec_insider_trades to anon, authenticated;

alter table sec_companies
  -- PayYear[] in _shared/sec-pay.ts, newest first, and the meeting papers they were read from.
  add column if not exists pay         jsonb,
  add column if not exists pay_from    text,
  add column if not exists pay_at      timestamptz,
  -- StakeFiling[] in _shared/sec-stakes.ts: the forms to read. stakes_read holds each form once read.
  add column if not exists stake_forms jsonb,
  add column if not exists stakes_read jsonb,
  -- Stake[]: each holder's newest form at 5% or more, largest first.
  add column if not exists stakes      jsonb,
  add column if not exists stakes_at   timestamptz;
