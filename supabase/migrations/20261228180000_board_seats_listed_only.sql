-- Board seats at companies NSE still lists. A company that merged or left stops filing, and its
-- last board stayed here: directors were shown on the boards of 70 companies that had gone
-- (Piramal Enterprises, GSPL, Hercules Hoists), each a link to a page that does not exist.
create or replace view listed_board_seats with (security_invoker = true) as
  select f.symbol, d.value ->> 'din' as din, d.value ->> 'name' as name, d.value ->> 'category' as category, f.period_end
  from (select distinct on (symbol) symbol, period_end, data from stock_filing_facts where kind = 'governance' order by symbol, period_end desc) f
  cross join lateral jsonb_array_elements(f.data -> 'directors') d
  where d.value ->> 'din' is not null
    and exists (select 1 from nse_securities s where s.symbol = f.symbol);
revoke all on listed_board_seats from anon, authenticated;
grant select on listed_board_seats to anon, authenticated;
