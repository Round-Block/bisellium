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

// ---- W-806-b3 ---------------------------------------------------------------------------------------------------------
const B3_QUEUE = [
  "queues:",
  "  # a comment above the queue, kept",
  "  engineering:",
  "    lanes: { E1: W-002, E2: W-006 }",
  "    next:",
  "      # W-002's note: kept in place, above the entry after it",
  '      - { opus: W-002, says: "building", folded: [W-007] } # same-line note moves with it',
  '      - { opus: W-006, says: "greenlit" }',
  "halted:",
  '  - { opus: W-003, says: "an earlier halt" }',
  "cut: []",
  "",
].join("\n");
const halt = (studio: string, id: string): { status: number | null; out: string; err: string } => {
  mkdirSync(join(studio, "decisions"), { recursive: true });
  writeFileSync(join(studio, "decisions", "D-900.md"), "# D-900\n\nDecision fixture.\n");
  return bis(studio, ["halt", id, "--reason", "r", "--resume-when", "never", "--decision", "D-900", "--sella", "eng-lead", "--studio", studio, "--now", NOW.toISOString()]);
};

test("W-806-b3 a halt moves the opus's ranked line to the end of halted: and clears its lane, and check passes", () => {
  const s = sample("b3");
  writeFileSync(join(s, "queue.yml"), B3_QUEUE);
  const r = halt(s, "W-002");
  assert.equal(r.status, 0, `halt exits 0: ${r.err}`);
  assert.equal(
    readFileSync(join(s, "queue.yml"), "utf8"),
    [
      "queues:",
      "  # a comment above the queue, kept",
      "  engineering:",
      "    lanes: { E1: ~, E2: W-006 }",
      "    next:",
      "      # W-002's note: kept in place, above the entry after it",
      '      - { opus: W-006, says: "greenlit" }',
      "halted:",
      '  - { opus: W-003, says: "an earlier halt" }',
      '  - { opus: W-002, says: "building", folded: [W-007] } # same-line note moves with it',
      "cut: []",
      "",
    ].join("\n"),
    "the line, its folded list and its same-line comment move last under halted:, at halted:'s indent; the lane is ~; every comment line stays",
  );
  assert.match(r.out, /^W-002: queue\.yml: moved from queue engineering next #1 to the end of halted:$/m, "halt names the move");
  assert.match(r.out, /^W-002: queue\.yml: lane E1 of queue engineering set to ~$/m, "halt names the lane");
  assert.deepEqual(queueFindings(s), [], "check passes the halted studio: no queue.released, no queue.shape");

  // halted: [] becomes a block list holding the line; no halted: key gains one at the end of the file
  const empty = sample("b3-empty");
  writeFileSync(join(empty, "queue.yml"), B3_QUEUE.replace('halted:\n  - { opus: W-003, says: "an earlier halt" }\n', "halted: []\n"));
  assert.equal(halt(empty, "W-006").status, 0, "halt over halted: [] exits 0");
  const w006Out = B3_QUEUE.replace("E2: W-006", "E2: ~").replace('      - { opus: W-006, says: "greenlit" }\n', "");
  assert.equal(
    readFileSync(join(empty, "queue.yml"), "utf8"),
    w006Out.replace('halted:\n  - { opus: W-003, says: "an earlier halt" }\n', 'halted:\n  - { opus: W-006, says: "greenlit" }\n'),
    "halted: [] becomes a block list of the one line",
  );
  assert.deepEqual(queueFindings(empty), [], "check passes");
  const none = sample("b3-none");
  writeFileSync(join(none, "queue.yml"), B3_QUEUE.replace('halted:\n  - { opus: W-003, says: "an earlier halt" }\n', ""));
  assert.equal(halt(none, "W-006").status, 0, "halt with no halted: key exits 0");
  assert.equal(
    readFileSync(join(none, "queue.yml"), "utf8"),
    w006Out.replace('halted:\n  - { opus: W-003, says: "an earlier halt" }\n', "") + 'halted:\n  - { opus: W-006, says: "greenlit" }\n',
    "a halted: key is added at the end of the file",
  );
  assert.deepEqual(queueFindings(none), [], "check passes");
});

test("W-806-b3 a queue.yml the release cannot edit refuses the halt before any write", () => {
  const s = sample("b5-held");
  const heldQueue = B3_QUEUE.replace("cut: []", "cut: 3");
  writeFileSync(join(s, "queue.yml"), heldQueue);
  const record = readFileSync(join(s, "opera", "W-002.md"), "utf8");
  const r = halt(s, "W-002");
  assert.equal(r.status, 1, `a held queue.yml refuses the halt: ${r.out}${r.err}`);
  assert.match(r.err, /^W-002: halt refused: queue\.yml is malformed: .+$/m, "the refusal names the held queue");
  assert.equal(readFileSync(join(s, "opera", "W-002.md"), "utf8"), record, "the record is unchanged");
  assert.equal(readFileSync(join(s, "queue.yml"), "utf8"), heldQueue, "queue.yml is unchanged");
  const flow = sample("b5-flow");
  const flowQueue = 'queues:\n  engineering:\n    lanes: { E1: W-002 }\n    next: [ { opus: W-002, says: "a flow list" } ]\n';
  writeFileSync(join(flow, "queue.yml"), flowQueue);
  const f = halt(flow, "W-002");
  assert.equal(f.status, 1, "a flow next list refuses the halt");
  assert.match(f.err, /^W-002: halt refused: queue\.yml cannot be edited for W-002: queue engineering next is not a block list; edit it by hand$/m, "the refusal names the form");
  assert.equal(readFileSync(join(flow, "queue.yml"), "utf8"), flowQueue, "queue.yml is unchanged");
});

// ---- W-806-b4 ---------------------------------------------------------------------------------------------------------
const LESSON = (evidence: string[]): string => `---\nid: L-001\nat: 2026-10-02T00:00:00Z\nclass: tests×fixture\naddressed_by: "prose: fixture"\nevidence:\n${evidence.map((e) => `  - ${e}`).join("\n")}\n---\nA fixture lesson.\n`;

// Sol spec round 2, finding 1: --repo's valid domain is a Git repository holding the officina; anything else is one
// repo.studio block before lesson.evidence's tracked half runs, so a wrong --repo never passes an untracked citation.
const outOfDomain = (studio: string, repo: string): string[] =>
  checkStudio(studio, NOW, { repo }).findings.filter((f) => f.rule === "repo.studio" || f.rule === "lesson.evidence").map((f) => `${f.rule} ${f.level}`);
/** A git repository holding a sample-studio copy whose one lesson cites a file on disk that git does not track. */
function untrackedCitation(tag: string): string {
  const repo = mkdtempSync(join(tmpdir(), `w806-b4-${tag}-`));
  dirs.push(repo);
  cpSync(SAMPLE, join(repo, "studio"), { recursive: true });
  put(join(repo, "studio"), "lessons/L-001.md", LESSON(["ci/W-001-untracked.log"]));
  git(repo, ["init", "-q", "-b", "master"]);
  commit(repo, "fixture");
  put(join(repo, "studio"), "ci/W-001-untracked.log", "on disk, never added\n");
  return join(repo, "studio");
}

test("W-806-b4 lesson.evidence refuses a cited path git does not track, judged against the repository's index", () => {
  const repo = mkdtempSync(join(tmpdir(), "w806-b4-"));
  dirs.push(repo);
  cpSync(SAMPLE, join(repo, "studio"), { recursive: true });
  const studio = join(repo, "studio");
  put(studio, "ci/W-001-tracked.log", "tracked\n");
  put(studio, "lessons/L-001.md", LESSON(["ci/W-001-tracked.log", "ci/W-001-untracked.log", "https://example.invalid/x"]));
  git(repo, ["init", "-q", "-b", "master"]);
  commit(repo, "fixture");
  put(studio, "ci/W-001-untracked.log", "on disk, never added\n");
  const evidence = (o: { repo?: string } = { repo }): string[] => checkStudio(studio, NOW, o).findings.filter((f) => f.rule === "lesson.evidence").map((f) => `${f.level} ${f.where} ${f.message}`);
  assert.deepEqual(
    evidence(),
    ['block lessons/L-001.md evidence "ci/W-001-untracked.log" is not a file git tracks (studio/ci/W-001-untracked.log, git ls-files): a lesson cites only committed evidence; stage the cited file before check'],
    "the untracked cited file is refused though it is on disk, its finding telling a kit to stage it before check; the tracked one and the external URL pass",
  );
  git(repo, ["add", "--", "studio/ci/W-001-untracked.log"]);
  assert.deepEqual(evidence(), [], "staged (in the index) is tracked");
  git(repo, ["rm", "-q", "--cached", "--", "studio/ci/W-001-untracked.log"]);
  assert.equal(evidence().length, 1, "unstaged again: refused again");
  assert.deepEqual(evidence({}), [], "no --repo: the committed-tree half is inert (a stated limit)");
  const bare = mkdtempSync(join(tmpdir(), "w806-b4-nogit-"));
  dirs.push(bare);
  cpSync(studio, join(bare, "studio"), { recursive: true });
  assert.deepEqual(outOfDomain(join(bare, "studio"), bare), ["repo.studio block"], "a --repo git cannot read as the officina's repository: one repo.studio block, no lesson.evidence finding (fail closed)");
  writeFileSync(join(repo, ".git", "index"), "not an index\n");
  const unjudged = checkStudio(studio, NOW, { repo }).findings.filter((f) => f.rule === "lesson.evidence");
  assert.equal(unjudged.length, 2, "git ls-files failing in a repository the guard admits (its index unreadable) refuses each cited repo path (fail closed)");
  assert.ok(unjudged.every((f) => f.level === "block" && f.message.includes("cannot be judged against the committed tree: git ls-files failed")), JSON.stringify(unjudged));
});

test("W-806-b4 another valid Git repository as --repo: one repo.studio block, no lesson.evidence finding", () => {
  const other = mkdtempSync(join(tmpdir(), "w806-b4-other-"));
  dirs.push(other);
  put(other, "README.md", "another repository\n");
  git(other, ["init", "-q", "-b", "master"]);
  commit(other, "another repository");
  const urlOnly = mkdtempSync(join(tmpdir(), "w806-b4-url-"));
  dirs.push(urlOnly);
  cpSync(SAMPLE, join(urlOnly, "studio"), { recursive: true });
  put(join(urlOnly, "studio"), "lessons/L-001.md", LESSON(["https://example.invalid/x"]));
  assert.deepEqual(
    { citing: outOfDomain(untrackedCitation("wrong"), other), noCitation: outOfDomain(join(urlOnly, "studio"), other) },
    { citing: ["repo.studio block"], noCitation: [] },
    "another valid Git repository that does not hold the officina: one repo.studio block, no lesson.evidence finding; another valid repository, no lesson citing a repo path: no repo.studio",
  );
});

test("W-806-b4 the officina in a repository nested under --repo: one repo.studio block, no lesson.evidence finding", () => {
  const outer = mkdtempSync(join(tmpdir(), "w806-b4-outer-"));
  dirs.push(outer);
  put(outer, "README.md", "the outer repository\n");
  git(outer, ["init", "-q", "-b", "master"]);
  commit(outer, "the outer repository");
  const inner = join(outer, "inner");
  cpSync(SAMPLE, join(inner, "studio"), { recursive: true });
  put(join(inner, "studio"), "lessons/L-001.md", LESSON(["ci/W-001-untracked.log"]));
  git(inner, ["init", "-q", "-b", "master"]);
  commit(inner, "the nested repository");
  put(join(inner, "studio"), "ci/W-001-untracked.log", "on disk, never added\n");
  assert.deepEqual(outOfDomain(join(inner, "studio"), outer), ["repo.studio block"], "an officina in a repository nested under --repo: one repo.studio block, no lesson.evidence finding");
});

test("W-806-b4 a --repo that is not a Git repository: one repo.studio block, no lesson.evidence finding", () => {
  const plain = mkdtempSync(join(tmpdir(), "w806-b4-plain-"));
  dirs.push(plain);
  assert.deepEqual(outOfDomain(untrackedCitation("plain"), plain), ["repo.studio block"], "a directory that is not a Git repository: one repo.studio block, no lesson.evidence finding");
});

test("W-806-b4 a --repo path that does not exist: one repo.studio block, no lesson.evidence finding", () => {
  const parent = mkdtempSync(join(tmpdir(), "w806-b4-gone-"));
  dirs.push(parent);
  const gone = join(parent, "no-such-directory");
  assert.deepEqual(outOfDomain(untrackedCitation("gone"), gone), ["repo.studio block"], "a --repo path that does not exist: one repo.studio block, no lesson.evidence finding");
});
