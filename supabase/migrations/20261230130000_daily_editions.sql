-- One row per NSE session with every figure the /daily pages show, worked out once. It holds figures
-- only: the page writes the sentences (src/lib/daily-edition.ts), so they can be translated.
-- sync-market-data ("daily_edition") recomputes the last sessions on each evening and night run, since
-- flows, deals and filings arrive hours after prices. Needs counted_orders (20261230100000).
create table if not exists public.daily_editions (
  trade_date date primary key,
  data jsonb not null,
  computed_at timestamptz not null default now()
);

alter table public.daily_editions enable row level security;
drop policy if exists "daily_editions public read" on public.daily_editions;
create policy "daily_editions public read" on public.daily_editions for select using (true);
grant select on public.daily_editions to anon, authenticated;

-- New shares for each old share, from the wording of a bonus or split; null when the wording gives none
-- (rights, demergers). The same reading as parseAdjustmentRatio in _shared/price-analytics.ts.
create or replace function public.daily_edition_ratio(p_text text)
returns numeric language plpgsql immutable set search_path = public as $$
declare m text[];
begin
  m := regexp_match(p_text, 'bonus\s*([0-9]+)\s*:\s*([0-9]+)', 'i');
  if m is not null and m[1]::numeric > 0 and m[2]::numeric > 0 then return (m[1]::numeric + m[2]::numeric) / m[2]::numeric; end if;
  if p_text !~* 'split|sub-?division|consolidat' then return null; end if;
  m := regexp_match(p_text, '(?:rs\.?|re\.?|₹)\s*([0-9]+(?:\.[0-9]+)?)[^0-9]*to\s*(?:rs\.?|re\.?|₹)?\s*([0-9]+(?:\.[0-9]+)?)', 'i');
  if m is null or m[1]::numeric <= 0 or m[2]::numeric <= 0 or m[1]::numeric = m[2]::numeric then return null; end if;
  return m[1]::numeric / m[2]::numeric;
end $$;

-- Temporary tables for one refresh: every company's year of bars up to the newest day asked for, with
-- the figures each day is compared against worked out in one pass.
create or replace function public.daily_edition_prepare(p_from date, p_to date)
returns void language plpgsql set search_path = public as $$
begin
  drop table if exists daily_edition_actions, daily_edition_bars;

  -- Actions that move the quoted price. NSE's bhavcopy does not restate prev_close for them.
  create temp table daily_edition_actions on commit drop as
    -- Both sources report the same action, but a bonus and a split on one day are two.
    select distinct symbol, ex_date, daily_edition_ratio(description) as ratio, description ~* 'bonus' as is_bonus
    from (
      select symbol, ex_date, description from fundamentals_corporate_actions
      where action_type in ('split', 'bonus', 'rights')
        or description ~* 'demerg|split|sub-?division|consolidat|bonus|rights|capital reduction|amalgamat|arrangement|spin'
      union all
      select s.symbol, a.ex_date, a.purpose from nse_corporate_actions a join nse_securities s on lower(s.name) = lower(a.company)
      where a.purpose ~* 'demerg|split|sub-?division|consolidat|bonus|rights|capital reduction|amalgamat|arrangement|spin'
    ) a
    where ex_date > p_from - 400 and ex_date <= p_to;

  create temp table daily_edition_bars on commit drop as
  with traded as (
    -- A stock can move between the EQ and BE series; the busier row gives its prices.
    select e.symbol, e.trade_date, coalesce(sum(e.turnover_lacs), 0) / 100 as value_cr,
      (array_agg(e.close order by e.turnover_lacs desc nulls last))[1] as close,
      (array_agg(e.prev_close order by e.turnover_lacs desc nulls last))[1] as prev_close,
      max(e.high) as high, min(e.low) as low
    from eq_eod e
    where e.exchange = 'NSE' and e.series in ('EQ', 'BE') and e.close > 0 and e.trade_date between p_from - 380 and p_to
    group by e.symbol, e.trade_date
  ), sessions as (
    select trade_date, row_number() over (order by trade_date) as session_no from (select distinct trade_date from traded) d
  ), factors as (
    -- Earlier prices are divided by every later bonus or split, as the stock charts do.
    select t.symbol, t.trade_date, exp(sum(ln(a.ratio::float8))) as factor
    from traded t join daily_edition_actions a on a.symbol = t.symbol and a.ex_date > t.trade_date and a.ratio > 0
    group by t.symbol, t.trade_date
  ), adjusted as (
    select t.*, s.session_no, t.close::float8 / coalesce(f.factor, 1) as adj_close,
      t.high::float8 / coalesce(f.factor, 1) as adj_high, t.low::float8 / coalesce(f.factor, 1) as adj_low
    from traded t join sessions s using (trade_date) left join factors f using (symbol, trade_date)
  ), stepped as (
    select *, lag(trade_date) over w as prior_date, lag(close) over w as prior_close,
      -- A step this large after adjusting is an action nobody recorded.
      coalesce(abs(adj_close / nullif(lag(adj_close) over w, 0) - 1) >= 0.35, false) as jumped
    from adjusted
    window w as (partition by symbol order by trade_date)
  )
  select symbol, trade_date, value_cr, close, prev_close, prior_date, prior_close, adj_high, adj_low,
    avg(value_cr) over sessions20 as average_cr, count(*) over sessions20 as sessions,
    max(adj_high) over year_before as high_before, min(adj_low) over year_before as low_before,
    count(*) over year_before as bars_before, bool_or(jumped) over year_to_date as broken
  from stepped
  window sessions20 as (partition by symbol order by session_no range between 20 preceding and 1 preceding),
    year_before as (partition by symbol order by trade_date range between interval '364 days' preceding and interval '1 day' preceding),
    year_to_date as (partition by symbol order by trade_date range between interval '364 days' preceding and current row);

  create index on daily_edition_bars (trade_date);
  analyze daily_edition_bars;
  analyze daily_edition_actions;
end $$;

-- Indices, breadth and money for one day.
create or replace function public.daily_edition_market(p_day date)
returns jsonb language sql stable set search_path = public as $$
  with wanted(kind, ord, name) as (
    select 'index', ord, name from unnest(array['Nifty 50', 'Nifty Next 50', 'Nifty Midcap 100', 'Nifty Smallcap 100', 'Nifty Bank', 'India VIX'])
      with ordinality as t(name, ord)
    union all
    select 'sector', ord, name from unnest(array['Nifty Auto', 'Nifty Chemicals', 'Nifty Consumer Durables', 'Nifty Financial Services',
      'Nifty FMCG', 'Nifty Healthcare Index', 'Nifty IT', 'Nifty Media', 'Nifty Metal', 'Nifty Oil & Gas', 'Nifty Pharma',
      'Nifty Private Bank', 'Nifty PSU Bank', 'Nifty Realty']) with ordinality as t(name, ord)
  ), valued as (
    select w.kind, w.ord, w.name, v.close, v.change_pct
    from wanted w join index_valuation_daily v on lower(v.index_name) = lower(w.name) and v.trade_date = p_day
    where v.close is not null
  ), cash as (
    select category, activity_date, buy_cr, sell_cr from market_flows
    where category in ('fii_cash', 'dii_cash') and activity_date between date_trunc('month', p_day)::date and p_day
  ), oi as (
    select trade_date, fut_idx_long, fut_idx_short, row_number() over (order by trade_date desc) as n
    from participant_oi_daily where client_type = 'FII' and trade_date <= p_day and trade_date > p_day - 15
  )
  select jsonb_build_object(
    'indices', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'close', close, 'changePct', change_pct) order by ord) from valued where kind = 'index'), '[]'),
    'sectors', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'close', close, 'changePct', change_pct) order by change_pct desc nulls last, name) from valued where kind = 'sector'), '[]'),
    'breadth', (select jsonb_build_object('advances', advances, 'declines', declines, 'unchanged', unchanged) from market_breadth_daily where trade_date = p_day),
    'flows', jsonb_build_object(
      'fii', (select jsonb_build_object('buy', buy_cr, 'sell', sell_cr) from cash where category = 'fii_cash' and activity_date = p_day limit 1),
      'dii', (select jsonb_build_object('buy', buy_cr, 'sell', sell_cr) from cash where category = 'dii_cash' and activity_date = p_day limit 1),
      'month', (select case when count(*) = 0 then null else jsonb_build_object(
          'fiiNet', sum(buy_cr - sell_cr) filter (where category = 'fii_cash'),
          'diiNet', sum(buy_cr - sell_cr) filter (where category = 'dii_cash'),
          'sessions', count(distinct activity_date), 'through', max(activity_date)) end from cash)),
    'fiiFutures', (select jsonb_build_object('long', c.fut_idx_long, 'short', c.fut_idx_short,
        'prevLong', p.fut_idx_long, 'prevShort', p.fut_idx_short, 'prevDate', p.trade_date)
      from oi c left join oi p on p.n = 2 where c.n = 1 and c.trade_date = p_day and c.fut_idx_long + c.fut_idx_short > 0));
$$;

-- Price lists for one day. Companies only (nse_securities holds no ETFs). Floors: rises and falls
-- ₹5 crore traded; unusual trading as traded_value_ratios has it (5 times, 15 sessions, ₹1 crore).
create or replace function public.daily_edition_prices(p_day date)
returns jsonb language plpgsql set search_path = public as $$
declare v_year boolean; v_moves jsonb; v_unusual jsonb; v_extremes jsonb;
begin
  select exists (select 1 from eq_eod where exchange = 'NSE' and trade_date <= p_day - 362 and trade_date > p_day - 380) into v_year;

  with day as (
    select b.symbol, s.name, b.close, round(b.value_cr, 2) as value_cr,
      -- Left empty when the day's change cannot be trusted: a corporate action on this date, a previous close
      -- that is not the one stored for the session before, or a move beyond 25%.
      case when b.prev_close > 0 and b.prior_close > 0 and abs(b.prev_close / b.prior_close - 1) <= 0.02
          and abs(b.close / b.prev_close - 1) <= 0.25
          and not exists (select 1 from daily_edition_actions a where a.symbol = b.symbol and a.ex_date > b.prior_date and a.ex_date <= p_day)
        then round((b.close / b.prev_close - 1) * 100, 2) end as change_pct
    from daily_edition_bars b join nse_securities s on s.symbol = b.symbol
    where b.trade_date = p_day
  ), line as (
    select *, jsonb_build_object('symbol', symbol, 'name', name, 'close', close, 'changePct', change_pct, 'valueCr', value_cr) as row from day
  )
  select jsonb_build_object(
    'gainers', coalesce((select jsonb_agg(row order by change_pct desc, symbol) from
      (select * from line where value_cr >= 5 and change_pct > 0 order by change_pct desc, symbol limit 8) g), '[]'),
    'losers', coalesce((select jsonb_agg(row order by change_pct, symbol) from
      (select * from line where value_cr >= 5 and change_pct < 0 order by change_pct, symbol limit 8) l), '[]'),
    'traded', coalesce((select jsonb_agg(row order by value_cr desc, symbol) from
      (select * from line order by value_cr desc, symbol limit 8) t), '[]'))
  into v_moves;

  with busy as (
    select b.symbol, s.name, round(b.value_cr, 2) as value_cr, round(b.value_cr / b.average_cr, 1) as times,
      case when b.prev_close > 0 and b.prior_close > 0 and abs(b.prev_close / b.prior_close - 1) <= 0.02
          and abs(b.close / b.prev_close - 1) <= 0.25
          and not exists (select 1 from daily_edition_actions a where a.symbol = b.symbol and a.ex_date > b.prior_date and a.ex_date <= p_day)
        then round((b.close / b.prev_close - 1) * 100, 2) end as change_pct
    from daily_edition_bars b join nse_securities s on s.symbol = b.symbol
    where b.trade_date = p_day and b.sessions >= 15 and b.average_cr > 0 and b.value_cr >= 1 and round(b.value_cr / b.average_cr, 1) >= 5
  )
  select jsonb_build_object('count', (select count(*) from busy), 'list', coalesce((select jsonb_agg(jsonb_build_object(
      'symbol', symbol, 'name', name, 'times', times, 'valueCr', value_cr, 'changePct', change_pct) order by times desc, symbol)
    from (select * from busy order by times desc, symbol limit 10) t), '[]'))
  into v_unusual;

  -- Past the previous 52 weeks' high or low, with a year of bars behind the stock. Stocks with a rights
  -- issue or demerger in that year are left out: their old prices cannot be put on today's footing.
  if v_year then
    with year_old as (
      select b.*, s.name from daily_edition_bars b join nse_securities s on s.symbol = b.symbol
      where b.trade_date = p_day and b.bars_before >= 200 and not b.broken
        and not exists (select 1 from daily_edition_actions a where a.symbol = b.symbol and a.ratio is null
          and a.ex_date > p_day - 364 and a.ex_date <= p_day)
    ), hit as (
      select 'high' as side, symbol, name, close, value_cr from year_old where adj_high > high_before * 1.00001
      union all
      select 'low', symbol, name, close, value_cr from year_old where adj_low < low_before * 0.99999
    ), top as (
      select *, row_number() over (partition by side order by value_cr desc, symbol) as n from hit
    )
    select jsonb_build_object(
      'highs', (select count(*) from hit where side = 'high'), 'lows', (select count(*) from hit where side = 'low'),
      'considered', (select count(*) from year_old),
      'highList', coalesce((select jsonb_agg(jsonb_build_object('symbol', symbol, 'name', name, 'close', close, 'valueCr', round(value_cr, 2)) order by n) from top where side = 'high' and n <= 8), '[]'),
      'lowList', coalesce((select jsonb_agg(jsonb_build_object('symbol', symbol, 'name', name, 'close', close, 'valueCr', round(value_cr, 2)) order by n) from top where side = 'low' and n <= 8), '[]'))
    into v_extremes;
  end if;

  return v_moves || jsonb_build_object('unusual', v_unusual, 'extremes', v_extremes);
end $$;

-- What the companies in the price lists filed between the close before and the end of the day, with that
-- day's results and bulk or block deals: {"SYMBOL": [up to three lines]}. The page sets it beside the move
-- and says that it is not a reason for it.
create or replace function public.daily_edition_notices(p_day date, p_symbols text[])
returns jsonb language plpgsql stable set search_path = public as $$
declare
  v_from timestamptz := (coalesce((select max(trade_date) from daily_edition_bars where trade_date < p_day), p_day) + time '15:30') at time zone 'Asia/Kolkata';
  v_to timestamptz := (p_day + 1)::timestamp at time zone 'Asia/Kolkata';
begin
  return (
  with lines as (
    select symbol, 1 as ord, jsonb_build_object('kind', 'results', 'periodEnd', max(period_end)) as line
    from stock_result_dates where symbol = any(p_symbols) and filed_at >= v_from and filed_at < v_to group by symbol
    union all
    -- One line a kind, the largest.
    select symbol, 2, jsonb_strip_nulls(jsonb_build_object('kind', kind, 'party', party, 'amount', amount, 'url', source_url, 'later', later)) from (
      select distinct on (symbol, kind) symbol, kind, party, amount, source_url,
        case when kind = 'started' and event_date > (first_filed_at at time zone 'Asia/Kolkata')::date then true end as later
      from company_events c
      where symbol = any(p_symbols) and first_filed_at >= v_from and first_filed_at < v_to and not is_update
        -- A lowest bid is not an order, and a contract signed after its award is not a second one.
        and (kind <> 'order' or exists (select 1 from counted_orders o where o.event_key = c.event_key))
      order by symbol, kind, amount desc nulls last, event_key) e
    union all
    select symbol, 3, jsonb_build_object('kind', kind || '_deal', 'count', count(*))
    from deal_history where trade_date = p_day and symbol = any(p_symbols) and kind in ('bulk', 'block') group by symbol, kind
  ), numbered as (
    select symbol, line, row_number() over (partition by symbol order by ord, (line->>'amount')::numeric desc nulls last, line->>'kind') as n from lines
  )
  select coalesce(jsonb_object_agg(symbol, list), '{}') from (
    select symbol, jsonb_agg(line order by n) as list from numbered where n <= 3 group by symbol) s);
end $$;

-- What was filed on one day (India date).
create or replace function public.daily_edition_filed(p_day date)
returns jsonb language plpgsql stable set search_path = public as $$
begin
  return (
  with events as (
    select 'order' as what, symbol, company, party, amount, source_url, event_key from counted_orders
    where (first_filed_at at time zone 'Asia/Kolkata')::date = p_day
    union all
    select 'acquisition', symbol, company, party, amount, source_url, event_key from company_events
    where kind = 'acquisition' and not is_update and (first_filed_at at time zone 'Asia/Kolkata')::date = p_day
  ), sized as (
    select e.*, round(e.amount * 100 / y.sales, 2) as sales_pct, y.year_end,
      row_number() over (partition by e.what order by e.amount desc nulls last, e.symbol, e.event_key) as n
    from events e left join company_yearly_sales y on y.symbol = e.symbol and e.what = 'order'
  ), filed as (
    select what, jsonb_build_object('count', count(*), 'valued', count(amount), 'amount', sum(amount),
      'list', coalesce(jsonb_agg(jsonb_build_object('symbol', symbol, 'name', company, 'party', party, 'amount', amount,
        'salesPct', sales_pct, 'yearEnd', year_end, 'url', source_url) order by n) filter (where n <= 5), '[]')) as block
    from sized group by what
  ), deals as (
    select symbol, company, kind, client, side, quantity * price / 1e7 as value_cr,
      row_number() over (order by quantity * price desc nulls last, deal_key) as n
    from deal_history where trade_date = p_day and kind in ('bulk', 'block')
  ), results as (
    select r.symbol, coalesce(s.name, r.symbol) as name, r.period_end, coalesce(b.value_cr, 0) as value_cr
    from (select symbol, max(period_end) as period_end from stock_result_dates
      where (filed_at at time zone 'Asia/Kolkata')::date = p_day group by symbol) r
    left join nse_securities s on s.symbol = r.symbol
    left join daily_edition_bars b on b.symbol = r.symbol and b.trade_date = p_day
  )
  select jsonb_build_object(
    'orders', coalesce((select block from filed where what = 'order'), '{"count":0,"valued":0,"amount":null,"list":[]}'),
    'acquisitions', coalesce((select block from filed where what = 'acquisition'), '{"count":0,"valued":0,"amount":null,"list":[]}'),
    'deals', jsonb_build_object(
      'bulk', (select count(*) from deals where kind = 'bulk'), 'block', (select count(*) from deals where kind = 'block'),
      'list', coalesce((select jsonb_agg(jsonb_build_object('symbol', symbol, 'name', company, 'kind', kind, 'client', client,
        'side', side, 'valueCr', round(value_cr, 2)) order by n) from deals where n <= 5 and value_cr is not null), '[]')),
    'results', jsonb_build_object('count', (select count(*) from results), 'list', coalesce((select jsonb_agg(
        jsonb_build_object('symbol', symbol, 'name', name, 'periodEnd', period_end) order by value_cr desc, symbol)
      from (select * from results order by value_cr desc, symbol limit 12) r), '[]')))
  );
end $$;

-- What was scheduled for the two weeks after a day, as known when computed. The page picks out the next
-- five trading days, since the holiday list lives there.
create or replace function public.daily_edition_coming(p_day date)
returns jsonb language plpgsql stable set search_path = public as $$
begin
  return (
  with events as (
    -- NSE and BSE list the same meeting, so companies are counted once a day.
    select c.event_date, coalesce(c.symbol, lower(c.company)) as who, max(c.symbol) as symbol,
      max(coalesce(s.name, c.company)) as name, bool_or(c.purpose ~* 'result') as results,
      coalesce(max(b.value_cr), 0) as value_cr
    from corporate_calendar c
    left join nse_securities s on s.symbol = c.symbol
    left join daily_edition_bars b on b.symbol = c.symbol and b.trade_date = p_day
    where c.event_date > p_day and c.event_date <= p_day + 14
    group by c.event_date, coalesce(c.symbol, lower(c.company))
  ), ranked as (
    select *, row_number() over (partition by event_date, results order by value_cr desc, name) as n from events
  ), days as (
    select event_date, count(*) filter (where results) as results, count(*) filter (where not results) as other,
      coalesce(jsonb_agg(jsonb_build_object('symbol', symbol, 'name', name) order by n)
        filter (where results and symbol is not null and n <= 8), '[]') as names
    from ranked group by event_date
  )
  select jsonb_build_object('coming', jsonb_build_object(
    'events', coalesce((select jsonb_agg(jsonb_build_object('date', event_date, 'results', results, 'other', other, 'names', names) order by event_date) from days), '[]'),
    'ipos', coalesce((select jsonb_agg(jsonb_build_object('slug', slug, 'name', name, 'board', board, 'open', open_date, 'close', close_date) order by open_date, name)
      from ipos where (open_date > p_day and open_date <= p_day + 14) or (close_date > p_day and close_date <= p_day + 14)), '[]')))
  );
end $$;

-- Recomputes every session from p_since onwards (all of them when null) and returns how many. eq_eod is
-- pruned to 400 days for untracked stocks, so do not recompute days older than a few weeks' margin.
create or replace function public.refresh_daily_editions(p_since date default null)
returns integer
language plpgsql
security definer
set search_path = public
-- PostgREST applies a function's own timeout; the default for API calls is seconds.
set statement_timeout = '160s'
as $$
declare v_from date; v_to date; v_day date; v_prices jsonb; v_symbols text[]; v_count integer := 0;
begin
  select min(trade_date), max(trade_date) into v_from, v_to from market_breadth_daily where p_since is null or trade_date >= p_since;
  if v_from is null then return 0; end if;
  perform daily_edition_prepare(v_from, v_to);
  for v_day in select distinct trade_date from daily_edition_bars where trade_date >= v_from order by trade_date loop
    v_prices := daily_edition_prices(v_day);
    select array_agg(distinct x->>'symbol') into v_symbols
    from jsonb_array_elements((v_prices->'gainers') || (v_prices->'losers') || (v_prices->'traded') || (v_prices#>'{unusual,list}')) x;
    insert into daily_editions (trade_date, data, computed_at)
    values (v_day, daily_edition_market(v_day) || v_prices || jsonb_build_object('notices', daily_edition_notices(v_day, coalesce(v_symbols, '{}'))) || daily_edition_filed(v_day) || daily_edition_coming(v_day), now())
    on conflict (trade_date) do update set data = excluded.data, computed_at = now();
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

revoke all on function public.daily_edition_ratio(text) from public, anon, authenticated;
revoke all on function public.daily_edition_prepare(date, date) from public, anon, authenticated;
revoke all on function public.daily_edition_market(date) from public, anon, authenticated;
revoke all on function public.daily_edition_prices(date) from public, anon, authenticated;
revoke all on function public.daily_edition_notices(date, text[]) from public, anon, authenticated;
revoke all on function public.daily_edition_filed(date) from public, anon, authenticated;
revoke all on function public.daily_edition_coming(date) from public, anon, authenticated;
revoke all on function public.refresh_daily_editions(date) from public, anon, authenticated;
grant execute on function public.refresh_daily_editions(date) to service_role;

-- History from 1 November 2026 only; each session takes a few tenths of a second. For more, run
--   select refresh_daily_editions('2026-09-14');
-- 52-week highs and lows need a year of prices behind a day, so they start in mid-September 2026.
select public.refresh_daily_editions('2026-11-01');
