-- The stored overall subscription divided by the whole issue, anchor shares included, so 69 of
-- 210 IPOs disagreed with the table on their own page (Atomberg 73.13x against 132.64x).
-- sync-ipo-details now works it out from the shares on offer (_shared/ipo-subscription-total.ts);
-- this corrects the closed issues it no longer re-reads, from the table already stored with each.
with stated as (
  select i.id, (
    select nullif(regexp_replace(r ->> 1, '[^0-9.]', '', 'g'), '')::numeric
    from jsonb_array_elements(i.details -> 'sections') s,
         jsonb_array_elements(s -> 'tables') t,
         jsonb_array_elements(t) r
    where s ->> 'title' ilike '%subscription%'
      and t -> 0 ->> 1 ilike '%subscription%'
      and t -> 0 ->> 2 ilike '%offered%'
      and r ->> 0 ilike 'total%'
      and r ->> 1 ~ '^[0-9,]+(\.[0-9]+)?x?$'
    limit 1
  ) as total
  from ipos i
  where jsonb_typeof(i.details -> 'sections') = 'array'
    and i.close_date < current_date
)
update ipos i set subscription_total = stated.total
from stated
where stated.id = i.id and stated.total is not null and i.subscription_total is distinct from stated.total;
