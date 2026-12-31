-- Each stock's weight in the Nifty 50 and Nifty Next 50 at the last month end, from NSE Indices' spreadsheets.
-- One month is held. Written by sync-market-data, dataset "index_weights".
create table if not exists index_weights (
  index_name text not null,
  symbol     text not null,
  as_of      date not null,
  weight     numeric not null check (weight >= 0 and weight <= 100),
  beta       numeric,
  volatility numeric,
  primary key (index_name, symbol)
);
create index if not exists index_weights_symbol on index_weights (symbol);

alter table index_weights enable row level security;
drop policy if exists "Public can view index weights" on index_weights;
create policy "Public can view index weights" on index_weights for select using (true);
revoke all on index_weights from anon, authenticated;
grant select on index_weights to anon, authenticated;
