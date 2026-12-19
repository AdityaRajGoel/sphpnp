-- Red-team review, 19 Dec 2026: two things the public anon key could do that the site never does.
--
-- 1. account_leads took inserts straight from PostgREST with any content (WITH CHECK (true)),
--    skipping submit-lead's honeypot, rate limit and length checks. submit-lead writes with
--    the service role, so the site does not need the anon policy.
drop policy if exists "Allow anonymous lead submission" on public.account_leads;
revoke insert on public.account_leads from anon, authenticated;

-- 2. unlisted_shares handed our own price, buy_price and sell_price to anyone over
--    /rest/v1/unlisted_shares. The pages never show them (pricing is by contact) and read
--    this list through manage-unlisted-shares, which uses the service role. Same column-level
--    grant as unlisted_market_quotes (20261218130000): `select=*` now fails for anon.
revoke select on public.unlisted_shares from anon, authenticated;
grant select (id, name, short_code, tag, tag_color, min_qty, gradient_color, display_order, is_active,
              image_url, sector, company_description, founded_year, headquarters)
  on public.unlisted_shares to anon, authenticated;
