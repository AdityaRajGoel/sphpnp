# Notice: what the licences do and do not cover

| Material | Licence |
|---|---|
| Source code (`src/`, `scripts/`, `supabase/`, `infra/`, config files) | [AGPL-3.0-or-later](LICENSE) |
| Components adapted from shadcn/ui and Animate UI (`src/components/ui/`) | MIT (original parts) and AGPL-3.0-or-later (our changes) |
| Documentation (`README.md`, `docs/`, guides) | [CC BY 4.0](LICENSE-docs.md) |
| Brand assets, names and regulatory identifiers (below) | Not licensed. All rights reserved. |
| Market and economic data | Belongs to its publishers (below) |

## Brand assets, names and trade marks

Not covered by either licence:
- the names **Rajat Finance**, **Shri Parasram Holdings**, **Parasram India** and **sphpnp**;
- the logos, wordmarks and marks in `src/assets/brand/`, `src/assets/logo*`, `public/` icons and
  social images;
- photographs of people, offices and events.

## Regulatory identifiers: remove them before you deploy a fork

The code contains the SEBI, exchange, depository and AMFI registration numbers, compliance-officer
details and disclosures of Shri Parasram Holdings Pvt. Ltd. and its Authorised Person, Rajat Finance.
They identify a regulated intermediary.

**If you deploy this code, remove or replace them** (see `src/config/brand.ts`, the footer, the Investor
Corner and the policy pages). Do not present your site as Rajat Finance, Shri Parasram Holdings or
any SEBI-registered intermediary, and do not use these names or marks in a way that suggests
endorsement.

## Market and economic data

Data the site fetches, stores or displays belongs to its publishers: NSE, BSE, MCX, NCDEX, SEBI,
RBI, AMFI, MoSPI, FBIL, the companies filing it, and others. The licences here cover the code
that fetches and presents it, not the data. Check each publisher's terms before you redistribute
their data.

## Third-party software

Dependencies keep their own licences; see `package.json` and each package's licence.

## Not investment advice

Nothing in this repository or on the site is investment advice or a recommendation to buy or
sell any security.
