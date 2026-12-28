-- NSE prices of one share by date. The primary key has the series before the date, so the first
-- and last bar of each listed IPO meant reading every bar it has: 38,000 blocks for 211 issues.
-- On a busy server that passed the three seconds a visitor's query is allowed, and the IPO pages
-- then showed an older close. With this index it is 2,100 blocks.
create index if not exists eq_eod_nse_symbol_date_idx on public.eq_eod (symbol, trade_date) where exchange = 'NSE';
