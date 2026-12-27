// Reads pages with Blood Browser (infra/vps/blood/Dockerfile) in a throwaway container that can
// reach the network and nothing else. The jobs that use it keep Chromium as their fallback.
import { spawnSync } from "node:child_process";

const IMAGE = process.env.BLOOD_IMAGE ?? "";
const TIMEOUT_MS = 90_000;
const WAIT_MS = "60000";
const MAX_OUTPUT = 256e6;
const LOCKED = ["run", "--rm", "--cap-drop", "ALL", "--security-opt", "no-new-privileges", "--read-only", "--tmpfs", "/tmp:size=256m",
  "--memory", "1g", "--cpus", "2", "--pids-limit", "256", "-e", "HOME=/tmp"];

/** Whether this machine has it: the job scripts name the image only where it is built. */
export const hasBlood = (): boolean => IMAGE !== "";

function run(args: string[]): string {
  const seconds = String(Math.ceil(TIMEOUT_MS / 1000));
  const done = spawnSync("docker", [...LOCKED, IMAGE, "timeout", seconds, "blood-browser", ...args], { encoding: "utf8", maxBuffer: MAX_OUTPUT, timeout: TIMEOUT_MS + 15_000 });
  if (done.error) throw done.error;
  if (done.status !== 0) throw new Error(`Blood Browser exit ${done.status}: ${done.stderr.replace(/\s+/g, " ").slice(0, 200)}`);
  return done.stdout;
}

/** Asks the open page's own site for each path, one after the other, as the page itself would. */
export const fetchScript = (paths: string[], headers: Record<string, string>): string => `(async () => {
  const answers = {};
  for (const path of ${JSON.stringify(paths)}) {
    try {
      const res = await fetch(path, { headers: ${JSON.stringify(headers)} });
      answers[path] = res.ok ? await res.json() : null;
    } catch { answers[path] = null; }
  }
  return JSON.stringify(answers);
})()`;

/** What `eval` prints is the script's value as JSON, and that value is JSON itself. */
export function answersIn(printed: string): Map<string, unknown> {
  const text: unknown = JSON.parse(printed);
  if (typeof text !== "string") throw new Error("Blood Browser printed no answers");
  return new Map(Object.entries(JSON.parse(text) as Record<string, unknown>));
}

/** Every path's JSON, null for one that did not answer. (`run` would cut an answer at 64 KB.) */
export const jsonThroughBlood = (page: string, paths: string[], headers: Record<string, string>): Map<string, unknown> =>
  answersIn(run(["eval", "--timeout-ms", WAIT_MS, "--script", fetchScript(paths, headers), page]));

/** A page's markup once something matches the selector. */
export const htmlThroughBlood = (url: string, selector: string, userAgent: string): string =>
  run(["html", "--wait-selector", selector, "--timeout-ms", WAIT_MS, "-A", userAgent, url]);
