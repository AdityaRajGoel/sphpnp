# Rebrand: Shri Parasram Holdings → Rajat Finance

Started 2 November 2026. Rajat Finance is an **Authorised Person (AP) of Shri Parasram
Holdings Pvt. Ltd.** (Parasram India), no longer presented as its Panipat branch. Parasram
has asked that the site stop presenting itself as their branch or as "Shri Parasram Holdings
Panipat", and stop using their logo, information, forms, links and other assets. The site
continues as **Rajat Finance** on `www.sphpnp.com` for now.

This is a working plan, not legal advice. The compliance points below need confirmation
from the broker's compliance officer before launch.

## Decisions taken

| Question | Decision |
|---|---|
| Regulatory status | Rajat Finance is an AP of Shri Parasram Holdings Pvt. Ltd. (SEBI INZ000220838), not a branch |
| Domain | Keep `www.sphpnp.com` for now; move to a Rajat Finance domain later |
| Broker pages | Keep them, rewritten as Rajat Finance enquiry forms and neutral information |
| Brand | New name, logo and UI; three logo concepts to choose from |

## Compliance check

### Summary

**Proceed with conditions.** Removing Parasram's identity is required and safe. What
replaces it is constrained by Rajat Finance being an AP:

1. An AP solicits clients **on behalf of a named stockbroker**. Every page that invites
   someone to open an account must name that broker and show Rajat Finance's AP
   registration number. Hiding the broker is not an option.
2. The AP registration **is with Parasram**, so accounts opened through Rajat Finance are
   Parasram accounts. Parasram's branding, branch identity, links, forms and apps come off
   the site; one plain-text line naming Parasram as the stockbroker, next to Rajat
   Finance's AP numbers, stays, because the AP rules require it. Its exact wording should
   be agreed with Parasram's compliance officer. The line is wired up in
   `src/config/brand.ts` and appears once the AP numbers are entered.
3. An AP may not give investment advice or research recommendations unless separately
   registered as a Research Analyst or Investment Adviser. Buy/sell calls, target prices
   and "recommended stocks" have to go or become clearly labelled data.

### Applicable rules

| Rule | Relevance | Key requirement |
|---|---|---|
| SEBI Authorised Person framework and exchange AP rules | Rajat Finance's own status | Name the stockbroker; show the AP registration; no separate broking identity; communications approved by the broker |
| SEBI (Research Analysts) Regulations, 2014 | Recommendations, research reports, AI analysis | Without RA registration: no buy/sell/hold calls or target prices |
| SEBI (Investment Advisers) Regulations, 2013 | Personalised suggestions | No individual advice for a fee or otherwise without IA registration |
| SEBI rules on association with unregistered persons (2024) | Why Parasram asked; also binds the new broker | The broker cannot be associated with content that gives unregistered advice or promises returns |
| AMFI distributor code (ARN) | Mutual fund pages | `ARN-35616` is Parasram's; MF transactions need Rajat Finance's own ARN |
| Digital Personal Data Protection Act, 2023 | Lead forms | Clear notice of what is collected and why, consent, a contact for withdrawal |
| Trade marks | Parasram's name and logo; "Rajat Finance" | Remove theirs; search the IP India register before adopting the new name and logo |

### Requirements

| # | Requirement | Status | Action |
|---|---|---|---|
| 1 | Parasram name, logo and links removed | Not met | Phase 1 |
| 2 | Parasram registrations removed (SEBI `INZ000220838`, MCX `INZ000033839`, CDSL DP `12058200`, NSDL DP `IN302365`, `IN-DP-47-2015`, AMFI `ARN-35616`, CIN `U67120DL1994PTC060726`) | Not met | Phase 1 |
| 3 | Parasram's compliance officer, `@sphpl.com` addresses, bank accounts and apps removed | Not met | Phase 1 |
| 4 | Broker name and Rajat Finance AP number shown on every solicitation page | Unknown | Needs the broker's name and the AP number |
| 5 | No buy/sell recommendations | Not met | Phase 3 |
| 6 | Grievance route: broker's investor charter and grievance contact, SEBI SCORES, SMART ODR | Partly met | SCORES and ODR links stay; charter and grievance contact come from the new broker |
| 7 | DPDP notice and consent on lead forms | Unknown | Phase 2 |
| 8 | "Rajat Finance" trade-mark search | Unknown | Before the logo goes live |

### Risk areas

| Risk | Severity | Mitigation |
|---|---|---|
| Soliciting accounts without naming the broker | High | Forms show the disclosure block; it stays empty and the forms stay off until filled |
| Recommendations by an unregistered entity | High | Remove calls and target prices; keep data, screens and education |
| Old Parasram content cached by Google | Medium | Request re-crawl through Search Console; 301 any removed URL |
| `sphpnp.com` reads as Parasram's initials | Medium | Plan the domain move; keep 301s permanent |
| Off-site profiles still in Parasram's name (Google Business, Instagram, Telegram, app stores) | Medium | Owner checklist below |

## What changes

### Stays (research and data platform)

Stock pages, screener, IPO tracker, GMP, IPO pipeline, F&O dashboard, FII/DII, global
markets, commodities, GIFT Nifty, movers, indices, 52-week tracker, all calculators,
learning articles, holidays, watchlist, portfolio. Only their branding changes.

### Rewritten as Rajat Finance enquiries or neutral information

| Page | Today | After |
|---|---|---|
| `/open-account` | Parasram demat account | Rajat Finance enquiry form, with the broker disclosure |
| `/apps` | Parasram trading apps and store links | The broker's apps once named; until then an explainer and an enquiry form |
| `/fund-transfer` | Parasram bank accounts | Removed account details; "contact us for your broker's payment details" |
| `/depository-services` | Parasram CDSL/NSDL DP | Neutral demat explainer and enquiry form |
| `/pricing`, `/brokerage-calculator` | Parasram plans | Generic calculator; plans come from the new broker |
| `/downloads` | Parasram KYC forms | Removed forms; enquiry form |
| `/mutual-funds` | Parasram ARN | Information and calculators; no ARN until Rajat Finance has one |
| `/investor-corner` | Parasram charter and grievance contacts | SEBI investor resources plus the broker's charter once named |
| `/about`, `/team`, `/careers` | Parasram history since 1970, awards, reviews | Rajat Finance story and team |
| `/learn/recommendations`, daily research, AI analysis | Calls and targets | Data-led views without calls |

### Removed outright

Parasram logos and photographs, certificates, awards, the company timeline, Google reviews
of the Parasram branch, links to `parasramindia.com`, `parasrammf.com`,
`money.parasramindia.com`, `webtrade.parasramindia.com`, `dashboard.parasramindia.com`
and `parasram.stockants.com`, and the `parasrampnp@gmail.com` inbox.

## Phases

1. **Identity.** One brand config (`src/config/brand.ts`) holds the name, contacts,
   logo and AP disclosure; every page reads it. Parasram items removed.
2. **Pages.** Broker pages rewritten as above; lead forms get the DPDP notice.
3. **Advice.** Recommendations and AI outputs reframed; disclaimers updated.
4. **Brand and UI.** Logo applied (favicons, OG images, header, footer), design tokens,
   page-level UI upgrade.
5. **Sources and features.** The data feeds in `docs/data-feeds.md` and the endpoint
   discovery results.
6. **Launch.** Build, prerender, sitemap, Search Console re-crawl, off-site checklist.

## Needed from Rajat Finance

- Legal name exactly as registered, and the entity type (proprietorship, firm, company)
- The stockbroker's name and its SEBI registration number
- Rajat Finance's AP registration number(s) with NSE / BSE / MCX
- Registered address, phone, email for the site and for grievances
- Any ARN, RA or IA registration held
- The domain to move to, when ready

## Off-site checklist (owner)

- Google Business Profile for the Panipat office: rename or create a Rajat Finance one
- Instagram `parasrampanipat`, Telegram channel, WhatsApp Business name
- Search Console and Bing Webmaster: re-crawl after launch
- Email: retire any `@sphpl.com` use; keep `@sphpnp.com` until the domain moves
