#!/usr/bin/env bash
# Company logos for every stock with a website on file: fetched from each company's own
# homepage, re-encoded to 128px WebP, written to /var/www/sphpnp-data/logos for nginx to
# serve at /logos/<SYMBOL>.webp (plus logos/ipo.json for listed IPOs). Kept outside the
# release folders so a site deploy never drops them. Logos refresh after 30 days and
# misses retry after 7, so after the first week a nightly run is small.
# See scripts/host-company-logos.mts.
set -euo pipefail
# nginx (www-data) serves these files, so they must be world-readable: the deploy
# user's default umask (007) left them 660 and every logo 403'd on the first run.
umask 022
cd /opt/sphpnp/app
export SUPABASE_ANON_KEY=$(grep '^ANON_KEY=' /opt/supabase/.env | cut -d= -f2-)
mkdir -p /var/log/sphpnp-sync /var/www/sphpnp-data/logos
node --experimental-strip-types --no-warnings scripts/host-company-logos.mts 2>&1 \
  | sed "s/^/$(date '+%F %T') host-company-logos /" | cut -c1-900 >> "/var/log/sphpnp-sync/$(date +%F).log"
