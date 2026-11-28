#!/usr/bin/env python3
"""Security log for the admin surface -> /var/www/admin/security.txt (stdout).

Who signed in, from where, and what they reached:
  - admin sign-ins (Authelia's authentication_logs: every attempt, success or not)
  - admin access by IP (nginx admin-access.log: user, tools, pages, device)
  - SSH and Webmin logins (journal)
  - unauthenticated hits on the admin ports, and the IPs fail2ban holds

Each IP carries its location and network from the DB-IP Lite databases in
/var/lib/sphpnp/geoip (jobs/geoip-update.sh; no visitor IP leaves the server) and its
reverse DNS. New sign-in events are appended to /var/log/sphpnp/security/YYYY-MM.log,
which is kept. A successful sign-in from an IP never seen before sends one ntfy alert.

Run by admin-reports.sh every 10 minutes as `deploy` (adm group: nginx logs and the
journal; owner of the Authelia database). `--selftest` checks the parsers.
"""
import datetime as dt
import glob
import gzip
import ipaddress
import json
import os
import re
import socket
import sqlite3
import subprocess
import sys
import urllib.request
from collections import defaultdict

AUTHELIA_DB = "/opt/sphpnp-tools/data/authelia/db.sqlite3"
ACCESS_LOGS = "/var/log/nginx/admin-access.log*"
GEOIP_DIR = "/var/lib/sphpnp/geoip"
STATE = "/var/lib/sphpnp/security-state.json"
ARCHIVE_DIR = "/var/log/sphpnp/security"
TOOLS_ENV = "/opt/sphpnp-tools/.env"
DAYS = 30

PORT_TOOL = {"443": "dashboard", "8443": "Gatus", "8444": "Glances", "8445": "Studio", "8447": "Dozzle",
             "8448": "PgHero", "8449": "changedetection", "8450": "service board", "8451": "pgAdmin", "8452": "Webmin"}

# Anchored to the whole message, with the IP taken from the end where sshd and Webmin put
# it: a client chooses the user name, and an unanchored match let a name such as
# "Accepted publickey for root from 9.9.9.9" read as a successful login. Only messages
# from these programs (journal SYSLOG_IDENTIFIER) are read at all.
SSH_IDENTS = {"sshd", "sshd-session"}
SSH_OK = re.compile(r"^Accepted (\w+) for (\S+) from (\S+) port \d+(?: ssh2.*)?$")
SSH_FAIL = re.compile(r"^(?:Invalid user (.*) from|Failed \w+ for (?:invalid user )?(.*) from|Connection (?:closed|reset) by (?:invalid|authenticating) user (.*)) (\S+) port \d+(?: ssh2| \[preauth\])*$")
WEBMIN = re.compile(r"^(Successful|Invalid|Failed|Non-existent) login as (.+) from (\S+)$")


def device(ua: str) -> str:
    """'Chrome on Windows' from a user agent; scanners and scripts say so."""
    if not ua or ua == "-":
        return "no user agent"
    if re.search(r"bot|crawl|spider|scan|curl|wget|python|go-http|zgrab|masscan|nmap|httpx", ua, re.I):
        return "script/scanner: " + ua[:40]
    browser = next((b for b, p in [("Edge", "Edg/"), ("Opera", "OPR/"), ("Chrome", "Chrome/"), ("Firefox", "Firefox/"), ("Safari", "Safari/")] if p in ua), "browser?")
    system = next((s for s, p in [("Android", "Android"), ("iPhone", "iPhone"), ("iPad", "iPad"), ("Windows", "Windows"), ("macOS", "Mac OS X"), ("Linux", "Linux")] if p in ua), "?")
    return f"{browser} on {system}"


def valid_ip(ip: str) -> bool:
    try:
        ipaddress.ip_address(ip)
        return True
    except ValueError:
        return False


def parse_journal(entries):
    """(time, source, user, ip, ok) for SSH and Webmin logins; failures too.

    `entries` are (iso time, SYSLOG_IDENTIFIER, MESSAGE). Failures are matched first,
    and a message whose IP is not an address is dropped.
    """
    out = []
    for ts, ident, msg in entries:
        row = None
        if ident in SSH_IDENTS:
            if m := SSH_FAIL.match(msg):
                row = (ts, "SSH", next(g for g in m.groups()[:3] if g is not None)[:40] or "?", m.group(4), False)
            elif m := SSH_OK.match(msg):
                row = (ts, f"SSH ({m.group(1)})", m.group(2), m.group(3), True)
        elif ident == "webmin" and (m := WEBMIN.match(msg)):
            row = (ts, "Webmin", m.group(2)[:40], m.group(3), m.group(1) == "Successful")
        if row and valid_ip(row[3]):
            out.append(row)
    return out


def read_journal(days: int):
    """(iso time, identifier, message) for sshd and Webmin, from the structured journal."""
    proc = subprocess.run(["journalctl", "--since", f"-{days} days", "-o", "json", "--no-pager",
                           "-g", "Accepted |Invalid user |Failed (password|publickey)|by (invalid|authenticating) user|login as ",
                           *[f"SYSLOG_IDENTIFIER={i}" for i in sorted(SSH_IDENTS | {"webmin"})]],
                          capture_output=True, text=True)
    entries = []
    for line in proc.stdout.splitlines():
        try:
            e = json.loads(line)
            msg = e.get("MESSAGE")
            if isinstance(msg, list):  # non-UTF-8 messages come as byte arrays
                msg = bytes(msg).decode("utf-8", "replace")
            ts = dt.datetime.fromtimestamp(int(e["__REALTIME_TIMESTAMP"]) / 1e6).astimezone().isoformat(timespec="seconds")
            entries.append((ts, e.get("SYSLOG_IDENTIFIER", ""), str(msg)))
        except (ValueError, KeyError, TypeError):
            continue
    return entries


class Geo:
    def __init__(self):
        self.city = self.asn = None
        try:
            import maxminddb  # python3-maxminddb
            for name in sorted(glob.glob(f"{GEOIP_DIR}/*.mmdb")):
                db = maxminddb.open_database(name)
                if "asn" in os.path.basename(name):
                    self.asn = db
                else:
                    self.city = db
        except Exception:
            pass

    def __call__(self, ip: str) -> str:
        parts = []
        try:
            c = self.city.get(ip) if self.city else None
            if c:
                city = (c.get("city") or {}).get("names", {}).get("en")
                region = ((c.get("subdivisions") or [{}])[0]).get("names", {}).get("en")
                country = (c.get("country") or {}).get("names", {}).get("en")
                parts.append(", ".join(p for p in (city, region, country) if p))
            a = self.asn.get(ip) if self.asn else None
            if a:
                parts.append(f"AS{a.get('autonomous_system_number')} {a.get('autonomous_system_organization', '')}".strip())
        except Exception:
            pass
        return " | ".join(p for p in parts if p) or "location unknown"


def rdns(ip: str, cache: dict) -> str:
    if ip not in cache:
        try:
            cache[ip] = socket.gethostbyaddr(ip)[0]
        except Exception:
            cache[ip] = ""
    return cache[ip]


def read_access_logs(since: dt.datetime):
    rows = []
    for name in glob.glob(ACCESS_LOGS):
        opener = gzip.open if name.endswith(".gz") else open
        try:
            with opener(name, "rt", errors="replace") as f:
                for line in f:
                    try:
                        r = json.loads(line)
                        if dt.datetime.fromisoformat(r["time"]) >= since:
                            rows.append(r)
                    except (ValueError, KeyError):
                        continue
        except OSError:
            continue
    return sorted(rows, key=lambda r: r["time"])


def notify(title: str, body: str) -> None:
    try:
        topic = next((l.split("=", 1)[1].strip() for l in open(TOOLS_ENV) if l.startswith("NTFY_TOPIC=")), "")
        if topic:
            req = urllib.request.Request(f"http://127.0.0.1:3005/{topic}", data=body.encode(), headers={"Title": title, "Tags": "lock"})
            urllib.request.urlopen(req, timeout=10).read()
    except Exception as e:
        print(f"(ntfy alert failed: {e})")


def main() -> None:
    now = dt.datetime.now().astimezone()
    since = now - dt.timedelta(days=DAYS)
    try:
        state = json.load(open(STATE))
    except (OSError, ValueError):
        state = {}
    # Known sign-in IPs per source, so a journal line can never pre-approve an IP for
    # Authelia (or the reverse).
    state.pop("known_ips", None)
    known_by = state.setdefault("known", {})
    names = state.setdefault("rdns", {})
    geo = Geo()
    where = lambda ip: f"{geo(ip)}{' | ' + rdns(ip, names) if rdns(ip, names) else ''}"

    con = sqlite3.connect(f"file:{AUTHELIA_DB}?mode=ro", uri=True)
    auth = con.execute("select id, time, successful, banned, username, remote_ip, request_uri from authentication_logs "
                       "where time >= ? order by id", (since.strftime("%Y-%m-%d"),)).fetchall()
    logins = parse_journal(read_journal(DAYS))
    # A source not seen before is seeded once from its full history, silently, so the
    # alerts start from what is already known rather than from an empty list.
    history = {"authelia": [(t[:19], ip) for _, t, ok, _, _, ip, _ in auth if ok and ip],
               "ssh": [(t, ip) for t, src, _, ip, ok in logins if ok and src.startswith("SSH")],
               "webmin": [(t, ip) for t, src, _, ip, ok in logins if ok and src == "Webmin"]}
    for source, items in history.items():
        if source not in known_by:
            seed = known_by[source] = {}
            for t, ip in sorted(items):
                seed.setdefault(ip, t)
    access = read_access_logs(since)

    # Archive new events (kept indefinitely) and alert on new IPs.
    os.makedirs(ARCHIVE_DIR, exist_ok=True)
    last_id = state.get("archived_auth_id", 0)
    last_journal = state.get("archived_journal_until", "")
    events = [(t[:19], "Authelia", u, ip or "?", bool(ok), "banned" if banned else "") for i, t, ok, banned, u, ip, _ in auth if i > last_id]
    events += [(t[:19], src, u, ip, ok, "") for t, src, u, ip, ok in logins if t > last_journal]
    for t, src, u, ip, ok, extra in sorted(events):
        with open(f"{ARCHIVE_DIR}/{t[:7]}.log", "a") as f:
            # Reverse DNS only for sign-ins: scanners send thousands of failures a month.
            f.write(f"{t}  {'OK  ' if ok else 'FAIL'}  {src:<16} {u:<12} {ip:<40} {where(ip) if ok else geo(ip)} {extra}\n")
        known = known_by.setdefault(src.split()[0].lower(), {})  # authelia | ssh | webmin
        if ok and ip not in known:
            known[ip] = t
            notify("New IP signed in", f"{u} via {src} from {ip}\n{where(ip)}\nhttps://admin.sphpnp.com/security.txt")
    state["archived_auth_id"] = max([last_id] + [a[0] for a in auth])
    state["archived_journal_until"] = max([last_journal] + [l[0] for l in logins])

    # Report.
    p = print
    p(f"Admin security log - generated {now:%F %T %Z}, last {DAYS} days")
    p(f"Archive: /var/log/sphpnp/security/  |  IP data: DB-IP Lite (db-ip.com, CC BY 4.0) and reverse DNS\n")

    p(f"== Admin sign-ins (Authelia): {sum(a[2] for a in auth)} ok, {sum(not a[2] for a in auth)} failed, {sum(a[3] for a in auth)} banned")
    for i, t, ok, banned, u, ip, uri in reversed(auth[-60:]):
        p(f"  {t[:19]}  {'OK  ' if ok else 'FAIL'}{' BANNED' if banned else ''}  {u:<12} {ip or '?':<16} {where(ip or '')}")
    fails = defaultdict(int)
    for a in auth:
        if not a[2]:
            fails[a[5]] += 1
    if fails:
        p("\n  Failed sign-ins by IP:")
        for ip, n in sorted(fails.items(), key=lambda x: -x[1])[:15]:
            p(f"    {n:>4}  {ip:<16} {where(ip)}")

    p("\n== Signed-in access by IP (nginx, admin ports)")
    by_ip = defaultdict(lambda: {"users": set(), "n": 0, "tools": set(), "first": "", "last": "", "ua": set()})
    probes = defaultdict(lambda: {"n": 0, "ports": set(), "last": "", "ua": ""})
    for r in access:
        if r.get("user"):
            s = by_ip[r["ip"]]
            s["users"].add(r["user"]); s["n"] += 1; s["tools"].add(PORT_TOOL.get(r.get("port", ""), r.get("port", "")))
            s["first"] = s["first"] or r["time"][:16]; s["last"] = r["time"][:16]; s["ua"].add(device(r.get("ua", "")))
        elif not str(r.get("uri", "")).startswith("/auth"):
            s = probes[r["ip"]]
            s["n"] += 1; s["ports"].add(r.get("port", "")); s["last"] = r["time"][:16]; s["ua"] = device(r.get("ua", ""))
    if not by_ip:
        p("  (none yet - the admin access log starts with this setup)")
    for ip, s in sorted(by_ip.items(), key=lambda x: x[1]["last"], reverse=True):
        p(f"  {ip:<16} {', '.join(sorted(s['users']))}  {s['n']} requests  {s['first']} -> {s['last']}")
        p(f"      {where(ip)}")
        p(f"      tools: {', '.join(sorted(s['tools']))}  |  {'; '.join(sorted(s['ua']))}")

    p("\n== SSH and Webmin logins (journal)")
    oks = [l for l in logins if l[4]]
    for t, src, u, ip, _ in reversed(oks[-40:]):
        p(f"  {t[:19]}  {src:<16} {u:<10} {ip:<16} {where(ip)}")
    bad = defaultdict(int)
    for l in logins:
        if not l[4]:
            bad[(l[1].split()[0], l[3])] += 1
    if bad:
        p(f"\n  Failed SSH/Webmin attempts by IP ({sum(bad.values())} total, top 15):")
        for (src, ip), n in sorted(bad.items(), key=lambda x: -x[1])[:15]:
            p(f"    {n:>5}  {src:<7} {ip:<16} {geo(ip)}")

    p("\n== Not signed in: hits on the admin ports (top 20 IPs)")
    for ip, s in sorted(probes.items(), key=lambda x: -x[1]["n"])[:20]:
        p(f"  {s['n']:>5}  {ip:<16} last {s['last']}  ports {','.join(sorted(s['ports']))}  {s['ua']}  |  {geo(ip)}")

    banned = subprocess.run(["sudo", "-n", "fail2ban-client", "banned"], capture_output=True, text=True).stdout.strip()
    p("\n== Currently banned by fail2ban")
    p("  " + (banned[:1500] or "(none or unavailable)"))

    p("\n== Known sign-in IPs by source (first seen); a new one triggers an ntfy alert")
    for source, ips in sorted(known_by.items()):
        for ip, t in sorted(ips.items(), key=lambda x: x[1]):
            p(f"  {source:<9} {t[:19]}  {ip:<16} {where(ip)}")

    state["rdns"] = dict(list(names.items())[-500:])
    tmp = STATE + ".tmp"
    json.dump(state, open(tmp, "w"))
    os.replace(tmp, STATE)


def selftest() -> None:
    t = "2026-11-28T19:20:01+05:30"
    entries = [
        (t, "sshd-session", "Accepted publickey for deploy from 202.12.103.67 port 5000 ssh2: ED25519 SHA256:x"),
        (t, "sshd-session", "Invalid user admin from 45.1.2.3 port 4000"),
        (t, "sshd", "Connection closed by authenticating user root 45.1.2.4 port 22 [preauth]"),
        (t, "webmin", "Successful login as root from 202.12.103.67"),
        (t, "webmin", "Invalid login as root from 45.1.2.5"),
    ]
    got = parse_journal(entries)
    assert got[0][1:] == ("SSH (publickey)", "deploy", "202.12.103.67", True), got[0]
    assert got[1][2:] == ("admin", "45.1.2.3", False), got[1]
    assert got[2][2:] == ("root", "45.1.2.4", False), got[2]
    assert got[3][1:] == ("Webmin", "root", "202.12.103.67", True), got[3]
    assert got[4][1:] == ("Webmin", "root", "45.1.2.5", False), got[4]
    # A client-chosen user name must never read as a success, or move the IP.
    forged = parse_journal([
        (t, "sshd-session", "Invalid user Accepted publickey for root from 9.9.9.9 port 1 from 45.1.2.6 port 22"),
        (t, "webmin", "Invalid login as x from 9.9.9.9 from 45.1.2.7"),
        (t, "sudo", "Accepted publickey for deploy from 9.9.9.9 port 1 ssh2"),
        (t, "sshd", "Accepted publickey for deploy from not-an-ip port 1 ssh2"),
    ])
    assert [(r[3], r[4]) for r in forged] == [("45.1.2.6", False), ("45.1.2.7", False)], forged
    assert device("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/145.0 Safari/537.36") == "Chrome on Windows"
    assert device("curl/8.5").startswith("script/scanner")
    print("selftest ok")


if __name__ == "__main__":
    selftest() if "--selftest" in sys.argv else main()
