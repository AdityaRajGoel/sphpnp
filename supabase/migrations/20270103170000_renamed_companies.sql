-- A company that takes a new symbol keeps its ISIN, but what we had stored stayed under the old one. So 12 companies, ICICI Life
-- (ICICI Prudential Life until October 2026) among them, had no returns over three months or more and charts that
-- began at the new name. Worse, both symbols hold the same BSE code, so new BSE filings went on arriving under the old
-- symbol and the company's page did not show them. This moves it all to the new symbol; a day the new symbol has
-- already is dropped from the old. Moved, not copied, so that the count of rises and falls stays right.
-- Run by sync-market-data after each day's prices.
create or replace function public.carry_renamed_records()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare v_moves jsonb := renamed_stock_symbols(); v_table text; v_rows integer; v_total integer := 0;
begin
  -- One row a day for each symbol: the key holds the symbol, so the two may meet.
  foreach v_table in array array['eq_eod', 'fo_volatility_daily', 'nse_margin_funding', 'nse_share_lending'] loop
    execute format($q$
      with gone as (
        delete from public.%1$I e using jsonb_each_text($1) m where e.symbol = m.key returning to_jsonb(e) || jsonb_build_object('symbol', m.value) as kept
      )
      insert into public.%1$I select (jsonb_populate_record(null::public.%1$I, kept)).* from gone on conflict do nothing$q$, v_table) using v_moves;
    get diagnostics v_rows = row_count;
    v_total := v_total + v_rows;
  end loop;
  -- These have a key of their own.
  foreach v_table in array array['bse_announcements', 'deal_history'] loop
    execute format('update public.%I e set symbol = m.value from jsonb_each_text($1) m where e.symbol = m.key', v_table) using v_moves;
    get diagnostics v_rows = row_count;
    v_total := v_total + v_rows;
  end loop;
  return v_total;
end $$;
revoke all on function public.carry_renamed_records() from public, anon, authenticated;
grant execute on function public.carry_renamed_records() to service_role;
grant execute on function public.renamed_stock_symbols() to service_role;
select public.carry_renamed_records();
refresh materialized view stock_period_returns;
