#!/usr/bin/env bash
# Hourly: is every dataset still moving? Every failure found in September 2026
# (NSE results frozen since Dec 2024, insider trades since April, MoSPI since
# Dec 2025, the pledge feed empty, the IPO browser down five days) had a sync
# reporting "ok" while its data stood still. This checks the data, not the job.
#
# Two kinds of date per dataset where it matters:
#   content - the newest thing the source published (catches upstream freezes)
#   fetched - the last time our sync wrote a row (catches our own job failing)
#
# Report: /var/www/admin/freshness.txt. A dataset newly stale sends one ntfy
# alert; it is not repeated until the dataset recovers and goes stale again.
set -uo pipefail

OUT=/var/www/admin/freshness.txt
STATE=/var/lib/sphpnp/freshness.stale
mkdir -p "$(dirname "$STATE")"; touch "$STATE"

# name | SQL returning the newest date | allowed age in days
# CDSL's site answers every host with a 403 (VPS and GitHub alike) and no other open source gives
# the count, so the table is empty: coalesce() keeps those two rows from showing NO DATA forever.
# Once the first row lands they go stale like any other dataset.
# The sea routes row is the same: that feed stays off until the IMF agrees (docs/data-feeds.md).
# FBIL's public (unauthenticated) feed releases each day's rates seven days late, at the same
# hour (11 Dec's 17:30 T-bill rates appeared 18 Dec 17:30, measured 18 Dec 2026): 7 days old
# is current there, so the two FBIL rows allow 10 (the delay plus a weekend and a holiday).
# The holiday list row is the last day the site's list covers (a test keeps it equal to
# HOLIDAYS_THROUGH in _shared/market-holidays.ts); "-8" alerts eight days before it runs out.
CHECKS=$(cat <<'EOF'
Equity EOD bars (NSE/BSE)|select max(trade_date) from eq_eod|4
Currency derivatives (NSE)|select max(trade_date) from cd_futures_daily|4
F&O volatility (NSE)|select max(trade_date) from fo_volatility_daily|4
Price changes over a week to a year|select max(trade_date) from stock_period_returns|4
Market activity totals (NSE)|select max(trade_date) from market_activity_daily|5
Index valuations (NSE)|select max(trade_date) from index_valuation_daily|4
Option chain EOD|select max(trade_date) from option_chain_eod|4
Bulk/block deals|select max(trade_date) from deal_history|6
FPI flows (NSDL)|select max(report_date) from fpi_daily|6
Global markets|select max(trade_date) from global_markets_daily|4
Live quotes (screener)|select max(updated_at) from screener_stocks|3
Oldest quote - a delisted or renamed stock|select min(updated_at) from screener_stocks|6
IPO catalogue sync|select max(updated_at) from ipos|3
NSE announcements|select max(published_at) from nse_announcements|4
BSE announcements|select max(published_at) from bse_announcements|4
Company profiles (BSE) - last checked|select max(checked_at) from company_profiles|3
Company profiles (BSE) - 98% checked|select percentile_disc(0.02) within group (order by checked_at) from company_profiles|10
Insider trades - newest disclosure|select max(disclosed_at) from nse_insider_trades|21
Insider trades - sync|select max(fetched_at) from nse_insider_trades|3
Shareholding filings - sync|select max(fetched_at) from nse_shareholding_filings|3
Promoter pledge (shareholding XBRL)|select max(quarter_end) from nse_shareholding_filings where promoter_pledged_pct is not null|140
Shareholders in full (shareholding XBRL)|select max(quarter_end) from nse_shareholding_filings where detail ? 'holders'|140
Shares bought with borrowed money (NSE)|select max(as_of) from nse_margin_funding_totals|7
Shares lent out (NSE)|select max(as_of) from nse_share_lending|5
Exchange margin on each share (NSE Clearing)|select max(as_of) from nse_margin_rates|5
US drug approvals and recalls (openFDA)|select min(read) from (select max(fetched_at)::date as read from us_drug_records group by symbol) c|6
New shares sold to large investors (NSE) - sync|select min(newest) from (select max(fetched_at) as newest from nse_share_issues group by kind) k|3
NSE pledge feed - sync|select max(fetched_at) from pledge_snapshots|3
Quarterly results - newest filing|select max(filing_date) from fundamentals_filings|110
Income statements - sync ran|select updated_at from sync_cursors where job = 'fundamentals'|3
NSE results, smaller stocks - sync ran|select updated_at from sync_cursors where job = 'fundamentals_rest'|2
Fundamental scores|select max(computed_at) from stock_fundamental_scores|3
Price analytics|select max(computed_at) from stock_price_analytics|4
SAST Reg 29 disclosures|select max(disclosed_at) from nse_sast_disclosures|7
Large holder disclosures (NSE Reg 29)|select max(filed_at) from large_holder_changes|7
Credit ratings|select max(broadcast_at) from nse_credit_ratings|5
NSE announcements - symbol filled|select max(published_at) from nse_announcements where symbol is not null|4
ETF board (NSE)|select max(updated_at) from nse_etfs|4
ETF list (NSE)|select max(updated_at) from nse_etf_list|4
REIT and InvIT prices (NSE)|select max(trade_date) from nse_trust_prices|5
Bonds (NSE) - last trade|select max(traded_on) from nse_bonds|5
Gold bonds (NSE) - last trade|select max(traded_on) from nse_gold_bonds|5
Names for search and Ask AI|select max(updated_at) from site_index|2
Surveillance flags (ASM/GSM)|select max(as_of) from surveillance_flags|5
Corporate actions|select max(fetched_at) from fundamentals_corporate_actions|3
SEBI actions|select max(fetched_at) from sebi_actions|3
Market snapshots|select max(fetched_at) from market_snapshots where kind <> 'market_status'|4
GIFT Nifty quote|select max((payload->'gift_nifty'->>'as_of')::timestamptz) from market_snapshots where kind = 'market_status'|4
FX rates|select max(rate_date) from fx_rates|5
CPI (MoSPI)|select max(period) from macro_monthly where series like 'CPI%'|75
IIP (MoSPI)|select max(period) from macro_monthly where series like 'IIP%'|100
WPI (MoSPI)|select max(period) from macro_monthly where series like 'WPI%'|80
AMFI category flows (monthly report)|select max(month) from amfi_mf_monthly|75
AMFI SIP contribution|select max(month) from amfi_sip_monthly where contribution_cr is not null|75
Life insurers' premium (Life Insurance Council)|select max(latest) from company_indicators where metric = 'life_premium'|75
General insurers' premium (GI Council)|select max(latest) from company_indicators where metric = 'general_premium'|85
Card spending by bank (RBI)|select max(latest) from company_indicators where metric = 'card_spend'|110
Fund house average assets (AMFI, quarterly)|select max(latest) from company_indicators where metric = 'aum'|135
Vehicles registered by maker (FADA)|select max(latest) from company_indicators where metric = 'vehicles_two'|75
FPI by asset class (NSDL monthly) - sync|select max(fetched_at) from fpi_monthly|3
Demat accounts (CDSL) - sync|select coalesce(max(fetched_at), now()) from depository_accounts|3
Demat accounts (CDSL) - month|select coalesce(max(as_of), current_date) from depository_accounts|75
RBI reference rates|select max(rate_date) from rbi_reference_rates|6
FBIL T-bill curve|select max(as_of) from fbil_tbill_curve|10
FBIL MIBOR|select max(rate_date) from fbil_mibor|10
Regulatory updates - RBI|select max(published_at) from regulatory_updates where source = 'rbi'|6
Regulatory updates - SEBI|select max(published_at) from regulatory_updates where source = 'sebi'|6
Regulatory updates - NSE|select max(published_at) from regulatory_updates where source = 'nse'|6
RBI policy rates - latest MPC row|select max(effective_date) from rbi_policy_rates where event = 'mpc'|75
Stock profiles (screener.in)|select max(screener_fetched_at) from stock_profiles|3
Stock profiles (Tickertape)|select max(tickertape_fetched_at) from stock_profiles|3
MCX futures (market watch + bhavcopy)|select max(trade_date) from mcx_futures_daily|4
MCX options EOD|select max(trade_date) from mcx_options_daily|4
MCX spot prices|select max(trade_date) from mcx_spot_daily|4
MCX iCOMDEX indices|select max(trade_date) from mcx_index_daily|4
MCX trading by own account, client and algorithm|select max(trade_date) from mcx_traders_daily|4
MCX contract calendar - sync|select max(updated_at) from mcx_contract_calendar|5
FII/DII flows (NSE)|select max(activity_date) from market_flows|4
FII derivatives stats|select max(trade_date) from fii_derivatives_daily|4
Participant OI|select max(trade_date) from participant_oi_daily|4
Market breadth|select max(trade_date) from market_breadth_daily|4
Daily market page|select max(trade_date) from daily_editions|4
Currency options (NSE)|select max(trade_date) from cd_options_daily|4
Legacy bhavcopy (sync-bhavcopy)|select max(trade_date) from bhavcopy_eod|4
52-week levels|select max(as_of) from week52_levels|4
52-week high/low (NSE archive)|select max(effective_date) from nse_52wk|4
F&O combined OI (MWPL)|select max(as_of) from fo_mwpl|4
F&O OI spurts|select max(trade_date) from fo_oi_spurts|4
F&O lot sizes|select max(as_of) from fo_lot_sizes|10
Index constituents|select max(as_of) from index_constituents|10
Weights in the Nifty 50 and Next 50|select max(as_of) from index_weights|45
Securities master (weekly)|select max(updated_at) from nse_securities|10
FPI sector flows (fortnightly)|select max(fortnight_end) from fpi_sector_fortnightly|30
NSE IPO board|select max(fetched_at) from nse_ipos|4
SEBI IPO pipeline|select max(updated_at) from ipo_pipeline|4
Annual report facts (GitHub job)|select max(tried_at) from annual_report_facts|60
IPO prospectus facts (GitHub job)|select max(read_at) from ipo_company_facts|21
NSE corporate actions|select max(fetched_at) from nse_corporate_actions|3
Mutual fund NAVs|select max(updated_at) from mf_schemes|3
NPS NAVs (NPS Trust)|select max(nav_date) from nps_navs|5
World Bank macro|select max(fetched_at) from macro_indicators|3
Foreign markets - listed companies|select max(updated_at) from world_stocks|2
Foreign markets - companies of the stalest market|select min(t) from (select max(updated_at) t from world_stocks group by market) m|3
Foreign markets - prices|select max(stats_at) from world_instruments|3
Foreign markets - company accounts|select max(company_at) from world_instruments where company is not null|5
Foreign markets - 95% of instruments current|select percentile_disc(0.05) within group (order by (stats->>'as_of')::date) from world_instruments where stats is not null|12
US company filings (SEC)|select max(filings_at) from sec_companies|3
US company yearly record (SEC, weekly)|select max(years_at) from sec_companies|9
US company sales splits (SEC, new yearly reports)|select max(sales_at) from sec_companies|45
Insiders' own dealing in US companies (SEC)|select max(fetched_at) from market_reports where key = 'insider-forms-read'|6
Chief executives' pay (SEC, yearly meeting papers)|select max(pay_at) from sec_companies|60
Holders above 5% of US companies (SEC)|select max(stakes_at) from sec_companies|30
New US listings (SEC)|select max(as_of) from market_reports where key = 'us-listings'|6
Foreign ETFs - cost and holdings|select max(extra_at) from world_instruments where extra ? 'fund'|4
Commodity futures positions (CFTC, weekly)|select max((extra->'positions'->-1->>0)::date) from world_instruments|14
Interest rates by country (OECD, monthly)|select max(period) from macro_monthly where series like 'OECD10Y:%'|90
Inflation by country (OECD, monthly)|select max(period) from macro_monthly where series like 'OECDCPI:%'|80
Unemployment by country (OECD, monthly)|select max(period) from macro_monthly where series like 'OECDUNE:%'|100
Leading indicators (OECD, monthly)|select max(period) from macro_monthly where series like 'OECDCLI:%'|80
House prices by country (OECD, quarterly)|select max(period) from macro_monthly where series like 'OECDHPI:%'|300
Crude oil by country (JODI, monthly)|select max(as_of) from market_reports where key = 'oil-by-country'|135
US bond auctions (several a week)|select max(as_of) from market_reports where key = 'us-auctions'|10
Rupee forwards abroad (DTCC)|select max(as_of) from market_reports where key = 'rupee-offshore'|6
Bitcoin and Ether futures and options (Deribit)|select min(as_of) from market_reports where key like 'crypto-derivatives:%'|3
US government debt (US Treasury)|select max(period) from macro_monthly where series = 'USDEBT'|7
US bonds held abroad (US Treasury, monthly)|select max(period) from macro_monthly where series = 'USHOLDER:Grand Total'|110
Real exchange rates (OECD, monthly)|select max(period) from macro_monthly where series like 'OECDREER:%'|100
World oil balance (US EIA, monthly, four months behind)|select max(as_of) from market_reports where key = 'oil-supply'|165
World crops (USDA, monthly)|select max(as_of) from market_reports where key = 'farm-supply'|45
Monthly sales of companies in Taiwan (SFB)|select max(as_of) from market_reports where key = 'taiwan-sales'|80
Bitcoin network|select max(as_of) from market_reports where key = 'bitcoin-network'|3
Companies that hold crypto (SEC, quarterly)|select max(as_of) from market_reports where key = 'crypto-holders'|170
Large investors' forms (SEC, quarterly)|select percentile_disc(0.25) within group (order by as_of) from market_reports where key like 'investor:%'|145
Holdings reports of US-listed funds (SEC, quarterly)|select percentile_disc(0.25) within group (order by as_of) from market_reports where key like 'fund:%'|175
India's foreign exchange reserves (RBI, weekly)|select max(period) from macro_monthly where series = 'RBIFX:TOTAL'|21
India's GDP in detail (MoSPI, quarterly)|select max(as_of) from market_reports where key = 'india-growth'|260
India's prices in detail (MoSPI, monthly)|select max(as_of) from market_reports where key = 'india-prices'|85
India's industrial output in detail (MoSPI, monthly)|select max(as_of) from market_reports where key = 'india-industry'|105
India's unemployment (MoSPI, monthly)|select max(as_of) from market_reports where key = 'india-jobs'|90
Mandi prices (Agmarknet)|select max(price_date) from mandi_prices|7
Ships through the sea routes (IMF, weekly)|select coalesce(max(period), current_date) from macro_monthly where source = 'portwatch'|21
Company statements - sync|select max(fetched_at) from stock_statements where source = 'screener_in'|3
Results season totals - stored summary|select max(fetched_at) from results_season|3
Company statements - 95% of stocks have the quarter ended|select percentile_disc(0.05) within group (order by latest) from (select (select max(d) from unnest(period_ends) d) as latest from stock_statements where statement = 'quarter_results') q where latest is not null|165
Stock news|select max(fetched_at) from stock_news|3
Unlisted share quotes|select max(fetched_at) from unlisted_market_quotes|3
Unlisted company news|select max(updated_at) from unlisted_company_news|3
Unlisted company registers (weekly)|select max(fetched_at) from unlisted_registers|10
Company filing facts - sync|select max(fetched_at) from stock_filing_facts|4
Orders, deals and plants announced (NSE)|select max(filed_at) from company_events|4
Directors - rebuilt since the last board report|select case when (select max(updated_at) from directors) >= (select max(fetched_at) from stock_filing_facts where kind = 'governance') then current_date else (select max(updated_at)::date from directors) end|3
Exchange holiday list - last day covered|select date '2027-12-31'|-8
Company filing facts - votes|select max(period_end) from stock_filing_facts where kind = 'votes'|30
EOF
)

now=$(date +%s)
report="" stale_now=""
while IFS='|' read -r name sql max; do
  [ -z "$name" ] && continue
  newest=$(docker exec supabase-db psql -U postgres -d postgres -tAc "$sql" 2>/dev/null | head -1)
  if [ -z "$newest" ]; then
    age="?" status="NO DATA"
  else
    age=$(( (now - $(date -d "$newest" +%s)) / 86400 ))
    status=$([ "$age" -le "$max" ] && echo ok || echo STALE)
  fi
  [ "$status" != ok ] && stale_now+="$name"$'\n'
  report+=$(printf '%-8s %-38s newest %-26s %4s days old (allowed %s)' "$status" "$name" "${newest:-none}" "$age" "$max")$'\n'
done <<< "$CHECKS"

{
  echo "Data freshness - $(date '+%F %T')"
  echo "Each dataset's newest date against how old it is allowed to get."
  echo
  printf '%s' "$report" | sort
} > "$OUT.tmp" && mv "$OUT.tmp" "$OUT" && chmod 644 "$OUT"

# Alert once per newly stale dataset.
new=$(comm -13 <(sort -u "$STATE") <(printf '%s' "$stale_now" | sort -u) | grep -v '^$' || true)
printf '%s' "$stale_now" | sort -u > "$STATE"
if [ -n "$new" ] && [ -f /opt/sphpnp-tools/.env ]; then
  topic=$(grep -m1 '^NTFY_TOPIC=' /opt/sphpnp-tools/.env | cut -d= -f2-)
  [ -n "$topic" ] && curl -s -m 15 -H "Title: Data stopped updating" \
    -d "$(printf '%s\n' "$new" | head -8) - https://admin.sphpnp.com/freshness.txt" \
    "http://127.0.0.1:3005/$topic" > /dev/null
fi
echo "$(date '+%F %T') freshness stale=$(printf '%s' "$stale_now" | grep -c . || true)" >> "/var/log/sphpnp-sync/$(date +%F).log"
