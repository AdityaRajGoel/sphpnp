import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = resolve("infra/vps/jobs/heartbeat.sh");
const MONITOR = "https://monitor.test/abc";
let dir: string;

/** Stands in for curl: answers each check from a list of status codes, one a call, and notes what the monitor is told. */
const FAKE_CURL = `#!/usr/bin/env bash
url="" body=""
while [ $# -gt 0 ]; do case "$1" in --data-raw) body=$2; shift ;; https://*) url=$1 ;; esac; shift; done
case "$url" in
  ${MONITOR}*) echo "$url $body" >> "$DIR/told" ;;
  *www.sphpnp.com*) list=site ;;
  *) list=api ;;
esac
[ -n "\${list:-}" ] || exit 0
head -1 "$DIR/$list"; sed -i.bak 1d "$DIR/$list"
`;

function beat(site: string[], api: string[]): string[] {
  writeFileSync(join(dir, "site"), site.join("\n") + "\n");
  writeFileSync(join(dir, "api"), api.join("\n") + "\n");
  execFileSync("bash", [SCRIPT], { env: { ...process.env, DIR: dir, PATH: `${dir}:${process.env.PATH}`, HEARTBEAT_URL_FILE: join(dir, "url"), HEARTBEAT_RETRY_SECONDS: "0" } });
  const told = join(dir, "told");
  return existsSync(told) ? readFileSync(told, "utf8").trim().split("\n").map((l) => l.trim()) : [];
}

describe("the heartbeat to the outside monitor", () => {
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "heartbeat-"));
    writeFileSync(join(dir, "curl"), FAKE_CURL);
    chmodSync(join(dir, "curl"), 0o755);
    writeFileSync(join(dir, "url"), `${MONITOR}\n`);
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("reports up when the site and the API answer", () => {
    expect(beat(["200"], ["200"])).toEqual([MONITOR]);
  });

  it("asks again before reporting down: one slow answer during a build is not an outage", () => {
    expect(beat(["200", "200"], ["000", "200"])).toEqual([MONITOR]);
  });

  it("reports down, with what failed, when the second try fails too", () => {
    expect(beat(["200", "200"], ["000", "503"])).toEqual([`${MONITOR}/fail site=200 api=503`]);
  });

  it("does nothing without a monitor address", () => {
    writeFileSync(join(dir, "url"), "");
    expect(beat(["500"], ["500"])).toEqual([]);
  });
});
