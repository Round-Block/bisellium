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

// ---- W-806-b2 ---------------------------------------------------------------------------------------------------------
const B2_QUEUE = [
  "queues:",
  "  engineering:",
  "    lanes: { E1: W-900, E2: ~ }",
  "    next:",
  "    # s1: W-900 first (this comment line is kept in place)",
  '      - { opus: W-900, says: "the opus made done", folded: [W-902] } # its own line goes with it',
  '      - { opus: W-901, says: "the next ranked" }',
  "halted: []",
  "",
].join("\n");
const B2_AFTER = [
  "queues:",
  "  engineering:",
  "    lanes: { E1: ~, E2: ~ }",
  "    next:",
  "    # s1: W-900 first (this comment line is kept in place)",
  '      - { opus: W-901, says: "the next ranked" }',
  "halted: []",
  "",
].join("\n");
const recordOf = (id: string, state: string): string => recordText({ id, state, probationes: {} });
const lane = (studio: string, state: (o: string) => string | undefined): string[] => {
  const q = readQueue(studio);
  assert.equal(q.kind, "ok", `queue.yml reads in ${studio}`);
  return q.kind === "ok" ? laneLines(q.file, state) : [];
};

test("W-806-b2 a done perform removes the opus's ranked line and clears its lane in its own commit, and check passes that commit", { timeout: 1_800_000 }, () => {
  const w = world("w806-b2", "cleanup");
  scenario(w, { list: mergedList(w) });
  ensureMaster(w);
  put(w.studio, "opera/W-901.md", recordOf("W-901", "backlog"));
  put(w.studio, "opera/W-902.md", recordOf("W-902", "backlog"));
  put(w.studio, "queue.yml", B2_QUEUE);
  commit(w.repo, "chore(studio): rank W-900 and W-901");
  git(w.repo, ["push", "-q", "origin", "master"]);
  const done = next(w, [OPUS, "--perform", "--expect", "done"]);
  expectStep(done, "done", "performed", "the done perform commits");
  const chore = `refs/heads/chore/done-${OPUS}`;
  const paths = git(w.repo, ["diff-tree", "--no-commit-id", "--name-only", "-r", git(w.repo, ["rev-parse", chore])]).split("\n").sort();
  assert.deepEqual(paths, [`studio/opera/${OPUS}.md`, "studio/queue.yml"], "the done commit holds the record and queue.yml");
  assert.equal(git(w.repo, ["show", `${chore}:studio/queue.yml`]) + "\n", B2_AFTER, "the ranked line (its folded list and its own-line comment) is gone, the lane is ~, every other byte kept");
  // check judges the done commit's tree: no queue finding; with the line left behind (the base's done), the rule refuses it
  const tree = join(w.root, "done-tree");
  git(w.repo, ["worktree", "add", "-q", "--detach", tree, chore]);
  assert.deepEqual(queueFindings(join(tree, "studio"), tree), [], "check passes the done commit: no queue.released, no queue.shape");
  writeFileSync(join(tree, "studio", "queue.yml"), B2_QUEUE);
  assert.deepEqual(
    queueFindings(join(tree, "studio"), tree).map((f) => f.message),
    ["queue engineering next #1 ranks W-900, which is done: remove its line (done and halt do this)", "lane E1 of queue engineering holds W-900, which is done: set the lane to ~"],
    "the same tree with the line left behind is refused: the rule is on in this world",
  );
  // the lane is offered at the next read, to the same opus it was offered before the clear (laneTakes reads a done lane as idle)
  const state = (o: string): string | undefined => (o === OPUS ? "done" : "greenlit");
  assert.equal(lane(join(tree, "studio"), state)[0], `lane: engineering E1 · idle (${OPUS} done) · takes W-901 (#2) · skipped ${OPUS} (#1): done`, "before the clear: E1 idle, takes W-901");
  writeFileSync(join(tree, "studio", "queue.yml"), B2_AFTER);
  assert.equal(lane(join(tree, "studio"), state)[0], "lane: engineering E1 · idle · takes W-901 (#1)", "after the clear: E1 idle, takes the same W-901");

  // an opus no queue ranks: the done commit holds the record alone, queue.yml byte for byte
  const u = world("w806-b2-unranked", "cleanup");
  scenario(u, { list: mergedList(u) });
  ensureMaster(u);
  put(u.studio, "opera/W-901.md", recordOf("W-901", "backlog"));
  const unranked = "queues:\n  engineering:\n    lanes: { E1: W-901 }\n    next:\n      - { opus: W-901, says: \"not the opus made done\" }\n";
  put(u.studio, "queue.yml", unranked);
  commit(u.repo, "chore(studio): rank W-901 only");
  git(u.repo, ["push", "-q", "origin", "master"]);
  expectStep(next(u, [OPUS, "--perform", "--expect", "done"]), "done", "performed", "an unranked opus's done perform commits");
  const uPaths = git(u.repo, ["diff-tree", "--no-commit-id", "--name-only", "-r", git(u.repo, ["rev-parse", chore])]).split("\n");
  assert.deepEqual(uPaths, [`studio/opera/${OPUS}.md`], "an unranked opus's done commit holds the record alone");
  assert.equal(readFileSync(join(u.studio, "queue.yml"), "utf8"), unranked, "queue.yml is unchanged");

  // a queue.yml already dirty before the done never rides its commit: the perform refuses, as before W-806
  const d = world("w806-b2-dirty", "cleanup");
  scenario(d, { list: mergedList(d) });
  ensureMaster(d);
  put(d.studio, "opera/W-901.md", recordOf("W-901", "backlog"));
  put(d.studio, "opera/W-902.md", recordOf("W-902", "backlog"));
  put(d.studio, "queue.yml", B2_QUEUE);
  commit(d.repo, "chore(studio): rank W-900 and W-901");
  git(d.repo, ["push", "-q", "origin", "master"]);
  writeFileSync(join(d.studio, "queue.yml"), B2_QUEUE.replace("the next ranked", "a clerk's unlanded edit"));
  const dirty = next(d, [OPUS, "--perform", "--expect", "done"]);
  assert.notEqual(dirty.first, `next: ${OPUS} done performed`, ran("a dirty queue.yml holds the done perform", dirty));
  assert.equal(git(d.repo, ["show", `master:studio/opera/${OPUS}.md`]).includes('state: "done"'), false, "nothing was committed");
});

test("W-806-b2 a held queue.yml refuses the done before any write", { timeout: 1_800_000 }, () => {
  const w = world("w806-b5", "cleanup");
  scenario(w, { list: mergedList(w) });
  ensureMaster(w);
  put(w.studio, "queue.yml", "queues:\n  engineering:\n    lanes: { E1: W-900 }\n    next:\n      - { opus: W-900, says: \"ranked\" }\ncut: 3\n");
  commit(w.repo, "chore(studio): a held queue");
  const before = readFileSync(join(w.studio, "opera", `${OPUS}.md`), "utf8");
  const d = cli(w, ["done", OPUS, "--sella", "producer", "--studio", w.studio, "--now", T.done], w.repo);
  assert.equal(d.status, 1, ran("a held queue.yml refuses done", d));
  assert.match(d.err, new RegExp(`^${OPUS}: done refused: queue\\.yml is malformed: .+$`, "m"), "the refusal names the held queue");
  assert.equal(readFileSync(join(w.studio, "opera", `${OPUS}.md`), "utf8"), before, "the record is unchanged");
});
