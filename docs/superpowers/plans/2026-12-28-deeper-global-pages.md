# Deeper pages for commodities, currencies, crypto, bonds and the world

Asked for on 28 Dec 2026: "building deeper and proper pages for global markets and currencies and
crypto and commodities and more", with Indian sources too. Build everything, then deploy once.

## Pages

| Address | What it answers | Source |
|---|---|---|
| /global-markets/commodities/oil-supply | Who pumps the oil, who burns it, what is offline, what is in store | US EIA, Short-Term Energy Outlook file |
| /global-markets/commodities/farm-supply | Who grows, eats and ships wheat, rice, corn, soybean, cotton | USDA, WASDE |
| /global-markets/commodities/mining | Where metals are mined and what is left in the ground | US Geological Survey, yearly |
| /global-markets/{commodities,currencies,crypto}/positions | How large traders are placed in each futures contract | US CFTC |
| /global-markets/currencies/cross-rates | Any major currency in any other | live rates already on the site |
| /global-markets/currencies/real-value | Which currencies are dear or cheap after inflation | OECD |
| /global-markets/crypto/bitcoin-network | Hash rate, difficulty, supply, next halving, who mines | mempool.space |
| /global-markets/crypto/holders | Listed companies and funds that hold crypto | SEC filings |
| /global-markets/bonds/world-yields, /us-debt | Ten-year yields by country; US government debt | OECD, US Treasury (already stored) |
| /global-markets/economy | Countries side by side: size, growth, prices, jobs, debt | World Bank, OECD (already stored) |
| /global-markets/investors[/name] | What large US investors reported holding | SEC form 13F |
| /economy/reserves | India's foreign exchange reserves by week | RBI |
| /commodities/mandi-prices | Mandi prices of 24 crops beside the support price | Agmarknet |

## Storage

- `market_reports`: one row per whole report (oil, farm, network, holders, each investor).
- `mandi_prices`: one row per crop and day, so a history builds up.
- Weekly reserves and monthly real exchange rates go into `macro_monthly`; positions into `world_instruments.extra`.
- Mining is a file in the repo: it changes once a year (`scripts/build-world-mining.mjs`).

## Rules

- Only published figures. The oil file carries forecasts to 2027: nothing past its last historical month is kept.
  The USDA's running season is its own projection and is labelled so.
- Each source fails on its own. Nothing here is asked for by a page view.
- Not used: Ministry of Coal (permission needed), NPP and GST portal (no clear reuse terms), BIS (refuses
  automated readers), Agmarknet's filtered reports (behind a CAPTCHA; only its open table is read).
