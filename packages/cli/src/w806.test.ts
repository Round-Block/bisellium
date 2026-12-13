/**
 * packages/cli/src/w806.test.ts — W-806 (studio/briefs/W-806.md): a done or halted opus leaves the queue. Rows:
 * b1 check's `queue.released` refuses a done or halted opus ranked in `next` or held by a lane (and the real studio has
 * none); b2 a done perform removes the ranked line and clears the lane in its own commit, which check passes (a queue.yml
 * the release cannot edit refuses the done before any write); b3 a halt moves the line to the end of `halted:` and clears
 * the lane (the same refusal for the halt); b4 `lesson.evidence` refuses a cited path git does not track.
 * Select one row with --test-name-pattern='^W-806-b<n>\s'. In test:suite and test:record (b1 reads the real studio).
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { checkStudio, type Finding } from "./check.js";
import { RULE_IDS } from "./rules/ids.js";
import { laneLines, readQueue } from "./queue.js";
import { OPUS, MAIN, REPO_ROOT, SETUP_ENV, TSX, T, cli, commit, ensureMaster, expectStep, git, mergedList, next, put, ran, recordText, scenario, world } from "./next-world.test.js";

const REPO = REPO_ROOT;
const SAMPLE = join(REPO, "examples", "sample-studio");
const NOW = new Date("2026-10-02T12:00:00.000Z");
const dirs: string[] = [];
after(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});
/** A temp copy of examples/sample-studio (W-001 done, W-002 building, W-003 verifying, W-006 greenlit, W-007 backlog). */
function sample(tag: string): string {
  const dir = mkdtempSync(join(tmpdir(), `w806-${tag}-`));
  dirs.push(dir);
  cpSync(SAMPLE, join(dir, "studio"), { recursive: true });
  return join(dir, "studio");
}
const queueFindings = (studio: string, repo?: string): Finding[] => checkStudio(studio, NOW, repo === undefined ? {} : { repo }).findings.filter((f) => f.rule.startsWith("queue."));
const setState = (studio: string, id: string, from: string, to: string): void => {
  const p = join(studio, "opera", `${id}.md`);
  const text = readFileSync(p, "utf8");
  assert.ok(text.includes(`state: ${from}\n`), `${id} fixture is ${from}`);
  writeFileSync(p, text.replace(`state: ${from}\n`, `state: ${to}\n`));
};
/** A REAL bisellium verb in `cwd`, its exit and output kept (never thrown). */
function bis(cwd: string, args: string[]): { status: number | null; out: string; err: string } {
  const r = spawnSync(process.execPath, ["--import", TSX, MAIN, ...args], { cwd, env: SETUP_ENV, encoding: "utf8", timeout: 120_000 });
  return { status: r.status, out: r.stdout ?? "", err: r.stderr ?? "" };
}

// ---- W-806-b1 ---------------------------------------------------------------------------------------------------------
const B1_QUEUE = [
  "queues:",
  "  engineering:",
  "    lanes: { E1: W-002, E2: W-001, E3: W-006 }",
  "    next:",
  '      - { opus: W-002, says: "building" }',
  '      - { opus: W-001, says: "done" }',
  '      - { opus: W-006, says: "greenlit, halted in the halted world" }',
  "halted: []",
  "",
].join("\n");

test("W-806-b1 queue.released blocks a done or halted opus ranked in next and a lane naming one, and nothing else", () => {
  const done = sample("b1-done");
  writeFileSync(join(done, "queue.yml"), B1_QUEUE);
  assert.deepEqual(
    queueFindings(done).map((f) => `${f.rule} ${f.level} ${f.where} ${f.message}`),
    [
      "queue.released block queue.yml queue engineering next #2 ranks W-001, which is done: remove its line (done and halt do this)",
      "queue.released block queue.yml lane E2 of queue engineering holds W-001, which is done: set the lane to ~",
    ],
    "a done opus ranked #2 and held by lane E2: one finding each, naming the queue, the rank or lane, the opus and its state",
  );
  const halted = sample("b1-halted");
  writeFileSync(join(halted, "queue.yml"), B1_QUEUE.replace("E2: W-001", "E2: ~").replace('      - { opus: W-001, says: "done" }\n', ""));
  setState(halted, "W-006", "greenlit", "halted");
  assert.deepEqual(
    queueFindings(halted).map((f) => f.message),
    ["queue engineering next #2 ranks W-006, which is halted: move its line to halted: (done and halt do this)", "lane E3 of queue engineering holds W-006, which is halted: set the lane to ~"],
    "a halted opus ranked and held by a lane: one finding each",
  );
  const clean = sample("b1-clean");
  writeFileSync(join(clean, "queue.yml"), B1_QUEUE.replace("E2: W-001", "E2: ~").replace('      - { opus: W-001, says: "done" }\n', "").replace("halted: []", 'halted:\n  - { opus: W-001, says: "a done opus under halted: is not ranked" }'));
  assert.deepEqual(queueFindings(clean), [], "no released opus ranked or in a lane: nothing (an entry under halted:, cut: or deferred: is not judged)");
  const absent = sample("b1-absent");
  assert.deepEqual(queueFindings(absent), [], "no queue.yml: the rule is inert");
  const held = sample("b1-held");
  writeFileSync(join(held, "queue.yml"), B1_QUEUE.replace("halted: []", "halted: 3"));
  assert.deepEqual([...new Set(queueFindings(held).map((f) => f.rule))], ["queue.shape"], "a held queue.yml is queue.shape's alone");
});

test("W-806-b1 the real studio: queue.released is a registered rule id and check finds no done or halted opus ranked or in a lane", () => {
  assert.ok(RULE_IDS.has("queue.released"), "queue.released is in the rule-id registry (the switch: a rule check can print)");
  const real = checkStudio(join(REPO, "studio"), new Date(), { repo: REPO });
  assert.deepEqual(real.findings.filter((f) => f.rule === "queue.released"), [], "the real studio's queue.yml ranks and lanes only live opera");
});
