-- The unlisted pages never name the price services or link to them, so the public API
-- must not hand those columns out either: visitors may read the price, lot and dates,
-- not `source`, `source_url` or `quote_url`. The sync functions use the service role
-- and keep full access. (A column-level grant: `select=*` now fails for anon, so the
-- site always names its columns.)
revoke select on unlisted_market_quotes from anon, authenticated;
grant select (id, match_key, company_name, price, currency, sector, lot_size, as_of, fetched_at)
  on unlisted_market_quotes to anon, authenticated;
