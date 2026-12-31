# sphpnp VPS

Self-hosted backend and website for sphpnp.com on a single Contabo VPS. The hosted
Supabase project and Vercel are retired; the app and its build use api.sphpnp.com.

| | |
|---|---|
| Host | Contabo KVM, 4 vCPU AMD EPYC, 7.8 GB RAM, 100 GB SSD |
| OS | Ubuntu 24.04 LTS |
| Admin user | `deploy` (SSH key only; root login disabled) |

## What runs

```
Visitors ──► nginx + Let's Encrypt (ufw: 22, 80, 443, 8443-8450; certbot.timer renews)
   www.sphpnp.com     ── production prerendered build  (/var/www/sphpnp/current)
   sphpnp.com         ── 301 to www
   staging.sphpnp.com ── 301 to www.sphpnp.com (retired site; its cert covers api)
   api.sphpnp.com     ── /rest /auth /storage /functions /graphql only
                           │
   Supabase Docker Compose in /opt/supabase (every port bound to 127.0.0.1)
     gateway ─► auth · PostgREST · storage · edge functions · realtime
     Supavisor ─► Postgres 17          Studio: SSH tunnel only
   cron (/etc/cron.d/sphpnp-sync) ─► jobs/sync.sh ─► local functions
```

## Phases

1. **Base server** - `bootstrap/` scripts below - done
2. **Backend stack** - self-hosted Supabase (`supabase/`) - done
3. **Data** - production roles, schema, data, storage files, `post-restore.sql` - done
4. **Jobs** - `jobs/`: every GitHub sync workflow as a cron entry - done
5. **Backups** - daily on the server - done; off-server copy once an `offsite` rclone remote exists
6. **Verification and cutover** - compared against Supabase; DNS moved 15 September 2026 - done
7. **Web hosting** - `www.sphpnp.com` served from the VPS - done

## Deploying the website

```sh
rsync -az --delete --exclude node_modules --exclude dist --exclude .git --exclude '.env*' ./ sphpnp-vps:/opt/sphpnp/app/
ssh sphpnp-vps 'cd /opt/sphpnp/app && npm ci && ANON=$(grep ^ANON_KEY= /opt/supabase/.env | cut -d= -f2-) \
  && VITE_SUPABASE_URL=https://api.sphpnp.com VITE_SUPABASE_PUBLISHABLE_KEY="$ANON" npm run build'
ssh sphpnp-vps /opt/sphpnp/jobs/deploy-site.sh   # validates dist/, publishes it, keeps 5 releases
```

`jobs/deploy-site.sh` refuses a build missing `index.html`, `404.html`, the IPO shell, the
sitemap or robots.txt, or with fewer than 300 prerendered pages. Roll back by pointing
`/var/www/sphpnp/current` at an older folder in `/var/www/sphpnp/releases`.

`npm run build` also writes the sitemap and prerenders every page (no build time limit on
the VPS). `nginx/sphpnp-com.conf` and `nginx/sphpnp-headers.conf` carry the redirects, clean
URLs and security headers that used to live in `vercel.json`.

## Nightly rebuild and performance

`jobs/build-site.sh` runs at 04:30 IST: `npm run build` (sitemap, prerender of every page,
IndexNow), then `deploy-site.sh`. A failed build or a rejected `dist/` leaves the live site
as it was; the result is logged to the day's sync log. The prerender refuses any page
captured before its `<head>` (title, description, canonical, JSON-LD) was written.

`nginx/sphpnp-00-map-hash.conf` goes in `/etc/nginx/conf.d/` under that name: it sizes the
hash for every `map` (the generated stock-redirect map is past nginx's default) and must load
before any file that defines a map, which its "00" prefix ensures.

nginx serves HTTP/2 on every TLS listener. `deploy-site.sh` writes `.br` and `.gz` copies of
every text file and nginx serves them with `brotli_static` / `gzip_static` (brotli modules:
`libnginx-mod-http-brotli-static`, `libnginx-mod-http-brotli-filter`). HTML is cached for 5
minutes with background revalidation, images and video for a week, and hashed `/assets`
for a year. `/sw.js` is sent as `no-cache`: it is what tells a returning visitor about a new release.

### Cloudflare (nameservers moved 29 Dec 2026)

Visitors are mostly in India and the server is in Europe, so `www` goes through Cloudflare's free
proxy. `nginx/cloudflare-realip.conf` (live as `/etc/nginx/conf.d/sphpnp-cloudflare-realip.conf`) restores the visitor IP from
`CF-Connecting-IP` for Cloudflare ranges only, so rate limits and logs keep working. The server
reaches its own names through `/etc/hosts`, so the prerender and the sync jobs never leave it.

Settings to keep in the dashboard:

1. **Proxied (orange):** `sphpnp.com`, `www`, `dashboard`, `staging`, `mail` and `webmail`. **DNS only
   (grey):** `api` (some jobs on GitHub run past Cloudflare's 125 seconds, and its answers are not
   cached), and `admin` (ports 8444 to 8452 are not ports Cloudflare proxies).
   There is no `*` record: an unknown name must not resolve.
2. **SSL/TLS mode Full (strict):** the origin has Let's Encrypt certificates.
3. **Off:** Email Address Obfuscation (it rewrites every address in the prerendered pages), Bot Fight
   Mode (it adds a script to every page and can stop our own GitHub jobs), Precursor (the same kind
   of script), and Web Analytics (our Content-Security-Policy blocks its script, which logs an
   error on every page). The managed ruleset, DDoS protection and Browser Integrity Check stay on.
   With Bot Fight Mode off its script was still added and set a `cf_clearance` cookie, and the free
   plan has no switch for it: pages therefore send `no-transform`, which Cloudflare obeys.
4. **Browser Cache TTL:** Respect Existing Headers.
5. **One Cache Rule** for `http.host eq "www.sphpnp.com"` and not `starts_with(http.request.uri.path, "/api/")`:
   eligible for cache, edge TTL "use cache-control header if present, bypass cache if not".
   Without it Cloudflare fetches every page from Europe. Pages send `max-age=300` and may be served
   stale for one hour more while Cloudflare fetches the new one, so a release shows within about an hour; errors and the private pages send `no-cache`.
6. **One Redirect Rule** sends `mail` and `webmail` to Zoho's sign-in page. It only works while both
   names are proxied. Their address, `192.0.2.0`, is Cloudflare's placeholder: no server is behind them.

**The site's data also goes through Cloudflare:** `www` serves `/rest/v1/` and `/functions/v1/` from the
same gateway as `api`, and the browser uses them (`src/lib/site-fetch.ts`). On its own address a page asks
no CORS permission before each call and opens no second connection: from an Airtel line on 29 Dec 2026 a
stock page had half its data after 2.3 seconds instead of 3.3. Cloudflare may not keep these answers.
If `www` answers with a web page saying 403 or 404 (a filter, or a server without the route), the browser
goes to `api` for the rest of the visit.

**Which city answers** is the visitor's internet provider's choice, not a setting. Measured on 29 Dec 2026:
ACT, Excitel and BSNL reach Cloudflare in India (1 to 48 ms), Jio took 85 ms, and Airtel goes to Marseille
(139 to 184 ms; the server itself is 222 ms away). `https://www.sphpnp.com/cdn-cgi/trace` shows it as `colo`.

Mail is at Zoho (India): MX `mx.zoho.in`, `mx2.zoho.in`, `mx3.zoho.in`; SPF includes `zohomail.in`; DKIM
selector `zmail`; `_autodiscover._tcp` points to `autodiscover.zoho.in`.

fail2ban bans still land in iptables by visitor IP, which does nothing for proxied
traffic; nginx's own limits and Cloudflare's filtering cover it.

## Ops tools and admin panel

Everything here is free, open-source and has no accounts of its own: the only login is
the admin sign-in on `admin.sphpnp.com`, served by Authelia (`tools/authelia/`).

- nginx asks Authelia about every request to the dashboard and to ports 8443-8445
  (`nginx/authelia-location.conf`, `nginx/authelia-authrequest.conf`). Without a session
  it redirects to `https://admin.sphpnp.com/auth/` and back after sign-in.
- One session cookie covers every admin port. It ends after 1 hour idle or 12 hours
  (7 days with "Remember me"). **Log out** on the dashboard
  (`https://admin.sphpnp.com/auth/logout`) signs out of all of them.
- 5 wrong passwords in 10 minutes lock the account for an hour.
- The user and its argon2 password hash are in `/opt/sphpnp-tools/authelia/users.yml`
  (mode 600). The session, storage and JWT secrets are in `authelia/secrets/`, generated
  once. Neither is in git. To change the password:
  `printf '%s\n' 'NEW-PASSWORD' | bash tools/setup.sh --set-admin-password aditya`.
- ntfy (8446) stays outside the login because the phone app cannot sign in.

`tools/` runs in a separate Compose project (`/opt/sphpnp-tools`); install or update with
`bash tools/setup.sh`, which also removes tools no longer in the file.

| Tool | Does | Where |
|---|---|---|
| Gatus | uptime, response time and certificate checks (`tools/gatus.yaml`), status page | `https://admin.sphpnp.com:8443` |
| ntfy | push alerts from Gatus; no account, the topic in `/opt/sphpnp-tools/.env` is the key | ntfy app, server `https://admin.sphpnp.com:8446` |
| Glances | live CPU, memory, disk, network and containers | `https://admin.sphpnp.com:8444` |
| Supabase Studio | database, auth users, storage (nginx adds Studio's own credentials) | `https://admin.sphpnp.com:8445` |
| GoAccess | traffic from the nginx logs: today (every 10 min) and one report per day | `https://admin.sphpnp.com/traffic-today.html`, `/traffic/` |
| Browser errors | `src/lib/client-errors.ts` posts to `/api/client-error`; nginx logs it | `https://admin.sphpnp.com/client-errors.txt` |
| Security log | admin sign-ins (Authelia), access by IP with user, tool and device, SSH and Webmin logins, scanners, fail2ban bans; city and network per IP from DB-IP Lite (offline, `jobs/geoip-update.sh` monthly); new sign-ins archived to `/var/log/sphpnp/security/` (kept); a sign-in from a new IP sends an ntfy alert (`jobs/security-report.py`, every 10 min) | `https://admin.sphpnp.com/security.txt` |
| Webmin | server administration; listens on 127.0.0.1:10000, its own login after Authelia | `https://admin.sphpnp.com:8452` |
| Service board | every service on one page with live status (Homepage; Gatus, Glances and container widgets) | `https://admin.sphpnp.com:8450` |
| Deployments | list the built releases, switch the live one, start a rebuild | dashboard, `https://admin.sphpnp.com/` |
| Dozzle | live container logs in the browser (read-only docker socket) | `https://admin.sphpnp.com:8447` |
| PgHero | slow queries, missing indexes, table bloat (`pg_stat_statements` is preloaded) | `https://admin.sphpnp.com:8448` |
| changedetection.io | watches pages with no API (circulars, notices) and records what changed | `https://admin.sphpnp.com:8449` |
| lychee | nightly broken-link crawl of the sitemap (`jobs/link-check.sh`) | `https://admin.sphpnp.com/link-check.txt` |
| Authelia | sign-in, sign-out and lockout for everything above | `https://admin.sphpnp.com/auth/` |
| Status | last build, live release, last backup, failed syncs, disk, memory | `https://admin.sphpnp.com/status.txt` |

The dashboard (`admin/index.html`, served from `/var/www/admin`) shows who is signed in, a
Log out button, the Gatus checks live (`/status-api/`), build, backup and disk summaries,
and links to every tool.

`jobs/admin-reports.sh` (every 10 minutes) writes the static reports. vnStat keeps
bandwidth history (`vnstat` on the server).

### Deployments (rollback and rebuild from the panel)

`tools/deploy-api` is a small Node service (`/opt/sphpnp/deploy-api/server.mjs`, unit
`sphpnp-deploy-api.service`) that the dashboard calls through `nginx /deploy-api/`. It
lists the releases under `/var/www/sphpnp/releases`, switches the live one, and starts a
rebuild. Publishing is a symlink swap and `/var/www/sphpnp` is owned by `deploy`, so
**none of this needs root** - but a static page cannot swap a symlink, and this is the
smallest thing that can.

What it deliberately cannot do: run a shell, touch the docker socket, or accept a path.
A release name must match `YYYYmmdd-HHMMSS` *and* exist in the releases directory, so
`../../etc` is rejected before anything is opened. State-changing calls require this
site's own `Origin` and a JSON content type, so another site cannot post to it using the
visitor's session. Every switch and rebuild is logged to the day's sync log with the name
Authelia authenticated, and raises an ntfy alert.

Switching takes effect on the next request - nginx has no `open_file_cache`, so there is
no reload and no downtime (verified: the site answered 200 throughout a switch). A
rebuild runs under the same `flock` as the 04:30 cron job, so the two can never overlap.
`KEEP=3` in `deploy-site.sh` sets how many releases stay available to roll back to.

Install or update (listens on `127.0.0.1:3009` only):

```bash
sudo install -D -m 644 -o deploy -g deploy infra/vps/tools/deploy-api/server.mjs /opt/sphpnp/deploy-api/server.mjs
sudo install -m 644 infra/vps/tools/deploy-api/sphpnp-deploy-api.service infra/vps/tools/deploy-api/sphpnp-build.service infra/vps/tools/deploy-api/sphpnp-build.path /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now sphpnp-deploy-api sphpnp-build.path
sudo systemctl restart sphpnp-deploy-api   # after changing server.mjs
```

The unit runs as `deploy` with `NoNewPrivileges`, `PrivateDevices`, `ProtectSystem=full`,
kernel/cgroup protection and `MemoryMax=192M`. `PrivateTmp` is deliberately off: the
build lock lives in `/tmp` and must be the same file the cron job locks.

### Container hardening

Every image in `tools/docker-compose.yml` is pinned to a version (or to a digest, where
the project publishes no usable version tag: PgHero and lychee). `:latest` meant a bad
upstream push would land silently on the next restart.

Where a tool tolerates it, the container runs with a read-only root filesystem, a
`tmpfs` for the few paths it must write, every Linux capability dropped, and
`no-new-privileges`: Authelia, Gatus, ntfy, Dozzle and PgHero. changedetection.io keeps a
writable filesystem (it unpacks state outside its volume) and Glances keeps its
capabilities (it reads host processes and the docker socket); both still run with
`no-new-privileges`. Docker applies the `docker-default` AppArmor profile, and AppArmor
is enabled on the host.

`jobs/image-scan.sh` (Sunday 05:40 IST) scans every running image with Trivy - run from
its own container, nothing installed on the host - and reports HIGH and CRITICAL issues
that have a fix available, at `https://admin.sphpnp.com/image-scan.txt`. Only critical
findings raise an ntfy alert.

## MCP gateway

`anythingmcp/` (`/opt/sphpnp-anythingmcp`) exposes the IPO, fundamentals and forecast
tables to AI clients as read-only MCP tools, through the `mcp_reader` role. Not installed
yet; see [`anythingmcp/README.md`](anythingmcp/README.md).

## Logs and errors

- `jobs/logs-archive.sh` (00:20 IST): each container's logs for the previous day, gzipped, in
  `/var/log/sphpnp/containers/<date>/` (90 days), nginx error lines in
  `/var/log/sphpnp/nginx/` (90 days), and one digest of container errors, nginx errors,
  failed syncs and failed builds in `/var/log/sphpnp/errors/<date>.log` (365 days).
- `jobs/traffic-report.sh` (00:40 IST): GoAccess HTML report in `/var/log/sphpnp/traffic/`.
- Sync, backup and build results: `/var/log/sphpnp-sync/<date>.log`; build output in
  `/opt/sphpnp/build-logs/`.
- Browser errors: `/var/log/nginx/client-errors.log` (JSON lines), counted in the daily digest
  and listed at `https://admin.sphpnp.com/client-errors.txt`.

## Firewall and rate limits

- ufw: 22 (rate-limited), 80, 443 and 8443-8452 (admin tools behind the Authelia sign-in; 8446
  is ntfy's push endpoint, the only one open). Docker
  ports are all on 127.0.0.1, which ufw cannot see, so nothing else is reachable. The
  host-network tools bind loopback too: Homepage via `HOSTNAME: 127.0.0.1` (Next.js
  otherwise takes 0.0.0.0:3010) and Glances with `--disable-autodiscover` (it opened mDNS
  on udp 5353). Check with `sudo ss -tulpn | grep -v 127.0.0` - only sshd and nginx.
- Contabo Firewall (free, https://new.contabo.com/network/firewall, Network Services →
  Firewall; its login can differ from my.contabo.com) filters before traffic reaches the
  VPS. Inbound only: outgoing traffic is never filtered. A permanent DROP rule blocks
  everything not allowed, and rules apply the moment the VPS is assigned, so add the rules
  first: TCP 22, 80, 443, 8443-8452, source "Any" (one rule covers IPv4 and IPv6). ufw
  stays as the on-server layer. Lock-out recovery: disable the firewall in the panel (X
  under Quick Action); the panel is reachable whatever the rules say.
- BBR congestion control (`/etc/sysctl.d/61-sphpnp-bbr.conf`, `tcp_bbr` in
  `/etc/modules-load.d/bbr.conf`): most visitors are in India and the server is in Europe,
  where cubic backs off hard on packet loss.
- fail2ban (`security/fail2ban-nginx.local`): `sshd`, `recidive`, `nginx-botsearch`
  (vulnerability scanners) and `nginx-limit-req`. Wrong admin passwords are handled by
  Authelia's own lockout.
- `nginx/default-server.conf` answers anything addressed to the bare IP or an unknown
  hostname: port 80 closes the connection (444) and port 443 refuses the TLS handshake.
  Without it the first server block in file order (admin.conf) took those requests, and
  every scanner hit ran the admin login check against a hostname Authelia has no session
  for - about 1,700 error 500s a day.
- nginx rate limits (`nginx/rate-limits.conf`) were sized from real traffic: a stock page
  fires 21-40 API requests in a second and mobile users share IPs, so the API allows 50 r/s
  with a burst of 300 per IP. The VPS's own addresses are exempt; the prerender calls the
  API through its public hostname and was otherwise throttled into failed builds.
- The same file slows two crawlers to 12 pages a minute each: ShapBot, and an unnamed scraper that uses one Linux browser
  from a proxy pool. The second rule leaves out India and anyone who arrives from a link. If it changes its browser, change
  the pattern there; the test in `src/test/crawler.test.ts` lists who must never be slowed.
- Visits from robots are answered as if saved and dropped before the database (`$sphpnp_uncounted_visit`, same file, used by
  both `www` and `api`), because some robots hide their name from the page. `src/test/page-tracking.test.ts` lists the cases.
- Changing a zone's key or size needs `systemctl restart nginx`: a reload fails and nginx
  keeps the old config even though `nginx -t` passes. Check `error.log` after reloads.

## Edge function auth

Self-hosted Supabase applies one `FUNCTIONS_VERIFY_JWT` setting to every function (hosted
Supabase reads `verify_jwt` per function from `supabase/config.toml`). It stays `false`:
`telegram-webhook` receives Telegram's calls without a JWT, and the anon key a JWT check
would demand is public anyway. Functions that matter guard themselves: `sync-*` and
`ingest-forecasts` with `SYNC_SECRET`, admin functions with `ADMIN_PASSWORD` and a lockout,
`telegram-webhook` with its secret token, and `ai-stock-analysis` with its rate limiter.

`ai-stock-analysis` has two limits, both in `check_ai_rate_limit` and both failing open on a
database error: 20 requests a minute per visitor IP, and a site-wide budget of provider calls
per Indian calendar day (`AI_DAILY_CAP` in `functions.env`, default 100; the busiest day before
it, 13 Dec 2026, had 15). A report already made today is served from cache and never counts.
Past the budget, visitors are told it resets at midnight IST. Changing `AI_DAILY_CAP` needs
the edge-functions container recreated, not just restarted.

New accounts are off (`DISABLE_SIGNUP=true` in `/opt/supabase/.env`, set by
`supabase/configure.sh`): the site has no visitor accounts and the one staff account signs in
as before. Applying it: `docker compose up -d --no-deps auth` in `/opt/supabase`.

## Backups

`jobs/backup.sh` runs at 03:15 IST into `/var/backups/sphpnp/<date-time>/`: the whole
database (`pg_dump -Fc`, verified with `pg_restore --list`), roles, uploaded files, and the
config and secrets (`.env`, `functions.env`, nginx, cron), with SHA256SUMS. Seven days are
kept. To copy backups off the server, create an encrypted rclone remote named `offsite`
(crypt over Backblaze B2); the script picks it up automatically and keeps 30 days there.
Until then every copy is on the same disk. Contabo's Auto Backup add-on (paid, daily,
10 days, stored off the host) is the no-setup alternative for whole-server restores.

Restore: `pg_restore -U postgres -d postgres --clean --if-exists postgres.dump` inside
`supabase-db`, then untar `storage.tar.gz` into `/opt/supabase/volumes`.

## Restoring production data

`supabase db dump` only covers `public`, and storage files are not in the database, so a
restore is four steps:

1. Roles, then schema, then data (`db dump --linked --dry-run` scripts run on the server).
2. `supabase/post-restore.sql` - the signup trigger on `auth.users` and the storage policies.
3. Storage files - download each `storage.objects` row from the old project's public URL
   and upload it to `http://127.0.0.1:8000/storage/v1/object/<bucket>/<name>` with the
   service role key and `x-upsert: true`.
4. Check: table counts, `pg_policies` for `public` and `storage`, one public object URL.

## Jobs

`jobs/sphpnp-sync.cron` is copied to `/etc/cron.d/sphpnp-sync`; the server clock is IST.
Logs go to `/var/log/sphpnp-sync/YYYY-MM-DD.log` (two weeks kept).

| Script | Does |
|---|---|
| `sync.sh` | calls a sync function (`once`, `repeat`, `loop`, `market-data`, `market-backfill`) |
| `blood-image.sh` | builds the pinned Blood Browser image once and prints its name; `ipo-browser.sh` and `host-mcx.sh` use Chromium without it |
| `ipo-browser.sh` | Render of InvestorGain + Chittorgarh (Blood Browser, else Playwright), posted to `sync-ipos`. Since 27 Oct 2026 the fallback: `sync-ipos` reads both sites' JSON APIs and uses these rows only for a source whose API returned nothing |
| `mospi.sh` | MoSPI via Node (legacy TLS): headline CPI/IIP/WPI to `sync-market-data`, then GDP, prices, output and jobs in detail to `sync-economy` |
| `kronos.sh` | weekly Kronos forecast (Python venv in `/opt/sphpnp/kronos-venv`) |

`sync-stock-statements` runs profile-only at 07:25, 13:25 and 20:25 (18 IndianAPI requests a
day, ~340 a month for ~505 stocks on a 45-day refresh); statements come from screener.in. Set `STATEMENTS_PROFILE_ONLY=0` to
fetch IndianAPI statements again (six requests a symbol).

## Bootstrap (phase 1)

Idempotent; safe to re-run. Run as root, in order:

```sh
scp -r infra/vps/bootstrap root@HOST:/root/
ssh root@HOST 'bash /root/bootstrap/01-base-system.sh'
ssh root@HOST 'bash /root/bootstrap/02-docker.sh'
ssh root@HOST 'bash /root/bootstrap/03-tooling.sh'
ssh root@HOST 'bash /root/bootstrap/04-access.sh'
# verify:  ssh deploy@HOST 'sudo -n true && docker ps'
ssh root@HOST 'bash /root/bootstrap/05-ssh-lockdown.sh'   # disables root + password login
```

After step 05, connect as `deploy`. If SSH is ever unreachable, use the VNC console in
the Contabo control panel.

| Script | Does |
|---|---|
| `01-base-system.sh` | hostname, IST timezone, full upgrade, base packages, 4 GB swap, sysctl hardening, journald cap, unattended security updates, chrony, auditd |
| `02-docker.sh` | Docker Engine + Compose plugin from Docker's repo, log rotation, live-restore |
| `03-tooling.sh` | Node 22, PostgreSQL 17 client, Supabase CLI, Deno, nginx + brotli modules, certbot (auto-renew), brotli/pigz, cloudflared, rclone, age, Chromium libraries for the prerender (Caddy installed but disabled) |
| `04-access.sh` | `deploy` user with key login, ufw (SSH only, rate-limited), fail2ban |
| `05-ssh-lockdown.sh` | key-only SSH, no root login, `AllowUsers deploy` |
