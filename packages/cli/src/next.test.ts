/**
 * W-179: one behaviour group of the next.test.ts rows (studio/briefs/W-179.md); the fixture is ./next-world.test.ts.
 * W-124 behaviour 3 and its TERMINALS table stay here: ladder-followon.test.ts (W-128 behaviour 2) reads this file.
 * Select one row with --test-name-pattern='^<row id>\s'.
 * W-227 rows b1-b2 (studio/briefs/W-227.md): cleanup clears an empty folder git does not list, directly under .worktrees/.
 * W-669 rows b1-b2 (studio/briefs/W-669.md): a sandbox-held admin directory does not hold cleanup; the installed guard's sync prunes it.
 * W-834 rows b2-b4 (studio/briefs/W-834.md): the Sol spec review ceiling at the spec rung (D-302 ruling 3).
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, statSync, symlinkSync, writeFileSync, appendFileSync, lstatSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { BODY, BRANCH, HERE, MAIN, MIN_CHECKS, OID_UNFETCHED, OPUS, Out, PR_NUMBER, REAL_GIT, REPO_ROOT, SETUP_ENV, SLUG, SlotName, SlotValue, TITLE, TSX, World, advanceOrigin, advanceSource, branchExists, cand, check, expectHeld, expectStep, failingGit, ghCalls, ghMerges, git, gitCalls, gitOk, greens, headOf, landMerge, mergedList, mutating, next, openList, performMerge, performPr, pushed, ran, remoteBranchExists, reviewed, runs, scenario, scratch, tipOf, unmatched, viewOf, world, BRIEF_REL, T, briefText, put, review, reviewerOrder, sign, specHeld, specLog, specNext, srWorld, editRecord, commit } from "./next-world.test.js";

/** An open PR on the tip whose merge lands (and reads back MERGED) once `gh pr merge` has been called. */
function landing(w: World, extra: Partial<Record<SlotName, SlotValue>> = {}): string {
  const flag = join(w.root, "merged.flag");
  const m = w.mergeOid ?? landMerge(w, false);
  scenario(w, {
    list: openList(w),
    view: { replies: [{ stdout: viewOf(cand(w, { state: "OPEN" })) }], alts: [{ ifExists: flag, replies: [{ stdout: viewOf(cand(w, { state: "MERGED", merge: m })) }] }] },
    merge: { replies: [{ stdout: "", touch: flag }] },
    ...extra,
  });
  return flag;
}
const performCleanup = (w: World): Out => next(w, [OPUS, "--perform", "--expect", "cleanup"]);
/** The terminal state a performed rung reports. */
function terminal(o: Out): string {
  const text = o.out + o.err;
  const states = [...text.matchAll(/state=([A-Z_]+)/g)];
  if (states.length) return states[states.length - 1]![1]!;
  if (/refusing|held/i.test(text)) return "REFUSED";
  if (new RegExp(`\\b${PR_NUMBER}\\b`).test(text)) return "CREATED";
  return "?";
}
const callIndex = (w: World, pred: (a: string[]) => boolean): number => gitCalls(w).findIndex(pred);

type TerminalName = "CHECKS_FAILED" | "GHAS_STOP" | "MERGE_FAILED" | "MERGED" | "QUEUE_REJECTED" | "CONFLICT" | "dirty tree" | "on master" | "CREATED";
const TERMINALS: { name: TerminalName; kind: "merge" | "pr"; terminal: string; calls: string[] }[] = [
  { name: "CHECKS_FAILED", kind: "merge", terminal: "CHECKS_FAILED", calls: [] },
  { name: "GHAS_STOP", kind: "merge", terminal: "GHAS_STOP", calls: [] },
  { name: "MERGE_FAILED", kind: "merge", terminal: "MERGE_FAILED", calls: ["gh pr merge --squash --auto"] },
  { name: "MERGED", kind: "merge", terminal: "MERGED", calls: ["gh pr merge --squash --auto", "git fetch master:master"] },
  { name: "QUEUE_REJECTED", kind: "merge", terminal: "QUEUE_REJECTED", calls: ["gh pr merge --squash --auto"] },
  { name: "CONFLICT", kind: "pr", terminal: "CONFLICT", calls: ["git fetch master:master", "git rebase", "git rebase --abort"] },
  { name: "dirty tree", kind: "pr", terminal: "REFUSED", calls: [] },
  { name: "on master", kind: "pr", terminal: "REFUSED", calls: [] },
  { name: "CREATED", kind: "pr", terminal: "CREATED", calls: ["git fetch master:master", "git rebase", "git push --force-with-lease", "gh pr create"] },
];
/** A fresh world for one terminal-state scenario. */
function terminalWorld(name: TerminalName): World {
  const tag = `b3-terminal-${name.replace(/\W+/g, "-")}`;
  switch (name) {
    case "CHECKS_FAILED": {
      const w = pushed(tag);
      scenario(w, { list: openList(w), checks: { stdout: [...greens(MIN_CHECKS), check("lint", "fail")] } });
      return w;
    }
    case "GHAS_STOP": {
      const w = pushed(tag);
      scenario(w, { list: openList(w), alerts: { stdout: [{ number: 1, state: "open" }] } });
      return w;
    }
    case "MERGE_FAILED": {
      const w = pushed(tag);
      scenario(w, { list: openList(w), merge: { exit: 1, stderr: "merge refused" } });
      return w;
    }
    case "MERGED": {
      const w = pushed(tag);
      landing(w);
      return w;
    }
    case "QUEUE_REJECTED": {
      const w = pushed(tag);
      const flag = join(w.root, "merged.flag");
      scenario(w, {
        list: openList(w),
        view: { replies: [{ stdout: viewOf(cand(w, { state: "OPEN" })) }], alts: [{ ifExists: flag, replies: [{ stdout: viewOf(cand(w, { state: "CLOSED" })) }] }] },
        merge: { replies: [{ stdout: "", touch: flag }] },
      });
      return w;
    }
    case "CONFLICT": {
      const w = reviewed(tag, { mainOnMaster: false }, (x) => advanceSource(x));
      advanceOrigin(w, "source.txt", "candidate source\ntrunk change\n");
      return w;
    }
    case "dirty tree": {
      const w = reviewed(tag, { mainOnMaster: false });
      appendFileSync(join(w.wtStudio, "notes.md"), "uncommitted bookkeeping edit\n");
      return w;
    }
    case "on master": {
      const w = reviewed(tag, { mainOnMaster: false });
      git(w.wt, ["switch", "-q", "master"]);
      return w;
    }
    case "CREATED":
      return reviewed(tag, { mainOnMaster: false });
  }
}

if (runs(3)) {
  test("W-124 behaviour 3: pr, merge and cleanup run in order and fail closed on gh", { timeout: 3_600_000 }, () => {
    // the verb's own terminal line, from a scenario that never sleeps
    const first = pushed("b3-first");
    scenario(first, { list: openList(first), merge: { exit: 1, stderr: "merge refused" } });
    const firstOut = performMerge(first);
    assert.match(firstOut.out, /state=MERGE_FAILED/, ran("a performed merge prints state=MERGE_FAILED", firstOut));
    assert.equal(firstOut.status, 1, ran("MERGE_FAILED exits 1", firstOut));

    // reads: fixed --json field lists, never -q or text greps; -R <slug> and --match-head-commit are the declared divergences
    const reads = pushed("b3-reads");
    landing(reads);
    const readsOut = performMerge(reads);
    assert.match(readsOut.out, /state=MERGED/, ran("the landing scenario merges", readsOut));
    assert.deepEqual(unmatched(reads), [], "the verb made no gh call the scenario did not expect");
    const gh = ghCalls(reads);
    assert.ok(gh.length > 0 && gh.filter((a) => a[0] !== "repo" && a[0] !== "api").every((a) => a.includes("-R") && a[a.indexOf("-R") + 1] === SLUG), "-R <slug> is pinned on every gh call that accepts it");
    for (const a of gh) assert.ok(!a.includes("-q") && !a.includes("--jq") && !a.includes("--template"), `no -q/--jq read: gh ${a.join(" ")}`);
    const list = gh.find((a) => a[0] === "pr" && a[1] === "list");
    assert.match(list?.[list.indexOf("--json") + 1] ?? "", /headRefOid/, "pr list reads a fixed --json field list");
    const checksCall = gh.find((a) => a[0] === "pr" && a[1] === "checks");
    assert.equal(checksCall?.[checksCall.indexOf("--json") + 1], "name,bucket,state", "pr checks reads --json name,bucket,state");
    assert.ok(gh.some((a) => a[0] === "api" && a.some((x) => x.startsWith(`repos/${SLUG}/code-scanning/alerts`))), "GHAS alerts come from gh api repos/<slug>/code-scanning/alerts");
    const mergeCall = ghMerges(reads)[0];
    assert.ok(mergeCall?.includes("--squash") && mergeCall.includes("--auto"), "the first merge is --squash --auto");
    assert.equal(mergeCall?.[mergeCall.indexOf("--match-head-commit") + 1], headOf(reads), "gh pr merge pins --match-head-commit <headRefOid>");
    assert.deepEqual(mutating(reads), ["gh pr merge --squash --auto", "git fetch master:master"], "MERGED is reported only after the merge and the trunk fetch");
    assert.equal(gitOk(reads.repo, ["merge-base", "--is-ancestor", reads.mergeOid!, "refs/heads/master"]), true, "the local trunk contains the merge commit");

    // terminal states: the verb reaches each one through its ordered mutating calls and no unexpected gh call
    for (const p of TERMINALS) {
      const b = terminalWorld(p.name);
      const v = p.kind === "merge" ? performMerge(b) : performPr(b);
      assert.equal(terminal(v), p.terminal, ran(`terminal ${p.name}: verb terminal state`, v));
      assert.deepEqual(mutating(b), p.calls, `terminal ${p.name}: the verb's ordered mutating calls`);
      assert.deepEqual(unmatched(b), [], `terminal ${p.name}: the verb made no unexpected gh call`);
    }

    // pr: what the verb creates and how
    const created = terminalWorld("CREATED");
    performPr(created);
    const createCall = ghCalls(created).find((a) => a[0] === "pr" && a[1] === "create") ?? [];
    assert.ok(createCall.includes("-R"), "gh pr create is pinned to -R <slug>");
    assert.equal(createCall[createCall.indexOf("--base") + 1], "master", "gh pr create --base master");
    assert.equal(createCall[createCall.indexOf("--head") + 1], BRANCH, "gh pr create --head opus/<id>");
    assert.equal(createCall[createCall.indexOf("--title") + 1], TITLE);
    assert.equal(createCall[createCall.indexOf("--body-file") + 1], BODY);
    const push = gitCalls(created).find((a) => a[0] === "push" && a.some((x) => x.startsWith("--force-with-lease"))) ?? [];
    assert.ok(push.includes(BRANCH), "the branch is pushed with --force-with-lease");
    const namedOnly = terminalWorld("CREATED");
    const named = performPr(namedOnly, []);
    expectStep(named, "pr", "named", "without --title and --body-file pr only names the command");
    assert.equal(named.status, 0, ran("named pr exit", named));
    assert.ok(named.kv.has("command"), ran("and prints the command", named));
    assert.deepEqual(mutating(namedOnly), [], "nothing is fetched, rebased, pushed or created");

    const reuse = reviewed("b3-reuse", { mainOnMaster: false });
    scenario(reuse, { list: openList(reuse, { state: "OPEN", oid: "8".repeat(40) }) });
    performPr(reuse);
    assert.deepEqual(mutating(reuse), ["git fetch master:master", "git rebase", "git push --force-with-lease"], "an existing OPEN PR is reused, never duplicated");

    const moved = reviewed("b3-rebase-source", { mainOnMaster: false });
    advanceOrigin(moved, "trunk.txt", "a new trunk file changes the SOURCE tree\n");
    const movedOut = performPr(moved);
    assert.deepEqual(mutating(moved), ["git fetch master:master", "git rebase"], "a rebase that changes the SOURCE tree stops before push and PR");
    assert.match(movedOut.out, /\bbuild\b/, ran("and re-derives (build)", movedOut));

    // merge: update when BEHIND, queue rejection/timeout, HEAD_MOVED, direct merge only when CLEAN
    const behind = pushed("b3-behind");
    const updated = join(behind.root, "updated.flag");
    const behindFlag = join(behind.root, "merged.flag");
    const behindM = landMerge(behind, false);
    scenario(behind, {
      list: openList(behind),
      view: {
        replies: [{ stdout: viewOf(cand(behind, { state: "OPEN", mss: "BEHIND" })) }],
        alts: [
          { ifExists: behindFlag, replies: [{ stdout: viewOf(cand(behind, { state: "MERGED", merge: behindM })) }] },
          { ifExists: updated, replies: [{ stdout: viewOf(cand(behind, { state: "OPEN", mss: "CLEAN" })) }] },
        ],
      },
      update: { stdout: "", touch: updated },
      merge: { replies: [{ stdout: "", touch: behindFlag }] },
    });
    performMerge(behind);
    assert.deepEqual(mutating(behind), ["gh pr update-branch", "gh pr merge --squash --auto", "git fetch master:master"], "gh pr update-branch when BEHIND, before the merge");

    const queuedBehind = pushed("b3-queued-behind");
    const queuedMerged = join(queuedBehind.root, "merged.flag");
    const queuedUpdated = join(queuedBehind.root, "updated.flag");
    const queuedM = landMerge(queuedBehind, false);
    scenario(queuedBehind, {
      list: openList(queuedBehind),
      view: {
        replies: [{ stdout: viewOf(cand(queuedBehind, { state: "OPEN" })) }],
        alts: [
          { ifExists: queuedUpdated, replies: [{ stdout: viewOf(cand(queuedBehind, { state: "MERGED", merge: queuedM })) }] },
          { ifExists: queuedMerged, replies: [{ stdout: viewOf(cand(queuedBehind, { state: "OPEN", mss: "BEHIND" })) }] },
        ],
      },
      update: { stdout: "", touch: queuedUpdated },
      merge: { replies: [{ stdout: "", touch: queuedMerged }] },
    });
    performMerge(queuedBehind);
    assert.deepEqual(mutating(queuedBehind), ["gh pr merge --squash --auto", "gh pr update-branch", "git fetch master:master"], "an update when BEHIND while queued");

    const direct = pushed("b3-direct");
    const directFlag = join(direct.root, "merged.flag");
    const directM = landMerge(direct, false);
    scenario(direct, {
      list: openList(direct),
      view: { replies: [{ stdout: viewOf(cand(direct, { state: "OPEN", mss: "CLEAN" })) }], alts: [{ ifExists: directFlag, replies: [{ stdout: viewOf(cand(direct, { state: "MERGED", merge: directM })) }] }] },
      merge: { replies: [{ stdout: "" }, { stdout: "", touch: directFlag }] },
    });
    performMerge(direct);
    assert.deepEqual(mutating(direct), ["gh pr merge --squash --auto", "gh pr merge --squash", "git fetch master:master"], "a direct merge follows only when CLEAN with every check pass");
    const directCall = ghMerges(direct)[1] ?? [];
    assert.equal(directCall[directCall.indexOf("--match-head-commit") + 1], headOf(direct), "the direct merge also pins --match-head-commit");

    const blocked = pushed("b3-blocked");
    scenario(blocked, { list: openList(blocked), view: { stdout: viewOf(cand(blocked, { state: "OPEN", mss: "BLOCKED" })) } });
    const blockedOut = performMerge(blocked);
    assert.match(blockedOut.out, /state=QUEUE_TIMEOUT/, ran("a BLOCKED green PR waits and ends QUEUE_TIMEOUT (a BLOCKED PR is never merged directly)", blockedOut));
    assert.deepEqual(mutating(blocked), ["gh pr merge --squash --auto"], "BLOCKED is never merged directly");

    const movedHead = pushed("b3-head-moved");
    const movedFlag = join(movedHead.root, "merged.flag");
    scenario(movedHead, {
      list: openList(movedHead),
      view: { replies: [{ stdout: viewOf(cand(movedHead, { state: "OPEN" })) }], alts: [{ ifExists: movedFlag, replies: [{ stdout: viewOf(cand(movedHead, { state: "OPEN", oid: "7".repeat(40) })) }] }] },
      merge: { replies: [{ stdout: "", touch: movedFlag }] },
    });
    const movedHeadOut = performMerge(movedHead);
    assert.match(movedHeadOut.out, /state=HEAD_MOVED/, ran("a head that moves from the pinned oid is HEAD_MOVED", movedHeadOut));
    assert.deepEqual(mutating(movedHead), ["gh pr merge --squash --auto"], "nothing more is done after HEAD_MOVED");

    // merge refusals: GHAS (alerts, API error, non-array), too few passing checks, skipping/cancel not counted
    const refuse = (row: string, over: Partial<Record<SlotName, SlotValue>>, state?: RegExp): void => {
      const w = pushed(`b3-refuse-${row.replace(/\W+/g, "-")}`);
      scenario(w, { list: openList(w), ...over });
      const o = performMerge(w);
      assert.equal(o.status, 1, ran(`merge refuses: ${row}`, o));
      if (state) assert.match(o.out, state, ran(`${row}: terminal state`, o));
      assert.deepEqual(mutating(w), [], `${row}: no mutating call`);
    };
    refuse("an API error on the GHAS read", { alerts: { exit: 1, stderr: "HTTP 403" } }, /state=GHAS_STOP/);
    refuse("a non-array reply on the GHAS read", { alerts: { stdout: { message: "Not Found" } } }, /state=GHAS_STOP/);
    refuse("fewer than MIN_CHECKS passing checks", { checks: { stdout: greens(MIN_CHECKS - 1) } });
    refuse("skipping and cancel checks do not count toward MIN_CHECKS", {
      checks: { stdout: [...greens(MIN_CHECKS - 1), check("s1", "skipping"), check("s2", "skipping"), check("c1", "cancel")] },
    });

    // a passed check named pending-review is not pending (the bucket decides, never the name)
    const pendingName = pushed("b3-pending-name");
    landing(pendingName, { checks: { stdout: [...greens(MIN_CHECKS), check("pending-review", "pass")] } });
    const pendingOut = performMerge(pendingName);
    assert.match(pendingOut.out, /state=MERGED/, ran("a check NAMED pending-review that passed does not block the merge", pendingOut));

    // an untracked file does not refuse pr (only tracked changes count as dirty)
    const untracked = reviewed("b3-untracked", { mainOnMaster: false });
    writeFileSync(join(untracked.wt, "scratch.txt"), "untracked\n");
    performPr(untracked);
    assert.ok(mutating(untracked).includes("gh pr create"), "an untracked file does not refuse pr");

    // a PR already MERGED: only the fetch and the re-check
    const merged = pushed("b3-already-merged");
    const mergedM = landMerge(merged, false);
    scenario(merged, { list: mergedList(merged, { merge: mergedM }) });
    const mergedOut = performMerge(merged);
    assert.match(mergedOut.out, /state=MERGED/, ran("an already-MERGED PR prints state=MERGED after the fetch and re-check", mergedOut));
    assert.deepEqual(mutating(merged), ["git fetch master:master"], "no update-branch and no merge for a MERGED PR");
    assert.deepEqual(gitCalls(merged).filter((a) => a[0] === "branch" || (a[0] === "worktree" && a[1] === "add")), [], "and no branch creation");
    const stuck = pushed("b3-merged-not-contained");
    scenario(stuck, { list: mergedList(stuck, { merge: OID_UNFETCHED }) });
    const stuckOut = performMerge(stuck);
    expectHeld(stuckOut, "a merge commit still not contained after the fetch");
    assert.ok(stuckOut.out.includes(OID_UNFETCHED.slice(0, 12)), ran("held names the merge commit", stuckOut));
    assert.equal(ghMerges(stuck).length, 0, "and issues no merge");

    // fail closed: one row per mode, each held, exit 1, zero mutating calls
    const fc = pushed("b3-failclosed");
    const good = cand(fc, { state: "OPEN" });
    const pad = "x".repeat(1_100_000);
    const modes: [string, Partial<Record<SlotName, SlotValue>>][] = [
      ["gh exits non-zero (pr list)", { list: { stdout: "", stderr: "HTTP 502", exit: 3 } }],
      ["empty output (pr list)", { list: { stdout: "" } }],
      ["non-JSON (pr list)", { list: { stdout: "<html>bad gateway</html>" } }],
      ["a missing required field (pr list)", { list: { stdout: [cand(fc, { state: "OPEN", drop: ["headRefOid"] })] } }],
      ["an unknown state (pr list)", { list: { stdout: [cand(fc, { state: "WEIRD" as "OPEN" })] } }],
      ["an unknown mergeStateStatus (pr list)", { list: { stdout: [cand(fc, { state: "OPEN", mss: "WOBBLY" })] } }],
      ["output over 1 MiB (pr list)", { list: { stdout: [good, { pad }] } }],
      ["gh exits non-zero (pr checks)", { checks: { stdout: "", stderr: "HTTP 502", exit: 3 } }],
      ["empty output (pr checks)", { checks: { stdout: "" } }],
      ["non-JSON (pr checks)", { checks: { stdout: "no checks reported" } }],
      ["a missing required field (pr checks)", { checks: { stdout: [...greens().slice(0, 5), { name: "no-bucket", state: "SUCCESS" }] } }],
      ["an unknown bucket (pr checks)", { checks: { stdout: [...greens().slice(0, 5), check("odd", "weird")] } }],
      ["output over 1 MiB (pr checks)", { checks: { stdout: [...greens(), { name: "pad", bucket: "pass", state: "SUCCESS", pad }] } }],
      ["an empty check list (pr checks)", { checks: { stdout: [] } }],
    ];
    for (const [mode, over] of modes) {
      scenario(fc, { list: { stdout: [good] }, ...over });
      const o = performMerge(fc);
      expectHeld(o, `fail closed: ${mode}`);
      assert.deepEqual(mutating(fc), [], `fail closed: ${mode}: zero mutating calls`);
    }

    // cleanup: deletions in order, each after a fresh MERGED read
    const cleanupWorld = (tag: string): World => {
      const w = world(tag, "merge", { mainOnMaster: false });
      scenario(w, { list: mergedList(w), view: { stdout: viewOf(cand(w, { state: "MERGED" })) } });
      return w;
    };
    const outcome = (o: Out, what: RegExp): string => {
      const line = o.out.split("\n").find((l) => what.test(l) && /(ran|skipped \(absent\)|held)/.test(l));
      return /\b(ran|skipped \(absent\)|held)(?!\w)/.exec(line ?? "")?.[1] ?? "(not reported)";
    };
    const WORKTREE = /worktree/i;
    const LOCAL = /^\s*(local )?branch/i;
    const REMOTE = /remote/i;
    const gone = (w: World): void => {
      assert.equal(existsSync(w.wt), false, "the worktree is gone");
      assert.equal(branchExists(w), false, "the local branch is gone");
      assert.equal(remoteBranchExists(w), false, "the remote branch is gone");
    };
    const full = cleanupWorld("b3-cleanup-full");
    const fullTip = tipOf(full);
    const fullOut = performCleanup(full);
    expectStep(fullOut, "cleanup", "performed", "cleanup performed");
    gone(full);
    assert.deepEqual([outcome(fullOut, WORKTREE), outcome(fullOut, LOCAL), outcome(fullOut, REMOTE)], ["ran", "ran", "ran"], ran("every deletion is reported", fullOut));
    const order = [
      callIndex(full, (a) => a[0] === "worktree" && a[1] === "remove"),
      callIndex(full, (a) => a[0] === "update-ref" && a[1] === "-d" && a.includes(`refs/heads/${BRANCH}`)),
      callIndex(full, (a) => a[0] === "push" && a.includes("--delete")),
    ];
    assert.ok(order[0]! >= 0 && order[0]! < order[1]! && order[1]! < order[2]!, `worktree, then branch, then remote: ${order.join(",")}`);
    const removal = gitCalls(full)[order[0]!] ?? [];
    assert.ok(!removal.includes("--force") && removal.includes("--") && removal.includes(full.wt), "git worktree remove -- <path>, never --force");
    assert.ok(gitCalls(full)[order[1]!]?.includes(fullTip), "update-ref -d is a compare-and-swap on the tip");
    assert.ok(gitCalls(full)[order[2]!]?.includes(`--force-with-lease=refs/heads/${BRANCH}:${headOf(full)}`), "the remote delete is leased on the merged headRefOid");

    // a flip to OPEN between the re-reads stops the later deletions
    const flipped2 = world("b3-cleanup-flip", "merge", { mainOnMaster: false });
    const open = [cand(flipped2, { state: "OPEN" })];
    scenario(flipped2, {
      list: { replies: [{ stdout: [cand(flipped2, { state: "MERGED" })] }], alts: [{ ifMissing: flipped2.wt, replies: [{ stdout: open }] }] },
      view: { replies: [{ stdout: viewOf(cand(flipped2, { state: "MERGED" })) }], alts: [{ ifMissing: flipped2.wt, replies: [{ stdout: viewOf(open[0]!) }] }] },
    });
    const flippedOut = performCleanup(flipped2);
    assert.equal(flippedOut.status, 1, ran("a flipped PR holds", flippedOut));
    assert.equal(existsSync(flipped2.wt), false, "the first deletion ran");
    assert.equal(branchExists(flipped2), true, "the later deletions did not (branch)");
    assert.equal(remoteBranchExists(flipped2), true, "the later deletions did not (remote)");

    // nothing is touched for a dirty worktree, a branch ahead of the merge, an OPEN PR, a CLOSED-unmerged PR
    const untouched = (w: World, row: string): void => {
      assert.equal(existsSync(w.wt), true, `${row}: worktree untouched`);
      assert.equal(branchExists(w), true, `${row}: branch untouched`);
      assert.equal(remoteBranchExists(w), true, `${row}: remote untouched`);
    };
    const dirty = cleanupWorld("b3-cleanup-dirty");
    appendFileSync(join(dirty.wt, "source.txt"), "uncommitted\n");
    const dirtyOut = performCleanup(dirty);
    assert.equal(dirtyOut.status, 1, ran("a dirty worktree holds", dirtyOut));
    untouched(dirty, "dirty worktree");
    const ahead = world("b3-cleanup-ahead", "merge", { mainOnMaster: false });
    const mergedTip = tipOf(ahead);
    advanceSource(ahead, false);
    scenario(ahead, { list: mergedList(ahead, { oid: mergedTip }), view: { stdout: viewOf(cand(ahead, { state: "MERGED", oid: mergedTip })) } });
    const aheadOut = performCleanup(ahead);
    assert.equal(aheadOut.status, 1, ran("a local branch ahead of the merged PR holds", aheadOut));
    untouched(ahead, "branch ahead of the merge");
    const openPr = cleanupWorld("b3-cleanup-open");
    scenario(openPr, { list: openList(openPr) });
    assert.equal(performCleanup(openPr).status, 1, "an OPEN PR is not cleaned up (the PR 127 shape)");
    untouched(openPr, "OPEN PR");
    const closedPr = cleanupWorld("b3-cleanup-closed");
    scenario(closedPr, { list: { stdout: [cand(closedPr, { state: "CLOSED" })] } });
    assert.equal(performCleanup(closedPr).status, 1, "a CLOSED-unmerged PR is not cleaned up");
    untouched(closedPr, "CLOSED-unmerged PR");

    // idempotent resume after an interrupted cleanup
    const r1 = cleanupWorld("b3-resume-1");
    git(r1.repo, ["worktree", "remove", "--force", r1.wt]);
    const r1Out = performCleanup(r1);
    gone(r1);
    assert.deepEqual([outcome(r1Out, WORKTREE), outcome(r1Out, LOCAL), outcome(r1Out, REMOTE)], ["skipped (absent)", "ran", "ran"], ran("worktree removed, branch present", r1Out));
    const r2 = cleanupWorld("b3-resume-2");
    git(r2.repo, ["worktree", "remove", "--force", r2.wt]);
    git(r2.repo, ["branch", "-D", BRANCH]);
    const r2Out = performCleanup(r2);
    gone(r2);
    assert.deepEqual([outcome(r2Out, WORKTREE), outcome(r2Out, LOCAL), outcome(r2Out, REMOTE)], ["skipped (absent)", "skipped (absent)", "ran"], ran("worktree and branch gone, remote present", r2Out));
    const r3 = cleanupWorld("b3-resume-3");
    rmSync(r3.wt, { recursive: true, force: true });
    const r3Out = performCleanup(r3);
    assert.equal(r3Out.status, 0, ran("a worktree directory deleted by hand is pruned", r3Out));
    gone(r3);
    assert.ok(callIndex(r3, (a) => a[0] === "worktree" && a[1] === "prune") >= 0, "git worktree prune ran for the prunable entry");
    assert.ok(gitCalls(r3).every((a) => !(a[0] === "worktree" && a.includes("--force"))), "and never --force");
    const r4 = world("b3-resume-4", "cleanup");
    scenario(r4, { list: mergedList(r4) });
    expectStep(next(r4, [OPUS]), "done", "named", "worktree, branch and remote all gone: the rung is met and the step is done");
    const r5 = cleanupWorld("b3-resume-5");
    git(r5.repo, ["worktree", "remove", "--force", r5.wt]);
    mkdirSync(r5.wt, { recursive: true });
    writeFileSync(join(r5.wt, "keep.txt"), "not a worktree\n");
    const r5Out = performCleanup(r5);
    assert.equal(r5Out.status, 1, ran("a directory that is not the registered worktree is held", r5Out));
    assert.equal(readFileSync(join(r5.wt, "keep.txt"), "utf8"), "not a worktree\n", "and left untouched");
    assert.equal(branchExists(r5), true, "the branch is left alone too");
  });
}

// ---------------------------------------------------------------------------
// round-1 fix pass (censor findings 1-2, sec-lead findings 1-3): each row is its
// own test so every red shows by itself
// ---------------------------------------------------------------------------
const lines = (o: Out): string[] => o.out.split("\n");
const CONTROLS = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/;
/** A parentless commit with the opus tree: known locally, never a descendant of the reviewed head. */
const strangerCommit = (w: World): string => git(w.repo, ["commit-tree", git(w.repo, ["rev-parse", `${tipOf(w)}^{tree}`]), "-m", "not descended from the reviewed head"]);
/** A commit on top of the opus tip, pushed over the origin's opus branch (what `update-branch` would produce). */
function pushChild(w: World): string {
  const child = git(w.repo, ["commit-tree", git(w.repo, ["rev-parse", `${tipOf(w)}^{tree}`]), "-p", tipOf(w), "-m", "update-branch merge"]);
  git(w.repo, ["push", "-q", "origin", `${child}:refs/heads/${BRANCH}`]);
  return child;
}

if (runs(3)) {
  test("W-124 behaviour 3 (round-1 fix C): a BEHIND PR on another head than the reviewed pin is HEAD_MOVED with nothing mutated", { timeout: 1_800_000 }, () => {
    const w = pushed("r1-c-different");
    scenario(w, { list: openList(w), view: { stdout: viewOf(cand(w, { state: "OPEN", mss: "BEHIND", oid: "7".repeat(40) })) } });
    const o = performMerge(w);
    assert.match(o.out, /state=HEAD_MOVED/, ran("a BEHIND view on another oid is HEAD_MOVED", o));
    assert.equal(o.status, 1, ran("HEAD_MOVED exits 1", o));
    assert.deepEqual(mutating(w), [], "no update-branch and no merge call");
  });

  test("W-124 behaviour 3 (round-1 fix C): a head after update-branch that does not descend from the pin is HEAD_MOVED", { timeout: 1_800_000 }, () => {
    const w = pushed("r1-c-diverged");
    const stranger = strangerCommit(w);
    git(w.repo, ["push", "-q", "--force", "origin", `${stranger}:refs/heads/${BRANCH}`]);
    const updated = join(w.root, "updated.flag");
    scenario(w, {
      list: openList(w),
      view: { replies: [{ stdout: viewOf(cand(w, { state: "OPEN", mss: "BEHIND" })) }], alts: [{ ifExists: updated, replies: [{ stdout: viewOf(cand(w, { state: "OPEN", mss: "CLEAN", oid: stranger })) }] }] },
      update: { stdout: "", touch: updated },
    });
    const o = performMerge(w);
    assert.match(o.out, /state=HEAD_MOVED/, ran("an unrelated post-update head is HEAD_MOVED", o));
    assert.deepEqual(mutating(w), ["gh pr update-branch"], "the new head is never adopted: no merge call");
  });

  test("W-124 behaviour 3 (round-1 fix C): a head that moved while queued and does not descend from the pin is HEAD_MOVED", { timeout: 1_800_000 }, () => {
    const w = pushed("r1-c-queued");
    const stranger = strangerCommit(w);
    git(w.repo, ["push", "-q", "--force", "origin", `${stranger}:refs/heads/${BRANCH}`]);
    const merged = join(w.root, "merged.flag");
    const updated = join(w.root, "updated.flag");
    scenario(w, {
      list: openList(w),
      view: {
        replies: [{ stdout: viewOf(cand(w, { state: "OPEN" })) }],
        alts: [
          { ifExists: updated, replies: [{ stdout: viewOf(cand(w, { state: "OPEN", mss: "CLEAN", oid: stranger })) }] },
          { ifExists: merged, replies: [{ stdout: viewOf(cand(w, { state: "OPEN", mss: "BEHIND" })) }] },
        ],
      },
      update: { stdout: "", touch: updated },
      merge: { replies: [{ stdout: "", touch: merged }] },
    });
    const o = performMerge(w);
    assert.match(o.out, /state=HEAD_MOVED/, ran("a queued re-pin onto an unrelated head is HEAD_MOVED", o));
    assert.deepEqual(mutating(w), ["gh pr merge --squash --auto", "gh pr update-branch"], "no direct merge on the unreviewed head");
  });

  test("W-124 behaviour 3 (round-1 fix C): a post-update head that descends from the pin is adopted and merged", { timeout: 1_800_000 }, () => {
    const w = pushed("r1-c-descends");
    const child = pushChild(w);
    const m = landMerge(w, false);
    const updated = join(w.root, "updated.flag");
    const merged = join(w.root, "merged.flag");
    scenario(w, {
      list: openList(w),
      view: {
        replies: [{ stdout: viewOf(cand(w, { state: "OPEN", mss: "BEHIND" })) }],
        alts: [
          { ifExists: merged, replies: [{ stdout: viewOf(cand(w, { state: "MERGED", merge: m, oid: child })) }] },
          { ifExists: updated, replies: [{ stdout: viewOf(cand(w, { state: "OPEN", mss: "CLEAN", oid: child })) }] },
        ],
      },
      update: { stdout: "", touch: updated },
      merge: { replies: [{ stdout: "", touch: merged }] },
    });
    const o = performMerge(w);
    assert.match(o.out, /state=MERGED/, ran("a descendant head is adopted", o));
    assert.deepEqual(mutating(w), ["gh pr update-branch", "gh pr merge --squash --auto", "git fetch master:master"]);
    const call = ghMerges(w)[0] ?? [];
    assert.equal(call[call.indexOf("--match-head-commit") + 1], child, "the merge is pinned to the descendant head");
  });

  test("W-124 behaviour 3 (round-1 fix D): a failing check named with a newline or control cannot inject a state= line", { timeout: 1_800_000 }, () => {
    const w = pushed("r1-d-check");
    const evil = "evil\nstate=MERGED\u0085state=MERGED\u001b[31m";
    const long = "n".repeat(600);
    scenario(w, { list: openList(w), checks: { stdout: [...greens(MIN_CHECKS), check(evil, "fail"), check(long, "fail")] } });
    const o = performMerge(w);
    assert.deepEqual(lines(o).filter((l) => /^\s*state=/.test(l)), ["state=CHECKS_FAILED"], ran("the only state= line is the real one", o));
    assert.doesNotMatch(o.out.replace(/\n/g, ""), CONTROLS, ran("no control character reaches the output", o));
    assert.ok(lines(o).every((l) => l.length < 260), ran("an element is clipped", o));
  });

  test("W-124 behaviour 3 (round-1 fix D): gh stderr carries no control character into the output", { timeout: 1_800_000 }, () => {
    const w = pushed("r1-d-stderr");
    scenario(w, { list: openList(w), merge: { exit: 1, stderr: "boom\u0085state=MERGED\u001b[31m" } });
    const o = performMerge(w);
    assert.match(o.out, /state=MERGE_FAILED/, ran("the real terminal state", o));
    assert.doesNotMatch(o.out.replace(/\n/g, ""), CONTROLS, ran("gh stderr carries no control character", o));
  });

  test("W-124 behaviour 3 (round-1 fix D): an unknown PR state carries no control character into the output", { timeout: 1_800_000 }, () => {
    const odd = reviewed("r1-d-state", { mainOnMaster: false });
    scenario(odd, { list: { stdout: [{ ...cand(odd, { state: "OPEN" }), state: "OPEN\u0085state=MERGED" }] } });
    const held = next(odd, [OPUS]);
    assert.match(held.first, /held$/, ran("an unknown state is held", held));
    assert.doesNotMatch(held.out.replace(/\n/g, ""), CONTROLS, ran("the unknown-state JSON carries no control character", held));
  });
}

test("W-311-b1 behaviour 1: one CLI start leaves tsx's compile cache entries written, and the env this file builds for its children keeps the test's TMPDIR, and a verb that leaves a handle open still exits", { timeout: 300_000 }, () => {
  // a fresh TMPDIR, so every entry under it was written by this one start
  const tmp = scratch("w311-cache");
  const r = spawnSync(process.execPath, ["--import", TSX, MAIN], { cwd: tmp, env: { ...SETUP_ENV, TMPDIR: tmp }, encoding: "utf8", timeout: 120_000 });
  assert.equal(r.error, undefined, `the bare CLI start did not fail to spawn or time out: ${r.error?.message}`);
  assert.equal(r.signal, null, `the bare CLI start ended on its own: ${r.stderr}`);
  assert.equal(r.status, 2, `the bare CLI prints its usage and exits 2: ${r.stderr}`);
  const dirs = readdirSync(tmp).filter((d) => d.startsWith("tsx-"));
  assert.equal(dirs.length, 1, `one tsx cache directory under the fresh TMPDIR: ${JSON.stringify(readdirSync(tmp))}`);
  const cache = join(tmp, dirs[0]!);
  const entries = readdirSync(cache).filter((f) => !f.startsWith("."));
  assert.ok(entries.length > 0, "the start wrote cache entries");
  const empty = entries.filter((f) => statSync(join(cache, f)).size === 0);
  assert.equal(empty.length, 0, `every cache entry the start wrote is non-empty: ${empty.length} of ${entries.length} are empty`);
  // SETUP_ENV is every git and CLI child's env in this file: without TMPDIR a child's cache goes to /tmp,
  // which the Claude sandbox mounts read-only
  assert.equal(SETUP_ENV["TMPDIR"], tmpdir(), "SETUP_ENV carries the test process's TMPDIR");
  // a handle a verb leaves open past main(): hook-event's payload reader on a stdin that never ends, a FIFO
  // this process holds open for writing; the CLI still exits, with the code main() returned
  const fifo = join(tmp, "stdin.fifo");
  execFileSync("mkfifo", [fifo]);
  assert.ok(statSync(fifo).isFIFO(), "the stdin the row holds open is a FIFO");
  const fd = openSync(fifo, "r+");
  try {
    const h = spawnSync(process.execPath, ["--import", TSX, MAIN, "hook-event", "tool", "--sella", "guest", "--studio", tmp], { cwd: tmp, env: SETUP_ENV, stdio: [fd, "pipe", "pipe"], encoding: "utf8", timeout: 30_000 });
    assert.equal(h.error, undefined, `hook-event did not fail to spawn or time out: ${h.error?.message}`);
    assert.equal(h.signal, null, `hook-event on a stdin that never ends exits on its own: ${h.stderr}`);
    assert.equal(h.status, 0, `hook-event exits 0: ${h.stderr}`);
    assert.match(h.stderr, /^hook-event tool: timed out after 2000ms reading hook payload from stdin$/m, "the payload read timed out");
  } finally {
    closeSync(fd);
  }
});

// ---------------------------------------------------------------------------
// W-179: the next rows live in several files; test:suite runs them all, once, side by side
// ---------------------------------------------------------------------------
test("W-179-b1 behaviour 1: test:suite runs every next row file once, side by side, in one node --test call", () => {
  const suite = (JSON.parse(readFileSync(join(REPO_ROOT, "package.json"), "utf8")) as { scripts: Record<string, string> }).scripts["test:suite"]!;
  // the declared row files (studio/briefs/W-179.md; W-298 adds w298, W-300 adds w300, W-430 adds w430, W-495 adds w495, W-509 adds w509, W-512 adds w512, W-547 adds w547, W-558 adds w558, W-573 adds w573, W-610 adds w610, W-697 adds w697, W-699 adds w699, W-793 adds w793 and W-555 adds w806 (W-806's rows, D-304) and w555, which import the shared fixture): a next*.test.ts beside this one, or a test file importing the shared fixture, is one of them
  const declared = ["next-branch", "next-done", "next-ladder", "next-queue", "next-review", "next-spec", "next", "w298", "w300", "w430", "w495", "w509", "w512", "w547", "w555", "w558", "w573", "w610", "w697", "w699", "w793", "w806"].map((f) => `packages/cli/src/${f}.test.ts`);
  const found = readdirSync(HERE)
    .filter((f) => f.endsWith(".test.ts") && f !== "next-world.test.ts" && (f.startsWith("next") || readFileSync(join(HERE, f), "utf8").includes('from "./next-world.test.js"')))
    .sort()
    .map((f) => `packages/cli/src/${f}`);
  assert.deepEqual(found, declared, "the next rows live in exactly the declared files");
  for (const f of declared) assert.ok(lstatSync(join(REPO_ROOT, f)).isFile(), `${f} is a regular file, not a link`);
  const segments = suite.split("&&").map((s) => s.trim().split(/\s+/));
  const runners = segments.filter((words) => words.some((w) => w.includes("packages/cli/src/next")));
  assert.equal(runners.length, 1, `one test:suite segment names the next files: ${JSON.stringify(runners.map((w) => w.join(" ")))}`);
  assert.deepEqual(runners[0]!.slice(0, 6), ["node", "--test", `--test-concurrency=${declared.length}`, "--test-reporter=tap", "--import", "tsx"], "it is one node --test call running every file at once, with TAP");
  assert.deepEqual(runners[0]!.slice(6), declared, "it names each next row file once, in path order, and nothing else");
});

// ---------------------------------------------------------------------------
// W-227 rows b1-b2 (studio/briefs/W-227.md): an empty folder `.worktrees/<id>` that git does not list is the leftover a
// sandbox leaves (it remakes the folder as a mount point while a session that entered it lives); cleanup clears it
// ---------------------------------------------------------------------------
/** A merged opus whose registered worktree is removed and whose folder `.worktrees/W-900` is back, empty, mode 0700 (the stub). */
function w227World(tag: string): World {
  const w = world(tag, "merge", { mainOnMaster: false });
  scenario(w, { list: mergedList(w), view: { stdout: viewOf(cand(w, { state: "MERGED" })) } });
  git(w.repo, ["worktree", "remove", "--force", w.wt]);
  mkdirSync(w.wt, { mode: 0o700 });
  return w;
}
const w227Cleanup = (w: World, env?: Record<string, string>): Out => next(w, [OPUS, "--perform", "--expect", "cleanup"], env === undefined ? {} : { env });

test("W-227-b1 behaviour 1: cleanup removes an empty folder git does not list, directly under .worktrees/, with one rmdir, then deletes the branches; a non-empty, symlinked, nested or registered one is held and left untouched", { timeout: 1_800_000 }, () => {
  const w = w227World("w227-b1");
  // `kept` runs first, so a wrong form that removes something fails at the row's named "kept" assertion
  const held = (row: string, kept: () => void): void => {
    const o = w227Cleanup(w);
    kept();
    assert.equal(o.status, 1, ran(`${row}: held`, o));
    assert.match(o.out, /worktree: held \(.*left untouched\)/, ran(`${row}: the worktree line says held and untouched`, o));
    assert.equal(branchExists(w), true, `${row}: the local branch is left`);
    assert.equal(remoteBranchExists(w), true, `${row}: the remote branch is left`);
  };
  // not empty: a file, a hidden file, a folder holding a file (the rmdir is never recursive)
  writeFileSync(join(w.wt, "keep.txt"), "kept\n");
  held("a file inside", () => assert.equal(existsSync(join(w.wt, "keep.txt")) && readFileSync(join(w.wt, "keep.txt"), "utf8"), "kept\n", "a file inside: kept"));
  rmSync(join(w.wt, "keep.txt"));
  writeFileSync(join(w.wt, ".hidden"), "x");
  held("a hidden file inside", () => assert.equal(existsSync(join(w.wt, ".hidden")), true, "a hidden file inside: kept"));
  rmSync(join(w.wt, ".hidden"));
  mkdirSync(join(w.wt, "sub"));
  writeFileSync(join(w.wt, "sub", "f"), "x");
  held("a folder inside holding a file", () => assert.equal(existsSync(join(w.wt, "sub", "f")), true, "a folder inside holding a file: kept"));
  rmSync(join(w.wt, "sub"), { recursive: true });
  // a symlink at .worktrees/W-900 to an empty folder: neither the link nor its target is touched
  const target = join(w.root, "elsewhere");
  mkdirSync(target);
  rmdirSync(w.wt);
  symlinkSync(target, w.wt);
  held("a symlink", () => {
    assert.equal(lstatSync(w.wt, { throwIfNoEntry: false })?.isSymbolicLink(), true, "a symlink: the link is kept");
    assert.equal(existsSync(target), true, "a symlink: its target is kept");
  });
  rmSync(w.wt);
  mkdirSync(w.wt);
  // nested: .worktrees itself a symlink to a folder outside the repository, which holds an empty W-900
  const wts = join(w.repo, ".worktrees");
  const away = join(w.root, "away");
  renameSync(wts, away);
  symlinkSync(away, wts);
  held("a .worktrees that is a symlink out of the repository", () => assert.equal(existsSync(join(away, OPUS)), true, "a symlinked .worktrees: the folder behind it is kept"));
  rmSync(wts);
  renameSync(away, wts);
  // registered: git lists a worktree at the path (for another branch), its folder emptied by hand
  rmdirSync(w.wt);
  git(w.repo, ["worktree", "add", "-q", "-b", "w227-other", w.wt, "master"]);
  for (const name of readdirSync(w.wt)) rmSync(join(w.wt, name), { recursive: true, force: true });
  held("a registered worktree, emptied", () => assert.equal(existsSync(w.wt), true, "a registered worktree: its folder is kept"));
  git(w.repo, ["worktree", "prune"]);
  // not a folder: a file at the path
  rmdirSync(w.wt);
  writeFileSync(w.wt, "not a folder\n");
  held("a file at the path", () => assert.equal(existsSync(w.wt) && readFileSync(w.wt, "utf8"), "not a folder\n", "a file at the path: kept"));
  rmSync(w.wt);
  mkdirSync(w.wt);
  // empty, unregistered, a real folder directly under the real .worktrees/: one rmdir, then the branch steps
  const o = w227Cleanup(w);
  assert.equal(o.status, 0, ran("the empty leftover: cleanup runs", o));
  assert.match(o.out, /worktree: ran \(removed the empty leftover /, ran("the worktree line names the leftover removed", o));
  assert.equal(existsSync(w.wt), false, "the empty leftover is gone");
  assert.equal(existsSync(wts), true, "and .worktrees/ itself stays");
  assert.equal(branchExists(w), false, "the local branch is deleted");
  assert.equal(remoteBranchExists(w), false, "the remote branch is deleted");
  assert.ok(gitCalls(w).every((a) => !(a[0] === "worktree" && a.includes("--force"))), "no worktree call is ever --force");
});

test("W-227-b1 behaviour 1, fail closed: cleanup holds before any mutation when git's worktree listing or the candidate's lstat fails, and on an unreadable candidate", { timeout: 1_800_000 }, (t) => {
  if (process.getuid?.() === 0) return t.skip("root reads a folder whatever its mode");
  const untouched = (w: World, row: string): void => {
    assert.equal(existsSync(w.wt), true, `${row}: the folder is left`);
    assert.equal(branchExists(w), true, `${row}: the local branch is left`);
    assert.equal(remoteBranchExists(w), true, `${row}: the remote branch is left`);
  };
  // `git worktree list` fails: an absent entry is not known to be absent
  const l = w227World("w227-b1-list");
  const lo = w227Cleanup(l, { GIT_STUB_REAL: failingGit("w227-b1-list", ["worktree list"]) });
  untouched(l, "a failed worktree listing");
  assert.equal(lo.status, 1, ran("a failed worktree listing: held", lo));
  assert.match(lo.out, /worktree: held \(.*git worktree list.*left untouched\)/, ran("a failed worktree listing: the line names the listing", lo));
  // the candidate's lstat fails (a non-searchable .worktrees/): not an absent folder
  const s = w227World("w227-b1-lstat");
  const wts = join(s.repo, ".worktrees");
  chmodSync(wts, 0o000);
  try {
    const so = w227Cleanup(s);
    chmodSync(wts, 0o755);
    untouched(s, "a failed lstat");
    assert.equal(so.status, 1, ran("a failed lstat: held", so));
    assert.match(so.out, /worktree: held \(.*cannot be read.*left untouched\)/, ran("a failed lstat: the line says unreadable", so));
  } finally {
    chmodSync(wts, 0o755);
  }
  // an unreadable candidate: not an empty one
  const u = w227World("w227-b1-unreadable");
  chmodSync(u.wt, 0o000);
  try {
    const uo = w227Cleanup(u);
    chmodSync(u.wt, 0o700);
    untouched(u, "an unreadable folder");
    assert.equal(uo.status, 1, ran("an unreadable folder: held", uo));
    assert.match(uo.out, /worktree: held \(.*cannot be listed.*left untouched\)/, ran("an unreadable folder: the line says so", uo));
  } finally {
    chmodSync(u.wt, 0o700);
  }
});

test("W-227-b2 behaviour 2: a leftover cleanup cannot remove, rmdir refused (a mount point the sandbox keeps) or holding only the empty files and folders a sandbox mounts over, is named for the Patron and left untouched; the branches are still deleted and next moves on to done", { timeout: 1_800_000 }, (t) => {
  if (process.getuid?.() === 0) return t.skip("root removes a folder from a read-only directory");
  // the tree a sandbox leaves while another of its commands runs: a folder and zero-byte files, mode 0444, one per deny path
  const s = w227World("w227-b2-stubs");
  mkdirSync(join(s.wt, ".claude"));
  for (const f of [".git", ".mcp.json", ".claude/settings.json", ".claude/hooks"]) {
    writeFileSync(join(s.wt, f), "");
    chmodSync(join(s.wt, f), 0o444);
  }
  const stubsHeld = (row: string, kept: () => void): void => {
    const o = w227Cleanup(s);
    kept();
    assert.equal(o.status, 1, ran(`${row}: held`, o));
    assert.equal(branchExists(s), true, `${row}: the local branch is left`);
  };
  chmodSync(join(s.wt, ".claude", "settings.json"), 0o644);
  writeFileSync(join(s.wt, ".claude", "settings.json"), "{}");
  const bytes = join(s.wt, ".claude", "settings.json");
  stubsHeld("a stub tree holding one file with bytes in it", () => assert.equal(existsSync(bytes) && readFileSync(bytes, "utf8"), "{}", "a file with bytes in it: kept"));
  writeFileSync(join(s.wt, ".claude", "settings.json"), "");
  symlinkSync("/", join(s.wt, ".claude", "link"));
  stubsHeld("a stub tree holding a symlink", () => assert.equal(lstatSync(join(s.wt, ".claude", "link"), { throwIfNoEntry: false })?.isSymbolicLink(), true, "a symlink in the tree: kept"));
  rmSync(join(s.wt, ".claude", "link"));
  const so = w227Cleanup(s);
  assert.equal(so.status, 0, ran("a tree of empty stubs: cleanup still runs", so));
  assert.match(so.out, /worktree: skipped \(leftover .* holds only empty files and folders \(5\).*the Patron runs: find .* -depth -empty -delete\)/, ran("the worktree line names the stub tree and the Patron's command", so));
  assert.deepEqual(readdirSync(s.wt).sort(), [".claude", ".git", ".mcp.json"], "a tree of empty stubs: left untouched");
  assert.equal(branchExists(s), false, "a tree of empty stubs: the local branch is deleted");
  assert.equal(remoteBranchExists(s), false, "a tree of empty stubs: the remote branch is deleted");
  expectStep(next(s, [OPUS]), "done", "named", "a tree of empty stubs: next moves on to done");
  // an empty leftover rmdir cannot remove: .worktrees/ read-only to this process
  const w = w227World("w227-b2");
  const wts = join(w.repo, ".worktrees");
  chmodSync(wts, 0o555);
  try {
    const o = w227Cleanup(w);
    assert.equal(o.status, 0, ran("rmdir refused: cleanup still runs", o));
    assert.match(o.out, /worktree: skipped \(empty leftover .*rmdir refused \(EACCES\).*the Patron runs: rmdir /, ran("the worktree line names the leftover, the refusal and the Patron's rmdir", o));
    assert.equal(existsSync(w.wt), true, "the folder is left as rmdir found it");
    assert.equal(branchExists(w), false, "the local branch is deleted");
    assert.equal(remoteBranchExists(w), false, "the remote branch is deleted");
    expectStep(next(w, [OPUS]), "done", "named", "next's residue check does not hold on the folder: the step is done");
  } finally {
    chmodSync(wts, 0o755);
  }
});

// ---------------------------------------------------------------------------
// W-669 rows b1-b2 (studio/briefs/W-669.md): a sandbox holds the admin directory `git worktree remove` cannot delete
// (gaps 60, 80); cleanup goes on to the branches, names the directory and asks the installed guard's sync to prune it
// ---------------------------------------------------------------------------
/** The admin directory a worktree's `.git` file names. */
const w669Admin = (w: World): string => readFileSync(join(w.wt, ".git"), "utf8").trim().replace(/^gitdir: /, "");
/** A git whose `worktree remove` runs the real one, then leaves the admin directory as a sandbox's read-only mounts do
 *  (`commondir` and `config.worktree` kept, `gitdir` gone) and exits 255 with git's own message (gap 80). */
function heldAdminGit(tag: string, admin: string): string {
  const wrapper = join(scratch(`${tag}-git`), "git-real");
  const remake = `mkdir -p '${admin}' && printf '../..\\n' > '${admin}/commondir' && : > '${admin}/config.worktree'`;
  writeFileSync(wrapper, `#!/bin/sh\ncase "$*" in\n*"worktree remove"*) "${REAL_GIT}" "$@" || exit $?; ${remake}; echo "error: failed to delete '${admin}': Device or resource busy" >&2; exit 255;;\nesac\nexec "${REAL_GIT}" "$@"\n`, { mode: 0o755 });
  return wrapper;
}
/** A git whose `worktree remove` deletes only the checkout folder and fails: git still lists the entry. */
function checkoutOnlyGit(tag: string): string {
  const wrapper = join(scratch(`${tag}-git`), "git-real");
  writeFileSync(wrapper, `#!/bin/sh\ncase "$*" in\n*"worktree remove"*) for a; do last=$a; done; rm -rf "$last"; echo "error: simulated failure" >&2; exit 255;;\nesac\nexec "${REAL_GIT}" "$@"\n`, { mode: 0o755 });
  return wrapper;
}
const w669World = (tag: string): World => {
  const w = world(tag, "merge", { mainOnMaster: false });
  scenario(w, { list: mergedList(w), view: { stdout: viewOf(cand(w, { state: "MERGED" })) } });
  return w;
};
const syncRequest = (w: World): string => join(w.repo, ".git", "bisellium", "sync");

test("W-669-b1 behaviour 1: a held admin directory does not hold cleanup: the checkout gone and git no longer listing it, cleanup deletes both branches, names the directory, and next moves on to done; any other worktree remove failure still holds", { timeout: 1_800_000 }, () => {
  // a remove that fails with the checkout still there holds, as before, and touches nothing else
  const w = w669World("w669-b1");
  const admin = w669Admin(w);
  const kept = w227Cleanup(w, { GIT_STUB_REAL: failingGit("w669-b1-kept", ["worktree remove"]) });
  assert.equal(kept.status, 1, ran("a failed remove that keeps the checkout: held", kept));
  assert.match(kept.out, /^worktree: held \(git worktree remove refused \(no --force\): /m, ran("a failed remove that keeps the checkout: the worktree line says held", kept)); // one-sided: the text after the colon is git's own refusal, which the row does not pin
  assert.equal(existsSync(w.wt), true, "a failed remove that keeps the checkout: the checkout is left");
  assert.equal(branchExists(w), true, "a failed remove that keeps the checkout: the local branch is left");
  assert.equal(remoteBranchExists(w), true, "a failed remove that keeps the checkout: the remote branch is left");
  // the sandbox's EBUSY: the checkout and gitdir go, the admin directory stays, unlisted
  const o = w227Cleanup(w, { GIT_STUB_REAL: heldAdminGit("w669-b1", admin) });
  assert.equal(branchExists(w), false, ran("a held admin directory: the local branch is deleted", o));
  assert.equal(remoteBranchExists(w), false, ran("a held admin directory: the remote branch is deleted", o));
  assert.equal(o.status, 0, ran("a held admin directory: cleanup exits 0", o));
  assert.ok(o.out.split("\n").some((l) => l.startsWith(`worktree: ran (the checkout is removed; its admin directory ${admin} is held (`) && l.includes("Device or resource busy")), ran("a held admin directory: the worktree line names the directory and git's refusal", o)); // one-sided: the text inside the parentheses is git's own refusal, which the row pins by its words
  assert.equal(existsSync(w.wt), false, "a held admin directory: the checkout is gone");
  assert.deepEqual(readdirSync(admin).sort(), ["commondir", "config.worktree"], "a held admin directory: it is left as git left it");
  expectStep(next(w, [OPUS]), "done", "named", "a held admin directory: next moves on to done");
  // a remove that deletes the checkout but leaves the entry listed still holds: git has not let go of it
  const l = w669World("w669-b1-listed");
  const lo = w227Cleanup(l, { GIT_STUB_REAL: checkoutOnlyGit("w669-b1-listed") });
  assert.equal(lo.status, 1, ran("a failed remove that leaves the entry listed: held", lo));
  assert.match(lo.out, /^worktree: held \(git worktree remove refused \(no --force\): /m, ran("a failed remove that leaves the entry listed: the worktree line says held", lo)); // one-sided: the text after the colon is the wrapper's failure message, which the row does not pin
  assert.equal(branchExists(l), true, "a failed remove that leaves the entry listed: the local branch is left");
  assert.equal(remoteBranchExists(l), true, "a failed remove that leaves the entry listed: the remote branch is left");
});

test("W-669-b2 behaviour 2: a held admin directory asks the installed guard's sync to prune it outside the sandbox, and it is one git worktree prune deletes; a cleanup that holds asks nothing", { timeout: 1_800_000 }, () => {
  const w = w669World("w669-b2");
  const admin = w669Admin(w);
  const kept = w227Cleanup(w, { GIT_STUB_REAL: failingGit("w669-b2-kept", ["worktree remove"]) });
  assert.equal(kept.status, 1, ran("a failed remove that keeps the checkout: held", kept));
  assert.equal(existsSync(syncRequest(w)), false, "a cleanup that holds asks no sync");
  const o = w227Cleanup(w, { GIT_STUB_REAL: heldAdminGit("w669-b2", admin) });
  assert.equal(existsSync(syncRequest(w)), true, ran("a held admin directory: the installed guard's sync is requested", o));
  assert.ok(o.out.split("\n").includes(`sync: requested; the installed guard's sync runs git worktree prune outside the sandbox when this call returns, which deletes ${admin} (W-369, W-669)`), ran("a held admin directory: the sync line names the directory", o));
  assert.equal(o.status, 0, ran("a held admin directory: cleanup exits 0", o));
  // the sync's own prune (agent-workspace.sh sync: git worktree prune -v), run here without a sandbox
  const pruned = spawnSync(REAL_GIT, ["-C", w.repo, "worktree", "prune", "-v"], { encoding: "utf8" });
  assert.equal(pruned.status, 0, `git worktree prune exits 0: ${pruned.stderr}`);
  assert.equal(existsSync(admin), false, "the held admin directory is one git worktree prune deletes");
});

// W-834 slice 1 rows b2-b4 (studio/briefs/W-834.md, D-302 ruling 3, leads' meet w788-nosol-meet-2790 item 2): a signature at the
// Sol spec ceiling stands without a review (b2), a moved guarded contract holds for a leads' meet (b3), a landed decision
// discharges the hold (b4). Select a row with --test-name-pattern='^W-834-b<n>\s'.
/** The spec switch line in bisellium.yml: the delta rule on, as on the real studio, and the ceiling `v` (null: no ceiling key). */
const ceilingTo = (v: string | null) => ({ edit: (t: string): string => `${t}spec: { delta_review: on${v === null ? "" : `, review_ceiling: ${v}`} }\n` });
const DEFAULTS = "## Defaults for the Patron\n\nFixture.\n";
/** Replace `from` (which must be in the brief) with `to`. */
const briefEdit = (w: World, from: string, to: string): void => {
  const path = join(w.repo, BRIEF_REL);
  const text = readFileSync(path, "utf8");
  assert.ok(text.includes(from), `the fixture brief holds ${JSON.stringify(from)}`);
  writeFileSync(path, text.replace(from, to));
};
/** A change to the `limits` digest alone (the brief's Defaults for the Patron), so the delta rule never applies. */
const limits = (w: World, n: number): void => briefEdit(w, /## Defaults for the Patron\n\n.*\n/.exec(readFileSync(join(w.repo, BRIEF_REL), "utf8"))![0], `## Defaults for the Patron\n\nFixture, reworded for signature ${n}.\n`);
/** W-788's shape: signature 1, Sol 2 passed, signature 3, Sol 4 failed, then signature 5 with `change` made before it; `ui`: the record is kind: ui. */
const atCeiling = (tag: string, v: string | null, change: (w: World) => void, ui = false): World => {
  const w = srWorld(tag, ceilingTo(v));
  if (ui) {
    editRecord(w, "repo", (doc) => doc.setIn(["kind"], "ui"));
    commit(w.repo, "studio: W-900 is a ui opus");
  }
  put(w.repo, BRIEF_REL, `${briefText(w.behaviours)}${DEFAULTS}`);
  sign(w, 1);
  review(w, 2, "passed");
  limits(w, 3);
  sign(w, 3);
  review(w, 4, "failed");
  change(w);
  sign(w, 5);
  return w;
};
const STOOD = `ci/W-900-spec-5.log stands without a Sol spec review: 2 valid Sol spec reviews (ci/W-900-spec-2.log, ci/W-900-spec-4.log), ceiling 2 (D-302 ruling 3)`;
/** The why of a held signature 5 whose problem is `problem`. */
const heldWhy = (problem: string): string =>
  `ci/W-900-spec-5.log is at the Sol spec ceiling, 2 valid Sol spec reviews (ci/W-900-spec-2.log, ci/W-900-spec-4.log), ceiling 2 (D-302 ruling 3), and ${problem}: a leads' meet chooses a named limit, a split or a park (meet 2784 item 5); a named limit or a split is discharged by a decision of the production magister, landed on master, holding the ceiling-ruling line`;
/** The contract header signature `n` pins. */
const contractIn = (w: World, n: number): string => /^# contract: (.*)$/m.exec(readFileSync(join(w.repo, specLog(n)), "utf8"))![1]!;
const stands = (o: Out, row: string): void => {
  expectStep(o, "branch", "named", row);
  assert.equal(o.kv.has("role"), false, ran(`${row}: no reviewer is ordered`, o));
};

test("W-834-b2 behaviour 2: at the ceiling, counted over every valid Sol spec review across revisions, a new signature with its guarded contract unmoved stands without a review", { timeout: 1_800_000 }, () => {
  // W-788's shape: Sol 2 passed, Sol 4 failed, signature 5 moves only the limits digest: 2 of 2, it stands, branch is named
  const w = atCeiling("w834-b2", "2", (x) => limits(x, 5));
  const o = specNext(w);
  stands(o, "signature 5 at the ceiling stands without a review");
  assert.equal(o.kv.get("ceiling"), `${STOOD}; its guarded contract digests equal ci/W-900-spec-3.log's`, ran("the ceiling line: the signature, the count, the reviews, the ceiling and D-302 ruling 3", o));

  // below the ceiling: one review counted (signatures are not), so the signature orders its review as today
  const below = srWorld("w834-b2-below", ceilingTo("2"));
  put(below.repo, BRIEF_REL, `${briefText(below.behaviours)}${DEFAULTS}`);
  sign(below, 1);
  review(below, 2, "failed");
  limits(below, 3);
  sign(below, 3);
  const one = specNext(below);
  reviewerOrder(one, 4, "one valid Sol spec review below the ceiling: the review is ordered");
  assert.equal(one.kv.has("ceiling"), false, ran("no ceiling line", one));

  // only a valid review counts: log 2 with another model is not one, so 1 of 2 and the review is ordered
  const invalid = atCeiling("w834-b2-invalid", "2", (x) => limits(x, 5));
  const log2 = join(invalid.repo, specLog(2));
  writeFileSync(log2, readFileSync(log2, "utf8").replace(/^# model: .*$/m, "# model: gpt-5"));
  reviewerOrder(specNext(invalid), 6, "a log the strict reader refuses is not counted");

  // the switch: missing, the ladder orders the review as on master; a ceiling of 3 is not reached by 2
  reviewerOrder(specNext(atCeiling("w834-b2-missing", null, (x) => limits(x, 5))), 6, "no review_ceiling: the review is ordered");
  reviewerOrder(specNext(atCeiling("w834-b2-three", "3", (x) => limits(x, 5))), 6, "review_ceiling 3 with 2 reviews: the review is ordered");

  // D-061 §4 is untouched and checked first: two failed reviews with no pass between stand by the split, with no ceiling line
  const split = srWorld("w834-b2-split", ceilingTo("2"));
  put(split.repo, BRIEF_REL, `${briefText(split.behaviours)}${DEFAULTS}`);
  sign(split, 1);
  review(split, 2, "failed");
  briefEdit(split, "## Intent\n\nFixture.", "## Intent\n\nFixture, cut to what passed.");
  sign(split, 3);
  review(split, 4, "failed");
  briefEdit(split, "## Intent\n\nFixture, cut to what passed.", "## Intent\n\nFixture, cut again.");
  sign(split, 5);
  const cut = specNext(split);
  stands(cut, "the split road stands a moved contract after two failed reviews");
  assert.equal(cut.kv.has("ceiling"), false, ran("the split road prints no ceiling line", cut));

  // D-303 ruling 1 (the Patron, on meet 2802 item 9 (i)): the ceiling counts Sol spec reviews only and never covers a kind: ui
  // opus: W-788's shape on a ui record orders the review as today (D-061 §4's road), with no ceiling line
  const ui = specNext(atCeiling("w834-b2-ui", "2", (x) => limits(x, 5), true));
  reviewerOrder(ui, 6, "a kind: ui opus with two valid spec reviews and a new signature takes today's road, not ceiling");
  assert.equal(ui.kv.has("ceiling"), false, ran("a kind: ui opus prints no ceiling line", ui));
});

test("W-834-b3 behaviour 3: at the ceiling a moved guarded digest, or a missing contract header, holds for a leads' meet", { timeout: 1_800_000 }, () => {
  // the intent digest moves (W-788's limit bullet under ## Promises): held, naming the move and the line that discharges it
  const intent = atCeiling("w834-b3-intent", "2", (x) => briefEdit(x, "## Intent\n\nFixture.", "## Intent\n\nFixture.\n\n- a named limit sentence."));
  const o = specNext(intent);
  specHeld(o, "a moved intent digest at the ceiling holds");
  assert.equal(o.kv.get("why"), heldWhy("it moved intent from ci/W-900-spec-3.log, the newest signature a Sol spec review read"), ran("the hold names the move and the meet", o));
  assert.equal(o.kv.get("ceiling-ruling"), `Ceiling ruling: W-900 stands at ${contractIn(intent, 5)}`, ran("the hold prints the exact line that discharges it", o));

  // every other guarded digest holds too
  const guarded: [string, (x: World) => void, string][] = [
    ["behaviours", (x) => briefEdit(x, "1. **Fixture behaviour 1.**", "1. **Fixture behaviour 1, edited.**"), "a moved behaviours digest at the ceiling holds"],
    ["domain", (x) => briefEdit(x, "## Interfaces\n\nNone.\n", "## Interfaces\n\nNone.\n\n### Input domain\n\nA new row.\n"), "a moved domain digest at the ceiling holds"],
    ["interfaces", (x) => briefEdit(x, "## Interfaces\n\nNone.", "## Interfaces\n\nOne new flag."), "a moved interfaces digest at the ceiling holds"],
    ["files", (x) => briefEdit(x, "- `source.txt`\n", "- `source.txt`\n- `README.md`\n"), "a moved files digest at the ceiling holds"],
  ];
  for (const [key, change, row] of guarded) {
    const w = atCeiling(`w834-b3-${key}`, "2", change);
    const held = specNext(w);
    specHeld(held, row);
    assert.equal(held.kv.get("why"), heldWhy(`it moved ${key} from ci/W-900-spec-3.log, the newest signature a Sol spec review read`), ran(`${key}: the hold names it`, held));
  }

  // the unguarded digests: a section outside the named ones (other) moves and the signature stands
  const other = atCeiling("w834-b3-other", "2", (x) => briefEdit(x, "## Defaults for the Patron", "## Notes\n\nA note.\n\n## Defaults for the Patron"));
  stands(specNext(other), "an other-only move at the ceiling stands");

  // a missing contract header, on the new signature or on the reviewed one, holds
  const unheaded = atCeiling("w834-b3-unheaded", "2", (x) => limits(x, 5));
  const log5 = join(unheaded.repo, specLog(5));
  writeFileSync(log5, readFileSync(log5, "utf8").replace(/^# contract: .*\n/m, ""));
  specHeld(specNext(unheaded), "a signature with no contract header at the ceiling holds", /and ci\/W-900-spec-5\.log carries no # contract: header of the current brief: a leads' meet/);
  const unread = atCeiling("w834-b3-unread", "2", (x) => limits(x, 5));
  const log3 = join(unread.repo, specLog(3));
  writeFileSync(log3, readFileSync(log3, "utf8").replace(/^# contract: .*\n/m, ""));
  specHeld(specNext(unread), "a reviewed signature with no contract header holds", /and the signature a Sol spec review read, ci\/W-900-spec-3\.log, carries no # contract: header: a leads' meet/);
});

test("W-834-b4 behaviour 4: a decision of the production magister landed on master, holding the exact ceiling-ruling line, discharges the hold for that contract only", { timeout: 1_800_000 }, () => {
  const w = atCeiling("w834-b4", "2", (x) => briefEdit(x, "## Intent\n\nFixture.", "## Intent\n\nFixture.\n\n- a named limit sentence."));
  const line = `Ceiling ruling: W-900 stands at ${contractIn(w, 5)}`;
  const decision = (by: string, body: string): string => `---\nid: "D-901"\ntitle: "Fixture ceiling ruling"\nat: 2026-10-02T03:00:00Z\nprovenance: stated\nby: ${by}\nkill_when: "fixture"\n---\n\nA leads' meet chose the named limit.\n\n${body}\n`;
  const land = (): void => {
    git(w.repo, ["add", "--", "studio/decisions/D-901.md"]);
    git(w.repo, ["commit", "-q", "-m", "docs(decisions): D-901", "--", "studio/decisions/D-901.md"]);
  };
  // not yet landed: a decision only on disk in the main checkout holds
  put(w.repo, "studio/decisions/D-901.md", decision("producer", line));
  specHeld(specNext(w), "a decision not committed on master does not discharge");
  // landed, by another seat: holds
  put(w.repo, "studio/decisions/D-901.md", decision("qa-lead", line));
  land();
  specHeld(specNext(w), "a decision by a seat other than the production magister does not discharge");
  // landed, by the production magister, naming another contract (signature 3's): holds
  put(w.repo, "studio/decisions/D-901.md", decision("producer", `Ceiling ruling: W-900 stands at ${contractIn(w, 3)}`));
  land();
  specHeld(specNext(w), "a decision naming another contract does not discharge");
  // landed, by the production magister, the line inexact: every nonexact line preserves the hold (spec review finding 1)
  put(w.repo, "studio/decisions/D-901.md", decision("producer", `${line}   `));
  land();
  specHeld(specNext(w), "a final ruling line with trailing spaces stays held");
  put(w.repo, "studio/decisions/D-901.md", decision("producer", `${line}   \n\nA closing sentence.`));
  land();
  specHeld(specNext(w), "a ruling line with trailing spaces that is not the last line stays held");
  put(w.repo, "studio/decisions/D-901.md", decision("producer", `   ${line}`));
  land();
  specHeld(specNext(w), "a ruling line with leading spaces stays held");
  put(w.repo, "studio/decisions/D-901.md", decision("producer", `${line}\t`));
  land();
  specHeld(specNext(w), "a ruling line with a trailing tab stays held");
  // landed, by the production magister, the exact line with CRLF line ends: discharges (one CR before the LF is allowed)
  put(w.repo, "studio/decisions/D-901.md", decision("producer", line).replace(/\n/g, "\r\n"));
  land();
  stands(specNext(w), "the exact line with CRLF line ends discharges the hold");
  // landed, by the production magister, the exact line: the signature stands, and the ceiling line names the decision
  put(w.repo, "studio/decisions/D-901.md", decision("producer", line));
  land();
  const o = specNext(w);
  stands(o, "the exact line, landed by the production magister, discharges the hold");
  assert.equal(o.kv.get("ceiling"), `${STOOD}; its contract move from ci/W-900-spec-3.log is ruled by decisions/D-901.md`, ran("the ceiling line names the ruling", o));
  // the same decision never discharges a later, different move: signature 6 moves intent again and holds
  briefEdit(w, "- a named limit sentence.", "- a named limit sentence, and another.");
  sign(w, 6);
  const again = specNext(w);
  expectStep(again, "spec", "held", "a later different move holds again");
  assert.equal(again.kv.get("why"), heldWhy("it moved intent from ci/W-900-spec-3.log, the newest signature a Sol spec review read").replace("ci/W-900-spec-5.log", "ci/W-900-spec-6.log"), ran("the later move is held", again));

  // review round 1 finding 1: the two missing-header holds print a ceiling-ruling line too, and the exact landed line discharges them
  const discharges = (name: string, headerless: number, row: string, problem: RegExp): void => {
    const h = atCeiling(name, "2", (x) => limits(x, 5));
    const log = join(h.repo, specLog(headerless));
    writeFileSync(log, readFileSync(log, "utf8").replace(/^# contract: .*\n/m, ""));
    const seen = specNext(h);
    specHeld(seen, `${row}: held before any decision`, problem);
    const printed = seen.kv.get("ceiling-ruling");
    assert.match(printed ?? "", /^Ceiling ruling: W-900 stands at \S+( \S+)*$/, ran(`${row}: the hold prints the line`, seen));
    const decide = (by: string, body: string): void => {
      put(h.repo, "studio/decisions/D-902.md", decision(by, body).replace('"D-901"', '"D-902"'));
    };
    const landIt = (): void => {
      git(h.repo, ["add", "--", "studio/decisions/D-902.md"]);
      git(h.repo, ["commit", "-q", "-m", "docs(decisions): D-902", "--", "studio/decisions/D-902.md"]);
    };
    // a decision only on disk: held
    decide("producer", printed!);
    specHeld(specNext(h), `${row}: a decision only on disk stays held`, problem);
    // landed, naming another contract (signature 1's): held
    const other = contractIn(h, 1);
    assert.notEqual(`Ceiling ruling: W-900 stands at ${other}`, printed, "signature 1 pins another contract");
    decide("producer", `Ceiling ruling: W-900 stands at ${other}`);
    landIt();
    specHeld(specNext(h), `${row}: a decision naming another contract stays held`, problem);
    // landed, the exact printed line, by the production magister: stands
    decide("producer", printed!);
    landIt();
    const out = specNext(h);
    stands(out, `the exact line discharges ${row}`);
    assert.equal(out.kv.get("ceiling"), `${STOOD}; its contract move from ci/W-900-spec-3.log is ruled by decisions/D-902.md`, ran(`${row}: the ceiling line names the ruling`, out));
  };
  discharges("w834-b4-unheaded", 5, "a signature with no contract header", /and ci\/W-900-spec-5\.log carries no # contract: header of the current brief: a leads' meet/);
  discharges("w834-b4-unread", 3, "a reviewed signature with no contract header", /and the signature a Sol spec review read, ci\/W-900-spec-3\.log, carries no # contract: header: a leads' meet/);
});
