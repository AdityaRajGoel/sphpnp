-- NSE's file for the Diwali session of 1 November 2024 gives a total market value of 0; it was not given, not nil.
-- parseMarketActivity now leaves it empty.
update public.market_activity_daily set market_cap_cr = null where market_cap_cr = 0;
