/**
 * W-697 (studio/briefs/W-697.md): a passed build review goes to pr on the light gates in merge-queue mode, and certify's
 * mint is the one full suite. An unreadable merge mode holds the post-review rung (b1); a passed non-ui review in queue
 * mode is named pr on the light gates (an open PR is updated, never created again), and ui, a full suite already run at
 * the tree, and a mode that turns direct before the push keep the full suite (b2); a certify run that failed in the queue
 * stops the merge with its log kept and no re-arm, and a run list that is unreadable or holds a malformed entry (a
 * field absent or wrongly typed, or a status or conclusion string outside GitHub's value sets) holds with no re-arm (b3). Rows b1-b3 work in the next-world fixture's scratch repositories under the OS temp directory; b4
 * reads studio/ and lives in w697-texts.test.ts, a test:record file. Select one behaviour with
 * --test-name-pattern='^W-697-b<k>\s'.
 */
import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { BIN, BODY, BUDGET, OPUS, PR_NUMBER, QUEUE_RULES, SLUG, T, TITLE, type SlotValue, type World, addReview, cand, commit, direct, editRecord, expectStep, git, landMerge, mutating, next, openList, performMerge, pushed, ran, scenario, scratch, sourceTree, unmatched, verb, viewOf, world, writeGates } from "./next-world.test.js";

/** A row whose failing assertion's message opens with the row's title (`<title>: <message>`), the pin the brief names. */
function row(name: string, body: () => void | Promise<void>): void {
  const title = name.replace(/^W-697-b[1-9] /, "");
  test(name, { timeout: 1_800_000 }, async () => {
    try {
      await body();
    } catch (e) {
      if (!(e instanceof assert.AssertionError)) throw e;
      throw new assert.AssertionError({ message: `${title}: ${e.message}`, actual: e.actual, expected: e.expected, operator: e.operator });
    }
  });
}

// the W-610 world (w610.test.ts's handed and passed): light_gates kept on master, the builder's own test files, its handoff,
// the light gates performed, review round 1 passed with the sec gate, all at one tree, and no full gate log
const OWN_TESTS = ["w326.test.mjs", "w462.test.mjs"];
function passed(tag: string): World {
  const w = world(tag, "reds", { automated: true });
  const manifest = join(w.studio, "bisellium.yml");
  writeFileSync(manifest, readFileSync(manifest, "utf8").replace("source_excludes:", 'light_gates:\n  - "node -e 0"\nsource_excludes:'));
  commit(w.repo, "studio: the light-gate list");
  git(w.repo, ["push", "-q", "origin", "master"]);
  for (const f of OWN_TESTS) writeFileSync(join(w.wt, f), 'import { test } from "node:test";\ntest("own", () => {});\n');
  commit(w.wt, `test(${OPUS}): its own test files`);
  verb(w.wt, ["handoff", "--opus", OPUS, "--sella", `builder.${OPUS}`, "--next", "ready for review", "--studio", w.wtStudio, "--now", T.handoffFresh]);
  commit(w.wt, `studio(${OPUS}): builder handoff`);
  const p = next(w, [OPUS, "--perform", "--expect", "build", ...BUDGET]);
  assert.equal(p.status, 0, ran("fixture: the light-gates perform exits 0", p));
  addReview(w, "passed", 1, T.review1);
  editRecord(w, "wt", (doc) => doc.setIn(["probationes", "sec"], { status: "passed", sella: "qa-lead", evidence: `ci/${OPUS}-review-1.log`, at: T.review1 }));
  commit(w.wt, `studio(${OPUS}): sec gate`);
  return w;
}
/** The queue world's PR appears once `gh pr create` ran (next-world's queueWorld), with `rules` as master's rules. */
function prScenario(w: World, rules: SlotValue): void {
  const created = join(w.root, "created.flag");
  scenario(w, {
    rules,
    list: { replies: [{ stdout: [] }], alts: [{ ifExists: created, replies: [{ stdout: [cand(w, { state: "OPEN" })] }] }] },
    create: { stdout: `https://github.com/${SLUG}/pull/${PR_NUMBER}\n`, touch: created },
  });
}
const lightTrees = (w: World): string => {
  const t = sourceTree(w.wt);
  return `reviewed ${t} = light gates ${t} = tip ${t}`;
};

row("W-697-b1 an unreadable merge mode holds the post-review rung", () => {
  const w = passed("w697-b1-unreadable");
  const variants: [string, Partial<Record<"rules" | "repoView", SlotValue>>][] = [
    ["a gh api failure", { rules: { exit: 1, stderr: "api denied" } }],
    ["a reply that is not JSON", { rules: { stdout: "not json" } }],
    ["an object, not an array", { rules: { stdout: {} } }],
    ["a malformed rule", { rules: { stdout: [{ type: 7 }] } }],
    ["100 rules, a truncated page", { rules: { stdout: Array.from({ length: 100 }, () => ({ type: "pull_request" })) } }],
    ["a gh repo view failure", { repoView: { exit: 1, stderr: "no repository" } }],
  ];
  for (const [label, over] of variants) {
    scenario(w, over);
    const o = next(w, [OPUS, ...BUDGET]);
    expectStep(o, "pr", "held", `${label}: the post-review rung holds`);
    assert.match(o.kv.get("why") ?? "", /master's merge mode cannot be read \(/, ran(`${label}: the hold names the merge mode`, o));
    assert.equal(o.kv.has("command"), false, ran(`${label}: no ci --opus and no pr is ordered`, o));
    assert.equal(o.kv.has("reviewed"), false, ran(`${label}: no reviewed ci order`, o));
  }
  scenario(w, { rules: { exit: 1, stderr: "api denied" } });
  assert.match(next(w, [OPUS, ...BUDGET]).kv.get("why") ?? "", /gh api repos\/\S+ exited 1: api denied/, "the hold names the read's error");
});

row("W-697-b1 a readable direct mode orders one ci at the reviewed tree", () => {
  const w = passed("w697-b1-direct");
  const noQueue = QUEUE_RULES.filter((r) => r["type"] !== "merge_queue");
  for (const [label, rules] of [["no rules", []], ["rules without the merge queue", noQueue]] as const) {
    scenario(w, { rules: { stdout: rules } });
    const o = next(w, [OPUS, ...BUDGET]);
    expectStep(o, "build", "named", `${label}: one ci after the pass`);
    assert.equal(o.kv.get("reviewed"), `round 1 at ${sourceTree(w.wt)}`, ran(`${label}: the ci order names the reviewed tree`, o));
    assert.match(o.kv.get("command") ?? "", new RegExp(`ci --opus ${OPUS} --studio studio --repo \\.`), ran(`${label}: one ci --opus`, o));
  }
});

row("W-697-b2 a passed non-ui review in queue mode goes to pr on the light gates", () => {
  const w = passed("w697-b2-light");
  prScenario(w, { stdout: QUEUE_RULES });
  const o = next(w, [OPUS, ...BUDGET]);
  expectStep(o, "pr", "named", "pr on the light gates");
  assert.equal(o.kv.get("trees"), lightTrees(w), ran("the order names the light-gate log's tree", o));
  assert.equal(o.kv.has("reviewed"), false, ran("no ci order", o));
  writeFileSync(BODY, "fixture body\n");
  const p = next(w, [OPUS, "--perform", "--expect", "pr", "--title", TITLE, "--body-file", BODY, ...BUDGET]);
  assert.equal(p.status, 0, ran("the pr perform exits 0", p));
  assert.deepEqual(mutating(w), ["git fetch master:master", "git push --force-with-lease", "gh pr create"], ran("it pushes the head and creates the PR", p));
  const record = readFileSync(join(w.wtStudio, "opera", `${OPUS}.md`), "utf8");
  assert.doesNotMatch(record, /\n {2}tests:/, "no full gate is recorded before the PR");
});

row("W-697-b2 an existing light-path PR is updated without creation", () => {
  const w = passed("w697-b2-existing");
  // a PR opened at an earlier head of the branch (a source-change round): OPEN, not on the local tip
  const old = git(w.wt, ["rev-parse", "HEAD~2"]).trim();
  scenario(w, { rules: { stdout: QUEUE_RULES }, list: { stdout: [cand(w, { state: "OPEN", oid: old })] } });
  const o = next(w, [OPUS, ...BUDGET]);
  expectStep(o, "pr", "named", "pr on the light gates for the open PR");
  assert.equal(o.kv.get("trees"), lightTrees(w), ran("the order names the light-gate log's tree", o));
  assert.equal(o.kv.has("reviewed"), false, ran("no ci order", o));
  writeFileSync(BODY, "fixture body\n");
  const p = next(w, [OPUS, "--perform", "--expect", "pr", "--title", TITLE, "--body-file", BODY, ...BUDGET]);
  assert.equal(p.status, 0, ran("the pr perform exits 0", p));
  assert.match(p.out, new RegExp(`PR=${PR_NUMBER} `), ran("it updates the existing PR", p));
  assert.deepEqual(mutating(w), ["git fetch master:master", "git push --force-with-lease"], ran("it pushes the head and creates no PR", p));
  const record = readFileSync(join(w.wtStudio, "opera", `${OPUS}.md`), "utf8");
  assert.doesNotMatch(record, /\n {2}tests:/, "no full gate is recorded before the update");
});

row("W-697-b2 a full gate log at the tip keeps the gates tree line", () => {
  const w = passed("w697-b2-gates");
  writeGates(w);
  scenario(w, { rules: { stdout: QUEUE_RULES } });
  const o = next(w, [OPUS, ...BUDGET]);
  expectStep(o, "pr", "named", "pr after the full gates");
  const t = sourceTree(w.wt);
  assert.equal(o.kv.get("trees"), `reviewed ${t} = gates ${t} = tip ${t}`, ran("the gates tree line", o));
});

row("W-697-b2 a ui opus in queue mode still orders one ci", () => {
  const w = passed("w697-b2-ui");
  editRecord(w, "repo", (doc) => doc.setIn(["kind"], "ui"));
  commit(w.repo, `studio(${OPUS}): kind ui on the trunk record`);
  git(w.repo, ["push", "-q", "origin", "master"]);
  scenario(w, { rules: { stdout: QUEUE_RULES } });
  const o = next(w, [OPUS, ...BUDGET]);
  expectStep(o, "build", "named", "a ui opus orders the ci");
  assert.equal(o.kv.get("reviewed"), `round 1 at ${sourceTree(w.wt)}`, ran("one ci at the reviewed tree", o));
});

row("W-697-b2 a full suite already run at the reviewed tree keeps the ci order in queue mode", () => {
  const w = passed("w697-b2-ran");
  writeGates(w, { log: (t) => `certifies: ${t}\ncommand: node -e 1\nexit code: 1\n\nrun 1\n`, commit: false });
  editRecord(w, "wt", (doc) => doc.setIn(["probationes", "tests", "status"], "failed"));
  commit(w.wt, `studio(${OPUS}): gates failed, run 1`);
  scenario(w, { rules: { stdout: QUEUE_RULES } });
  const o = next(w, [OPUS, ...BUDGET]);
  expectStep(o, "build", "named", "a failed full suite at the tree is not passed over");
  assert.equal(o.kv.get("reviewed"), `round 1 at ${sourceTree(w.wt)}`, ran("the ci order, not pr", o));
});

row("W-697-b2 a mode that turns direct before the push holds the light-path pr", () => {
  const w = passed("w697-b2-turns");
  // the derivations before the perform read the queue; every later read (openPr's own) reads direct
  prScenario(w, { stdout: QUEUE_RULES });
  const named = next(w, [OPUS, ...BUDGET]);
  assert.equal(named.kv.get("trees"), lightTrees(w), ran("fixture: pr on the light gates", named));
  prScenario(w, { replies: [{ stdout: QUEUE_RULES }, { stdout: QUEUE_RULES }, { stdout: [] }] });
  writeFileSync(BODY, "fixture body\n");
  const p = next(w, [OPUS, "--perform", "--expect", "pr", "--title", TITLE, "--body-file", BODY, ...BUDGET]);
  assert.notEqual(p.status, 0, ran("the pr perform holds", p));
  assert.match(p.out, /goes to pr on its light gates only while master reads mode: merge-queue, and master now reads direct/, ran("the hold names the change", p));
  assert.deepEqual(mutating(w), ["git fetch master:master"], ran("nothing is rebased, pushed or created", p));
});

row("W-697-b2 done refuses a light-path opus with no certify certificate", () => {
  const w = passed("w697-b2-done");
  scenario(w, { rules: { stdout: QUEUE_RULES } });
  assert.equal(next(w, [OPUS, ...BUDGET]).kv.get("trees"), lightTrees(w), "fixture: the opus is on the light path");
  const d = direct(w, w.wt, ["done", OPUS, "--sella", "producer", "--studio", w.wtStudio, "--now", T.done]);
  assert.notEqual(d.status, 0, ran("done refuses", d));
  assert.match(d.err, /tests/, ran("the refusal names the full gate not passed", d));
});

// b3: the merge perform of an OPEN, CLEAN PR outside the queue, as W-347-b1 (next-queue.test.ts) builds it
const QUEUE_BRANCH = (pr: number): string => `gh-readonly-queue/master/pr-${pr}-${"ab".repeat(20)}`;
const runOf = (id: number, createdAt: string, conclusion = "failure", pr = PR_NUMBER): Record<string, unknown> => ({ databaseId: id, headBranch: QUEUE_BRANCH(pr), status: "completed", conclusion, createdAt });
const CERTIFY_LOG = "certify: replaying 3 reds\ncertify: gates failed (tests)\nnot ok 7 - W-900-b1 a row\nexit code: 1\n";
function queueMerge(tag: string, runList: SlotValue, runDownload: SlotValue = { files: { "certify.log": CERTIFY_LOG } }): World {
  const w = pushed(tag);
  const rearmed = join(w.root, "rearmed.flag");
  const m = landMerge(w, false);
  scenario(w, {
    rules: { stdout: QUEUE_RULES },
    list: openList(w),
    view: {
      replies: [{ stdout: viewOf(cand(w, { state: "OPEN", mss: "CLEAN" })) }],
      alts: [{ ifExists: rearmed, replies: [{ stdout: viewOf(cand(w, { state: "MERGED", merge: m })) }] }],
    },
    queue: { stdout: { data: { repository: { pullRequest: { isInMergeQueue: false } } } } },
    merge: { replies: [{ stdout: "" }, { stdout: "" }, { stdout: "", touch: rearmed }] },
    runList,
    runDownload,
  });
  return w;
}
const KEPT = (run: number): string => `.bisellium/certify/${OPUS}-queue-${run}/certify.log`;

row("W-697-b3 a failed certify run stops the merge with its log kept", () => {
  const w = queueMerge("w697-b3-failed", { stdout: [runOf(4242, "2026-10-02T12:00:30Z")] });
  const o = performMerge(w);
  assert.notEqual(o.status, 0, ran("the merge stops", o));
  assert.match(o.out, /state=QUEUE_FAILED run=4242/, ran("it reports the failed run", o));
  assert.match(o.out, new RegExp(`log: ${KEPT(4242).replaceAll(".", "\\.")}`), ran("it names the kept log", o));
  assert.equal(readFileSync(join(w.repo, KEPT(4242)), "utf8"), CERTIFY_LOG, "the log is kept on the host");
  assert.match(o.out, /certify-log: certify: gates failed \(tests\)/, ran("it prints the log's certify lines", o));
  assert.match(o.out, /route: read the log first; a code red is a builder's fix .*an environment failure is a merge rerun, which enqueues this head again on purpose/, ran("it names the route", o));
  assert.deepEqual(mutating(w), ["gh pr merge --squash --auto"], ran("no re-arm", o));
  assert.deepEqual(unmatched(w), [], "the fixture saw every gh call");
});

row("W-697-b3 a run created inside the clock-skew margin still stops the merge", () => {
  // the perform's --now is 12:00:00Z on this host; GitHub's clock put the run 60 s earlier, inside the 120 s margin
  const w = queueMerge("w697-b3-skew", { stdout: [runOf(4243, "2026-10-02T11:59:00Z")] });
  const o = performMerge(w);
  assert.match(o.out, /state=QUEUE_FAILED run=4243/, ran("a run inside the margin counts", o));
  assert.deepEqual(mutating(w), ["gh pr merge --squash --auto"], ran("no re-arm", o));
});

row("W-697-b3 a failed download still stops the merge with no log", () => {
  const w = queueMerge("w697-b3-nolog", { stdout: [runOf(4244, "2026-10-02T12:00:30Z")] }, { exit: 1, stderr: "no artifact" });
  const o = performMerge(w);
  assert.match(o.out, /state=QUEUE_FAILED run=4244/, ran("still QUEUE_FAILED", o));
  assert.match(o.out, /log: unavailable \(gh run download exited 1: no artifact\)/, ran("the log is named unavailable", o));
  assert.equal(existsSync(join(w.repo, KEPT(4244))), false, "nothing is kept");
  assert.deepEqual(mutating(w), ["gh pr merge --squash --auto"], ran("no re-arm", o));
});

row("W-697-b3 no failed run of this attempt keeps the W-347 re-arm", () => {
  // r4: a run still in progress, as gh prints it (conclusion "", gh's decoding of the API's null), is well formed and not counted
  const runs = [runOf(4100, "2026-10-02T11:50:00Z"), runOf(4245, "2026-10-02T12:00:30Z", "failure", PR_NUMBER + 1), runOf(4246, "2026-10-02T12:00:40Z", "success"), { ...runOf(4247, "2026-10-02T12:00:50Z", ""), status: "in_progress" }];
  const w = queueMerge("w697-b3-none", { stdout: runs });
  const o = performMerge(w);
  assert.match(o.out, /state=MERGED/, ran("the re-armed PR lands", o));
  assert.deepEqual(mutating(w), ["gh pr merge --squash --auto", "gh pr merge --disable-auto", "gh pr merge --squash --auto", "git fetch master:master"], ran("the W-347 re-arm runs", o));
});

row("W-697-b3 an unreadable run list holds without a re-arm", () => {
  for (const [label, runList] of [["a gh failure", { exit: 1, stderr: "run list denied" }], ["an object, not an array", { stdout: {} }]] as const) {
    const w = queueMerge(`w697-b3-unread-${label.split(" ")[1]}`, runList);
    const o = performMerge(w);
    assert.equal(o.status, 1, ran(`${label}: the merge holds`, o));
    assert.match(o.out, /the merge queue's runs are unreadable after the merge was requested; auto-merge was not re-armed/, ran(`${label}: the hold says so`, o));
    assert.deepEqual(mutating(w), ["gh pr merge --squash --auto"], ran(`${label}: no re-arm`, o));
  }
});

row("W-697-b3 malformed run entries hold without re-arm", () => {
  const good = runOf(4250, "2026-10-02T12:00:30Z");
  const without = (key: string): Record<string, unknown> => Object.fromEntries(Object.entries(good).filter(([k]) => k !== key));
  const variants: [string, unknown[], string][] = [
    ["an absent databaseId", [without("databaseId")], "databaseId is not a positive safe integer"],
    ["a string databaseId", [{ ...good, databaseId: "4250" }], "databaseId is not a positive safe integer"],
    ["an absent headBranch", [without("headBranch")], "headBranch is not a string"],
    ["a numeric status", [{ ...good, status: 1 }], "status is not a string"],
    ["a null conclusion", [{ ...good, conclusion: null }], "conclusion is not a string"],
    ["an absent createdAt", [without("createdAt")], "createdAt is not an ISO UTC time"],
    ["a createdAt that is not ISO UTC", [{ ...good, createdAt: "2026-10-02 12:00:30" }], "createdAt is not an ISO UTC time"],
    ["an entry that is not an object", [7], "an entry that is not an object"],
    ["another PR's malformed run after a success of this PR", [runOf(4251, "2026-10-02T12:00:40Z", "success"), { ...runOf(4252, "2026-10-02T12:00:50Z", "failure", PR_NUMBER + 1), databaseId: -1 }], "databaseId is not a positive safe integer"],
  ];
  for (const [i, [label, runs, why]] of variants.entries()) {
    const w = queueMerge(`w697-b3-malformed-${i}`, { stdout: runs });
    const o = performMerge(w);
    assert.equal(o.status, 1, ran(`${label}: the merge holds`, o));
    assert.ok(o.out.includes(`gh run list returned a malformed run at index ${runs.length - 1}: ${why}`), ran(`${label}: the hold names the malformed field`, o));
    assert.match(o.out, /auto-merge was not re-armed/, ran(`${label}: the hold says no re-arm`, o));
    assert.deepEqual(mutating(w), ["gh pr merge --squash --auto"], ran(`${label}: no re-arm`, o));
  }
});

row("W-697-b3 malformed status and conclusion strings hold without re-arm", () => {
  // r4 (Codex spec round 4 #1): a string outside GitHub's status and conclusion sets is malformed, never a skipped run
  const good = runOf(4260, "2026-10-02T12:00:30Z");
  const NOT_STATUS = " is not a GitHub run status";
  const NOT_CONCLUSION = " is not a GitHub run conclusion";
  const variants: [string, unknown[], string][] = [
    ["a status typo", [{ ...good, status: "complete" }], `status "complete"${NOT_STATUS}`],
    ["an upper-case status", [{ ...good, status: "Completed" }], `status "Completed"${NOT_STATUS}`],
    ["an empty status", [{ ...good, status: "" }], `status ""${NOT_STATUS}`],
    ["a conclusion typo", [{ ...good, conclusion: "fail" }], `conclusion "fail"${NOT_CONCLUSION}`],
    ["an upper-case conclusion", [{ ...good, conclusion: "FAILURE" }], `conclusion "FAILURE"${NOT_CONCLUSION}`],
    ["a status given as a conclusion", [{ ...good, conclusion: "completed" }], `conclusion "completed"${NOT_CONCLUSION}`],
    ["an empty conclusion on a completed run", [{ ...good, conclusion: "" }], "conclusion is empty on a completed run"],
    ["a conclusion typo on a run in progress", [{ ...good, status: "in_progress", conclusion: "fail" }], `conclusion "fail"${NOT_CONCLUSION}`],
    ["another PR's conclusion typo after a success of this PR", [runOf(4261, "2026-10-02T12:00:40Z", "success"), runOf(4262, "2026-10-02T12:00:50Z", "fail", PR_NUMBER + 1)], `conclusion "fail"${NOT_CONCLUSION}`],
  ];
  for (const [i, [label, runs, why]] of variants.entries()) {
    const w = queueMerge(`w697-b3-strings-${i}`, { stdout: runs });
    const o = performMerge(w);
    assert.equal(o.status, 1, ran(`${label}: the merge holds`, o));
    assert.ok(o.out.includes(`gh run list returned a malformed run at index ${runs.length - 1}: ${why}`), ran(`${label}: the hold names the value`, o));
    assert.match(o.out, /auto-merge was not re-armed/, ran(`${label}: the hold says no re-arm`, o));
    assert.deepEqual(mutating(w), ["gh pr merge --squash --auto"], ran(`${label}: no re-arm`, o));
  }
});

// b3, the kept log's inputs: a gh on PATH ahead of the fixture's stub that lets the stub answer `gh run download`, then
// reshapes the artifact it wrote (the stub writes regular files only)
const DOWNLOAD_WRAP = String.raw`#!/usr/bin/env node
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const argv = process.argv.slice(2);
const r = spawnSync(process.env.W697_STUB, argv, { stdio: "inherit" });
if (argv[0] === "run" && argv[1] === "download" && r.status === 0) {
  const log = path.join(argv[argv.indexOf("-D") + 1], "certify.log");
  const mode = process.env.W697_MODE;
  if (mode === "symlink") {
    fs.rmSync(log);
    fs.symlinkSync(process.env.W697_TARGET, log);
  } else if (mode === "fifo") {
    fs.rmSync(log);
    spawnSync("mkfifo", [log]);
  } else if (mode === "oversized") {
    fs.truncateSync(log, 16 * 1024 * 1024 + 1);
  }
}
process.exit(r.status === null ? 1 : r.status);
`;
const WRAP_BIN = scratch("w697-wrap");
writeFileSync(join(WRAP_BIN, "gh"), DOWNLOAD_WRAP, { mode: 0o755 });
function performReshaped(w: World, mode: string, target: string): ReturnType<typeof performMerge> {
  return next(w, [OPUS, "--perform", "--expect", "merge", ...["--poll-ms", "1", "--max-polls", "3"]], {
    env: { PATH: `${WRAP_BIN}:${process.env["PATH"] ?? ""}`, W697_STUB: join(BIN, "gh"), W697_MODE: mode, W697_TARGET: target },
  });
}

row("W-697-b3 a symlinked kept-log destination is unavailable and its target is unchanged", () => {
  const w = queueMerge("w697-b3-destlink", { stdout: [runOf(4270, "2026-10-02T12:00:30Z")] });
  const target = join(w.root, "victim.txt");
  writeFileSync(target, "keep me\n");
  const dest = join(w.repo, KEPT(4270));
  mkdirSync(dirname(dest), { recursive: true });
  symlinkSync(target, dest);
  const o = performMerge(w);
  assert.match(o.out, /state=QUEUE_FAILED run=4270/, ran("still QUEUE_FAILED", o));
  assert.match(o.out, /log: unavailable \(/, ran("the log is named unavailable", o));
  assert.equal(readFileSync(target, "utf8"), "keep me\n", "the symlink's target is unchanged");
  assert.equal(lstatSync(dest).isSymbolicLink(), true, "the destination is still the planted symlink");
  assert.deepEqual(mutating(w), ["gh pr merge --squash --auto"], ran("no re-arm", o));
});

row("W-697-b3 malformed certify artifacts stop with log unavailable", () => {
  const variants: [string, Record<string, string>, string, string, RegExp][] = [
    ["no certify.log", { "other.txt": "x" }, "", "", /the artifact holds 0 certify\.log files/],
    ["two certify.log files", { "certify.log": CERTIFY_LOG, "sub/certify.log": CERTIFY_LOG }, "", "", /the artifact holds 2 certify\.log files/],
    ["a symlinked certify.log", { "certify.log": CERTIFY_LOG }, "symlink", "target", /which is not a regular file/],
    ["a certify.log that is not a regular file", { "certify.log": CERTIFY_LOG }, "fifo", "", /which is not a regular file/],
    ["an oversized certify.log", { "certify.log": CERTIFY_LOG }, "oversized", "", /certify\.log cannot be read: target exceeds/],
  ];
  for (const [i, [label, files, mode, target, why]] of variants.entries()) {
    const run = 4280 + i;
    const w = queueMerge(`w697-b3-artifact-${i}`, { stdout: [runOf(run, "2026-10-02T12:00:30Z")] }, { files });
    const t = join(w.root, "outside.txt");
    writeFileSync(t, "outside\n");
    const o = performReshaped(w, mode, target === "" ? "" : t);
    assert.match(o.out, new RegExp(`state=QUEUE_FAILED run=${run}`), ran(`${label}: still QUEUE_FAILED`, o));
    assert.match(o.out, /log: unavailable \(/, ran(`${label}: the log is named unavailable`, o));
    assert.match(o.out, why, ran(`${label}: the reason names the input`, o));
    assert.equal(existsSync(join(w.repo, KEPT(run))), false, `${label}: nothing is kept`);
    assert.deepEqual(mutating(w), ["gh pr merge --squash --auto"], ran(`${label}: no re-arm`, o));
  }
});
