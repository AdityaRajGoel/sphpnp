-- Every bond listed on NSE, with the last trade the daily sync has seen (sync-market-data, dataset "bonds").
-- A price is what was paid, so it includes the interest built up since the last payment.
create table if not exists nse_bonds (
  isin          text primary key,
  symbol        text not null,
  series        text not null,
  kind          text not null check (kind in ('government', 'treasury_bill', 'state', 'company')),
  issuer        text not null,
  coupon        numeric,
  face_value    numeric,
  paid_up       numeric,
  listed_on     date,
  matures_on    date,
  outstanding   numeric,
  price         numeric,
  prev_close    numeric,
  change_pct    numeric,
  volume        numeric,
  value         numeric,
  traded_on     date,
  updated_at    timestamptz not null default now()
);
create index if not exists nse_bonds_kind_traded_idx on nse_bonds (kind, traded_on desc nulls last, value desc nulls last);
create index if not exists nse_bonds_kind_matures_idx on nse_bonds (kind, matures_on);

create table if not exists nse_gold_bonds (
  symbol          text primary key,
  matures_month   date,
  issue_price     numeric,
  week52_high     numeric,
  week52_low      numeric,
  change_30d_pct  numeric,
  change_1y_pct   numeric,
  price           numeric,
  prev_close      numeric,
  change_pct      numeric,
  volume          numeric,
  value           numeric,
  traded_on       date,
  updated_at      timestamptz not null default now()
);

-- One row per bond per day it traded; code is the ISIN, or the symbol of a gold bond. NSE keeps no open history of these.
create table if not exists nse_bond_trades (
  code        text not null,
  trade_date  date not null,
  price       numeric not null,
  prev_close  numeric,
  change_pct  numeric,
  volume      numeric not null,
  value       numeric,
  primary key (code, trade_date)
);

alter table nse_bonds enable row level security;
alter table nse_gold_bonds enable row level security;
alter table nse_bond_trades enable row level security;
drop policy if exists "Public can view bonds" on nse_bonds;
create policy "Public can view bonds" on nse_bonds for select using (true);
drop policy if exists "Public can view gold bonds" on nse_gold_bonds;
create policy "Public can view gold bonds" on nse_gold_bonds for select using (true);
drop policy if exists "Public can view bond trades" on nse_bond_trades;
create policy "Public can view bond trades" on nse_bond_trades for select using (true);

-- How many bonds of each kind are listed, and what traded on the latest day any of that kind did.
create or replace view nse_bond_summary with (security_invoker = true) as
select b.kind, count(*)::int as listed, l.day as traded_on,
  (count(*) filter (where b.traded_on = l.day))::int as traded,
  sum(b.value) filter (where b.traded_on = l.day) as value,
  sum(b.outstanding) as outstanding
from nse_bonds b
join (select kind, max(traded_on) as day from nse_bonds group by kind) l using (kind)
group by b.kind, l.day;

revoke insert, update, delete, truncate on nse_bonds, nse_gold_bonds, nse_bond_trades, nse_bond_summary from anon, authenticated;
grant select on nse_bonds, nse_gold_bonds, nse_bond_trades, nse_bond_summary to anon, authenticated;
