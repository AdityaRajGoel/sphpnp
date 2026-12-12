-- Per-investor pages for bulk and block deals: group NSE's spelling variants of one client name.
-- Mirrors normalizePartyName in src/lib/deal-parties.ts (a test holds the two together). The slug is the key lowercased
-- with hyphens for spaces, so slug -> key is upper(replace(slug, '-', ' ')) and needs no lookup table.
-- Additive: one function, one index, one view of deals, one aggregate view, one leaderboard function.

create or replace function public.deal_party_key(name text)
returns text
language sql
immutable
parallel safe
as $$
  -- Drop . ' and the curly apostrophe; every other run of non-alphanumerics becomes one space; PVT/LTD spelled out per word.
  select coalesce(nullif(array_to_string(array(
    select case w when 'PVT' then 'PRIVATE' when 'LTD' then 'LIMITED' else w end
    from regexp_split_to_table(
      btrim(regexp_replace(regexp_replace(upper(coalesce(name, '')), '[.''’]', '', 'g'), '[^A-Z0-9]+', ' ', 'g')),
      ' ') with ordinality as t(w, n)
    where w <> ''
    order by n
  ), ' '), ''), null)
$$;

create index if not exists deal_history_party_idx
  on public.deal_history (public.deal_party_key(client), trade_date desc)
  where kind in ('bulk', 'block') and client is not null;

-- Every bulk and block deal with its party key: the page for one investor reads this with party_key=eq.<key>.
create or replace view public.deal_party_deals as
select public.deal_party_key(client) as party_key,
       deal_key, trade_date, kind, symbol, company, client, side, quantity, price
from public.deal_history
where kind in ('bulk', 'block') and client is not null and public.deal_party_key(client) is not null;

-- One row per party. value = quantity * price in rupees; short-sale rows are excluded (no client, no price).
create or replace view public.deal_parties as
select party_key,
       mode() within group (order by client) as display_name,
       replace(lower(party_key), ' ', '-') as slug,
       count(*)::int as deals,
       count(distinct symbol)::int as stocks,
       coalesce(sum(quantity * price) filter (where side = 'buy'), 0) as buy_value,
       coalesce(sum(quantity * price) filter (where side = 'sell'), 0) as sell_value,
       coalesce(sum(quantity * price) filter (where side = 'buy'), 0) - coalesce(sum(quantity * price) filter (where side = 'sell'), 0) as net_value,
       coalesce(sum(quantity * price), 0) as gross_value,
       min(trade_date) as first_date,
       max(trade_date) as last_date,
       array_agg(distinct client order by client) as variants
from public.deal_party_deals
group by party_key;

-- Leaderboard: top parties by value traded in the last p_days days (all time when null), optionally by name search.
create or replace function public.deal_party_leaders(p_days int default null, p_query text default null, p_limit int default 100)
returns table (party_key text, display_name text, slug text, deals int, stocks int, buy_value numeric, sell_value numeric, net_value numeric, gross_value numeric, last_date date)
language sql
stable
as $$
  select d.party_key,
         mode() within group (order by d.client),
         replace(lower(d.party_key), ' ', '-'),
         count(*)::int,
         count(distinct d.symbol)::int,
         coalesce(sum(d.quantity * d.price) filter (where d.side = 'buy'), 0),
         coalesce(sum(d.quantity * d.price) filter (where d.side = 'sell'), 0),
         coalesce(sum(d.quantity * d.price) filter (where d.side = 'buy'), 0) - coalesce(sum(d.quantity * d.price) filter (where d.side = 'sell'), 0),
         coalesce(sum(d.quantity * d.price), 0),
         max(d.trade_date)
  from public.deal_party_deals d
  where (p_days is null or d.trade_date >= current_date - p_days)
    -- A name search finds a party by any of its spellings but still totals all of its deals.
    and (nullif(btrim(p_query), '') is null or d.party_key in (select m.party_key from public.deal_party_deals m where m.client ilike '%' || btrim(p_query) || '%'))
  group by d.party_key
  order by 9 desc, 1
  limit least(greatest(coalesce(p_limit, 100), 1), 500)
$$;

grant select on public.deal_party_deals, public.deal_parties to anon, authenticated;
grant execute on function public.deal_party_key(text), public.deal_party_leaders(int, text, int) to anon, authenticated;

-- Check after applying: select public.deal_party_key('SETU SECURITIES PVT LTD. ') = 'SETU SECURITIES PRIVATE LIMITED';
