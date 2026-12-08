/**
 * W-793 (studio/briefs/W-793.md; D-289 amendment 15, route 2350, meet 2351): a plain source commit on master's
 * first-parent line after a hand merge is covered when, and only when, a later hand merge on that line has a standing top
 * certificate at its own tree. Rows W-793-b1 and W-793-b2, one per behaviour; the fixture is ./next-world.test.ts.
 * Select one row with --test-name-pattern='^<row id>\s'. Route 2369 put the rows in this file, not next-done.test.ts.
 * The fixture's gh answers `repo view` and `pr list` with exit 4, as GitHub does from the box. No row reads a real-studio
 * path: the read guard (W-139) admits one only from a test:record command (package.json), and this file is in none.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { sourceTreeHash } from "@bisellium/shim";
import { BRANCH, NOW_ISO, OPUS, T, World, briefText, cli, ensureMaster, git, next, put, ran, recordText, scenario, sourceTree, world } from "./next-world.test.js";

// The W-787 section's fixture helpers, copied unchanged from next-done.test.ts (:1902-1927 and :1942-1963 at master
// 87683134): that file is not imported, since importing it would run its rows in this file's process.
const GH_DOWN = { exit: 4, stderr: "To get started with GitHub CLI, please run: gh auth login\n" };
const SWITCH = "  hand_merge: { decision: D-289, kill_when: W-769 }\n";

/** The fixture as GitHub looks from the box: every gh read exits 4. */
function ghDown(w: World): void {
  scenario(w, { repoView: GH_DOWN, list: GH_DOWN });
}
/** Commit `paths` on master alone: the fixture's commit() would add -A, and with it the opus worktree as a gitlink. */
function commitOn(w: World, message: string, paths = ["studio"]): void {
  git(w.repo, ["add", "--", ...paths]);
  git(w.repo, ["commit", "-q", "-m", message]);
}
/** The Patron's hand merge of `branch` into master, --no-ff, with `subject`; its sha. */
function handMerge(w: World, subject: string, branch = BRANCH): string {
  ensureMaster(w);
  git(w.repo, ["merge", "-q", "--no-ff", "-m", subject, branch]);
  return git(w.repo, ["rev-parse", "HEAD"]);
}
/** The switch and its kill_when record, committed on master (records only). */
function switchOn(w: World, line = SWITCH, killState = "backlog"): void {
  const path = join(w.studio, "bisellium.yml");
  const text = readFileSync(path, "utf8").replace(/^ {2}hand_merge: .*\n/m, "");
  put(w.studio, "bisellium.yml", `${text}${line}`);
  put(w.studio, "opera/W-769.md", recordText({ id: "W-769", title: "forge canary (fixture)", state: killState, probationes: {} }));
  commitOn(w, "chore(studio): hand_merge switch (fixture)");
}
type Finding = { rule: string; level: string; where: string; message: string };
function findings(w: World): Finding[] {
  const o = cli(w, ["check", w.studio, "--repo", w.repo, "--json", "--now", NOW_ISO], w.repo);
  return (JSON.parse(o.out) as { findings: Finding[] }).findings.filter((f) => f.rule.startsWith("hand_merge."));
}
/** A lower layer W-899: its branch at `at`, its record on master with a failed tests gate at another tree (W-761's shape). */
function lowerLayer(w: World, at: string, tests: "failed" | "none" = "failed"): void {
  git(w.repo, ["branch", "opus/W-899", at]);
  const gates: Record<string, unknown> = {
    spec: { sella: "architect", status: "passed", evidence: "briefs/W-899.md", at: T.ready },
    review: { sella: "qa-lead", status: "passed", evidence: "ci/W-899-review-1.log", at: T.review1 },
    sec: { sella: "qa-lead", status: "passed", evidence: "ci/W-899-review-1.log", at: T.review1 },
  };
  if (tests === "failed") {
    gates["tests"] = { status: "failed", evidence: "ci/W-899-tests-aaaaaaaa.log", certifies: `tree:${"a".repeat(40)}` };
    put(w.studio, "ci/W-899-tests-aaaaaaaa.log", `certifies: tree:${"a".repeat(40)}\ncommand: node -e 0\nexit code: 1\n`);
  }
  put(w.studio, "briefs/W-899.md", briefText(1).replaceAll(OPUS, "W-899"));
  put(w.studio, "ci/W-899-review-1.log", "fixture review\n");
  put(w.studio, "opera/W-899.md", recordText({ id: "W-899", title: "lower layer (fixture)", state: "building", spec: "briefs/W-899.md", builder_runtime: "isolated", probationes: gates }));
  commitOn(w, "chore(studio): W-899 record (fixture)");
}

// W-793's own helpers.
/** A commit's source tree as next hashes it in this fixture (studio and .bisellium excluded), as sourceTree does for HEAD. */
const treeAt = (w: World, sha: string): string => `tree:${sourceTreeHash(w.repo, ["studio", ".bisellium"], sha)}`;
/** A plain (one-parent) source commit on master; its sha. */
function plainCommit(w: World, name: string): string {
  ensureMaster(w);
  put(w.repo, `${name}.txt`, `${name}: a direct source commit on master (fixture)\n`);
  commitOn(w, `fix: ${name} (fixture)`, [`${name}.txt`]);
  return git(w.repo, ["rev-parse", "HEAD"]);
}
/** opus/<id> cut at `at`, one source commit, its record (tests passed at its tip's tree with a kept log when `certified`), then
 *  the Patron's `merge: <id> (D-289)` of it into master; the merge's sha. */
function laterMerge(w: World, id: string, certified: boolean, at = "master"): string {
  git(w.repo, ["switch", "-q", "-c", `opus/${id}`, at]);
  put(w.repo, `${id}.txt`, `${id}: later source (fixture)\n`);
  commitOn(w, `feat(${id}): later source (fixture)`, [`${id}.txt`]);
  const tipTree = sourceTree(w.repo);
  const log = `ci/${id}-tests-cccccccc.log`;
  if (certified) put(w.studio, log, `certifies: ${tipTree}\ncommand: node -e 0\nexit code: 0\n`);
  put(w.studio, `opera/${id}.md`, recordText({ id, title: "later (fixture)", state: "review", probationes: certified ? { tests: { status: "passed", evidence: log, certifies: tipTree } } : {} }));
  commitOn(w, `chore(studio): ${id} gates (fixture)`);
  git(w.repo, ["switch", "-q", "master"]);
  return handMerge(w, `merge: ${id} (D-289)`, `opus/${id}`);
}


test("W-793-b1 a plain source commit after a hand merge is covered by a later hand merge certified at its own tree, and holds otherwise", { timeout: 1_800_000 }, () => {
  const w = world("w793-b1", "review", { prRequired: true, automated: true });
  ghDown(w);
  lowerLayer(w, `${BRANCH}~1`);
  const sha = handMerge(w, `merge: D-289 series (W-899, ${OPUS}) as one sha`);
  switchOn(w);
  const cleaned = next(w, ["W-899", "--perform", "--expect", "cleanup"]);
  assert.equal(cleaned.status, 0, ran("the lower layer's cleanup", cleaned));
  const at = `W-899 is landed by the Patron's hand merge ${sha.slice(0, 12)} (D-289; series W-899, ${OPUS}, layer 1 of 2); `;
  const since = `master's source changed since the hand merge ${sha.slice(0, 12)} at`;

  // two plain source commits and no later hand merge: held, naming the first (W-792's row b5 kept)
  const p1 = plainCommit(w, "p1");
  const p2 = plainCommit(w, "p2");
  const pending = next(w, ["W-899"]);
  assert.equal(pending.first, "next: W-899 done held", ran("two plain source commits with no later hand merge hold", pending));
  assert.equal(pending.kv.get("why"), `${at}${since} ${p1.slice(0, 12)}, which is not a hand merge: no kept certificate covers it`, ran("the hold names the first plain commit", pending));

  // a later hand merge certified at its own tree covers both
  laterMerge(w, "W-903", true);
  const covered = next(w, ["W-899"]);
  assert.equal(covered.first, "next: W-899 done named", ran("two plain source commits before a certified hand merge are covered", covered));
  assert.ok(!covered.out.includes(p2.slice(0, 12)), ran("no hold names the covered commits", covered));

  // a plain source commit after the last certified hand merge: held, naming it
  const p3 = plainCommit(w, "p3");
  const trailing = next(w, ["W-899"]);
  assert.equal(trailing.first, "next: W-899 done held", ran("a plain source commit after the last certified hand merge holds", trailing));
  assert.equal(trailing.kv.get("why"), `${at}${since} ${p3.slice(0, 12)}, which is not a hand merge: no kept certificate covers it`, ran("the hold names the trailing commit", trailing));
  git(w.repo, ["reset", "-q", "--hard", "HEAD~1"]);

  // a plain commit between an uncertified and a certified later merge: held at the uncertified merge
  const uncertified = laterMerge(w, "W-904", false);
  plainCommit(w, "p4");
  laterMerge(w, "W-905", true);
  const between = next(w, ["W-899"]);
  assert.equal(between.first, "next: W-899 done held", ran("a plain commit between an uncertified and a certified later merge holds", between));
  assert.equal(between.kv.get("why"), `${at}${since} the hand merge ${uncertified.slice(0, 12)}, and W-904's tests gate is not passed at ${treeAt(w, uncertified).slice(0, 17)}`, ran("the hold names the uncertified merge", between));
  git(w.repo, ["reset", "-q", "--hard", `${uncertified}~1`]);
  assert.equal(next(w, ["W-899"]).first, "next: W-899 done named", "back at the covered line");

  // master's own shape (7baeaa02, 73645956, 9c4e48e9; meet 2357 Q3): a plain commit, a records-only commit, then a hand
  // merge whose certificate at its own tree a records-only commit on master writes after it: covered
  plainCommit(w, "p6");
  put(w.studio, "notes/p6.md", "records only (fixture)\n");
  commitOn(w, "chore(studio): records between (fixture)");
  const shaped = laterMerge(w, "W-907", false);
  put(w.studio, "ci/W-907-tests-eeeeeeee.log", `certifies: ${treeAt(w, shaped)}\ncommand: node -e 0\nexit code: 0\n`);
  put(w.studio, "opera/W-907.md", recordText({ id: "W-907", title: "later (fixture)", state: "review", probationes: { tests: { status: "passed", evidence: "ci/W-907-tests-eeeeeeee.log", certifies: treeAt(w, shaped) } } }));
  commitOn(w, "chore(studio): W-907 gates (fixture)");
  const shape = next(w, ["W-899"]);
  assert.equal(shape.first, "next: W-899 done named", ran("a plain commit, a records-only commit, then a certified hand merge: covered", shape));

  // a later merge whose certificate stands at its tip's tree, not its merge tree (cut before a plain commit): held
  const cut = git(w.repo, ["rev-parse", "HEAD"]);
  plainCommit(w, "p5");
  const stale = laterMerge(w, "W-906", true, cut);
  const off = next(w, ["W-899"]);
  assert.equal(off.first, "next: W-899 done held", ran("a later merge certified at its tip's tree, not its merge tree, holds", off));
  assert.equal(off.kv.get("why"), `${at}${since} the hand merge ${stale.slice(0, 12)}, and W-906's tests gate is not passed at ${treeAt(w, stale).slice(0, 17)}`, ran("the hold names the merge whose tree is not certified", off));
  assert.notEqual(treeAt(w, stale), treeAt(w, `${stale}^2`), "the merge's tree is not its tip's");
});

test("W-793-b2 check advises a direct source commit on master that leaves a hand merge's open opera unable to close, while the switch is on", { timeout: 1_800_000 }, () => {
  const w = world("w793-b2", "review", { prRequired: true, automated: true });
  ghDown(w);
  const sha = handMerge(w, `merge: ${OPUS} (D-289)`);
  switchOn(w);
  const open = { rule: "hand_merge.open", level: "advise", where: "opera/", message: `${OPUS} is landed by the hand merge ${sha.slice(0, 12)} (D-289) and not done: bisellium next ${OPUS} names its done` };
  assert.deepEqual(findings(w), [open], "a records-only line since the hand merge: no uncovered advisory");

  // a direct source commit on master while W-900 is open: one advisory, naming the commit and the open opus
  const plain = plainCommit(w, "direct");
  const uncovered = findings(w);
  assert.deepEqual(
    uncovered,
    [open, { rule: "hand_merge.uncovered", level: "advise", where: "opera/", message: `${OPUS}, landed by the hand merge ${sha.slice(0, 12)} (D-289), cannot close: master's source changed since the hand merge ${sha.slice(0, 12)} at ${plain.slice(0, 12)}, which is not a hand merge: no kept certificate covers it (W-793)` }],
    `a plain source commit after an open hand merge is advised: ${JSON.stringify(uncovered)}`,
  );

  // a later hand merge certified at its own tree covers it: the advisory clears
  laterMerge(w, "W-903", true);
  assert.deepEqual(findings(w).filter((f) => f.rule === "hand_merge.uncovered"), [], "a later certified hand merge clears the advisory");

  // the switch is the rule's: missing, the rule is off and the hand merge blocks as a missing switch (W-787-b1)
  plainCommit(w, "again");
  const yml = readFileSync(join(w.studio, "bisellium.yml"), "utf8");
  put(w.studio, "bisellium.yml", yml.replace(/^ {2}hand_merge: .*\n/m, ""));
  commitOn(w, "chore(studio): the switch removed (fixture)");
  const off = findings(w);
  assert.deepEqual(off.filter((f) => f.rule === "hand_merge.uncovered"), [], "without the switch the rule is off");
  assert.ok(off.some((f) => f.rule === "hand_merge.switch" && f.level === "block"), "without the switch the hand merge blocks as a missing switch");
});
