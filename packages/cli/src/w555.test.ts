/**
 * packages/cli/src/w555.test.ts — W-555 (studio/briefs/W-555.md): lane occupancy derived from the opera's live states, no
 * schema (D-213 item 2). Row b6: an in-flight entry occupies a lane whether or not `lanes:` names it (it fills an idle lane
 * before any take, or is over), read from its opus branch's record (W-636's queue half), in `next --all`'s lane lines and in
 * the start order; and check's `queue.lanes` advisory names each place the map and the derived occupancy disagree. Rows
 * b1-b4 (W-806's, folded) are in w806.test.ts; behaviour 5's row is W-779-b1. Select the row with --test-name-pattern='^W-555-b6\s'.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { after, test } from "node:test";
import { checkStudio } from "./check.js";
import { RULE_IDS } from "./rules/ids.js";
import { branchStates, laneLines, startOrder, type QueueFile } from "./queue.js";
import { BUDGET, MAIN, OPUS, REPO_ROOT, SETUP_ENV, TSX, type World, commit, next, put, world } from "./next-world.test.js";

const dirs: string[] = [];
after(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

const entry = (opus: string, nextTs = false) => ({ opus, says: "ranked", folded: [], nextTs });
const one = (lanes: [string, string | undefined][], next: ReturnType<typeof entry>[]): QueueFile => ({ queues: [{ id: "engineering", lanes, next }], halted: [], cut: [], deferred: [] });
const states = (m: Record<string, string>) => (o: string): string | undefined => m[o];

// ---- W-555-b6 ---------------------------------------------------------------------------------------------------------
test("W-555-b6 an in-flight entry the map does not name occupies a lane: it fills an idle lane before any take, or is over", () => {
  const file = one([["E1", undefined], ["E2", "W-11"]], [entry("W-10"), entry("W-11"), entry("W-12")]);
  assert.deepEqual(
    laneLines(file, states({ "W-10": "greenlit", "W-11": "greenlit", "W-12": "building" })),
    ["lane: engineering E1 · W-12 building (#3) · in flight; lanes: names ~ here", "lane: engineering E2 · W-11 greenlit"],
    "an in-flight entry the map does not name fills the idle lane before any take",
  );
  assert.deepEqual(
    laneLines(file, states({ "W-10": "building", "W-11": "greenlit", "W-12": "review" })),
    ["lane: engineering E1 · W-10 building (#1) · in flight; lanes: names ~ here", "lane: engineering E2 · W-11 greenlit", "lane: engineering over · W-12 review (#3) · in flight, no lane free: 3 busy for 2 lanes"],
    "an in-flight entry past the idle lanes is over, after every lane, never dropped",
  );
  assert.deepEqual(
    laneLines(one([["E1", "W-12"], ["E2", undefined]], [entry("W-10"), entry("W-11"), entry("W-12")]), states({ "W-10": "greenlit", "W-11": "greenlit", "W-12": "building" })),
    ["lane: engineering E1 · W-12 building", "lane: engineering E2 · idle · takes W-10 (#1)"],
    "a map value in flight keeps its lane (sticky): no fill, the other lane takes as before",
  );
  assert.deepEqual(
    laneLines(one([["E1", undefined], ["E2", undefined]], [entry("W-10", true), entry("W-11"), entry("W-12", true)]), states({ "W-10": "greenlit", "W-11": "greenlit", "W-12": "building" })),
    ["lane: engineering E1 · W-12 building (#3) · in flight; lanes: names ~ here", "lane: engineering E2 · idle · takes W-11 (#2) · skipped W-10 (#1): next.ts with W-12 in flight"],
    "an in-flight next_ts entry the map does not name holds the one next.ts slot",
  );
  const throws = (o: string): string => {
    if (o === "W-12") throw new Error("the queued record opera/W-12.md cannot be read (ENOENT)");
    return o === "W-11" ? "building" : "greenlit";
  };
  const order = startOrder({ kind: "ok", file: one([["E1", undefined]], [entry("W-10"), entry("W-11"), entry("W-12")]) }, "W-10", throws);
  assert.equal(order.kind === "ahead" ? order.why : order.kind, "W-10 is #1 in queue engineering, the spec ahead of lane E1: its spec may be signed, and it branches when the lane takes it: E1 holds W-11 (building), ahead W-10 (#1); to start it now, rank it higher in queue.yml and land that edit", "the start order reads the same occupancy: the top greenlit entry waits while an in-flight entry fills the one lane; an entry whose state cannot be read is not in flight there");
  const bad = startOrder({ kind: "ok", file: one([["E1", undefined]], [entry("W-12"), entry("W-10")]) }, "W-10", throws);
  assert.equal(bad.kind === "refused" ? bad.why : bad.kind, "the queue order cannot be read: the queued record opera/W-12.md cannot be read (ENOENT)", "the lane walk still reads an unreadable entry strictly when it reaches it (W-512, fail closed)");
});

/** opera/W-901.md as committed on opus/W-901 alone (the ladder writes the branch's record, D-021); master is untouched. */
function onBranch(w: World, text: string): void {
  const env = { ...SETUP_ENV, GIT_INDEX_FILE: join(w.root, "w555.index") };
  const g = (args: string[], input?: string): string => {
    const r = spawnSync("git", args, { cwd: w.repo, env, encoding: "utf8", ...(input === undefined ? {} : { input }) });
    assert.equal(r.status, 0, `fixture git ${args.join(" ")}\n${r.stderr}`);
    return r.stdout.trim();
  };
  const path = `${relative(w.repo, w.studio)}/opera/W-901.md`;
  g(["read-tree", "opus/W-901"]);
  g(["update-index", "--add", "--cacheinfo", `100644,${g(["hash-object", "-w", "--stdin"], text)},${path}`]);
  g(["update-ref", "refs/heads/opus/W-901", g(["commit-tree", g(["write-tree"]), "-p", "opus/W-901", "-m", "studio: W-901 building on its branch"])]);
}
const rec = (id: string, state: string): string => `---\nid: "${id}"\ntitle: "queued ${id}"\nkind: "feature"\ncollegium: "engineering"\nstate: ${state}\nprobationes: {}\n---\nqueued\n`;

test("W-555-b6 next reads an opus's state from its opus branch: building there, it fills the lane in next --all and holds the start order", () => {
  const w = world("w555-b6", "spec");
  put(w.studio, "opera/W-901.md", rec("W-901", "greenlit"));
  put(w.studio, "queue.yml", `queues:\n  engineering:\n    lanes: { E1: ~ }\n    next:\n      - { opus: ${OPUS}, says: "ranked" }\n      - { opus: W-901, says: "ranked" }\nhalted: []\ncut: []\ndeferred: []\n`);
  commit(w.repo, "studio: W-555 queue");
  const b = spawnSync("git", ["branch", "-f", "opus/W-901"], { cwd: w.repo, encoding: "utf8" });
  assert.equal(b.status, 0, `git branch opus/W-901\n${b.stderr}`);
  onBranch(w, rec("W-901", "building"));
  const all = spawnSync(process.execPath, ["--import", TSX, MAIN, "next", "--all", "--studio", w.studio, "--repo", w.repo], { cwd: w.repo, encoding: "utf8", timeout: 300_000, env: { ...process.env, BISELLIUM_SELLA: "", HOME: w.home } });
  const lane = (all.stdout ?? "").split("\n").find((l) => l.startsWith("lane: engineering E1")) ?? "";
  assert.ok(lane !== "" || all.status !== null, `next --all ran\n${all.stdout}${all.stderr}`);
  assert.equal(lane, "lane: engineering E1 · W-901 building (#2) · in flight; lanes: names ~ here", "master says greenlit, opus/W-901 says building: the lane line reads the branch");
  const held = next(w, [OPUS, ...BUDGET]);
  assert.equal(held.first, `next: ${OPUS} branch held`, "the start order reads the branch too: W-901 fills E1, so the top entry does not branch");
  assert.equal(held.kv.get("why"), `${OPUS} is #1 in queue engineering, the spec ahead of lane E1: its spec may be signed, and it branches when the lane takes it: E1 holds W-901 (building), ahead ${OPUS} (#1); to start it now, rank it higher in queue.yml and land that edit`, "the why names the in-flight opus that fills the lane");
});

// ---- W-555-b6, check's queue.lanes ----------------------------------------------------------------------------------
const NOW = new Date("2026-10-02T12:00:00.000Z");
/** A git repository holding a copy of examples/sample-studio at studio/ (W-002 building, W-003 verifying, W-006 greenlit), committed. */
function repoWith(tag: string, queue: string): { repo: string; studio: string; g: (args: string[], input?: string) => string } {
  const repo = mkdtempSync(join(tmpdir(), `w555-${tag}-`));
  dirs.push(repo);
  cpSync(join(REPO_ROOT, "examples", "sample-studio"), join(repo, "studio"), { recursive: true });
  writeFileSync(join(repo, "studio", "queue.yml"), queue);
  const g = (args: string[], input?: string): string => {
    const r = spawnSync("git", args, { cwd: repo, env: SETUP_ENV, encoding: "utf8", ...(input === undefined ? {} : { input }) });
    assert.equal(r.status, 0, `fixture git ${args.join(" ")}\n${r.stderr}`);
    return r.stdout.trim();
  };
  g(["init", "-q", "-b", "master"]);
  g(["add", "-A"]);
  g(["commit", "-q", "-m", "fixture"]);
  return { repo, studio: join(repo, "studio"), g };
}
/** refs/heads/opus/<id> at master with opera/<id>.md replaced by `text` (undefined: removed). */
function branchRecord(r: ReturnType<typeof repoWith>, id: string, text: string | undefined): void {
  const env = { ...SETUP_ENV, GIT_INDEX_FILE: join(r.repo, ".git", "w555.index") };
  const g = (args: string[], input?: string): string => {
    const x = spawnSync("git", args, { cwd: r.repo, env, encoding: "utf8", ...(input === undefined ? {} : { input }) });
    assert.equal(x.status, 0, `fixture git ${args.join(" ")}\n${x.stderr}`);
    return x.stdout.trim();
  };
  g(["read-tree", "master"]);
  const path = `studio/opera/${id}.md`;
  if (text === undefined) g(["update-index", "--force-remove", "--", path]);
  else g(["update-index", "--add", "--cacheinfo", `100644,${g(["hash-object", "-w", "--stdin"], text)},${path}`]);
  g(["update-ref", `refs/heads/opus/${id}`, g(["commit-tree", g(["write-tree"]), "-p", "master", "-m", `${id} on its branch`])]);
}
const lanesOf = (studio: string, repo?: string): string[] => checkStudio(studio, NOW, repo === undefined ? {} : { repo }).findings.filter((f) => f.rule === "queue.lanes").map((f) => `${f.level} ${f.message}`);
const B7_QUEUE = "queues:\n  engineering:\n    lanes: { E1: W-006, E2: ~ }\n    next:\n      - { opus: W-006, says: \"greenlit\" }\n      - { opus: W-002, says: \"building\" }\n      - { opus: W-003, says: \"verifying\" }\nhalted: []\n";

test("W-555-b6 check's queue.lanes advises where the map and the derived occupancy disagree, and nowhere else", () => {
  const r = repoWith("b7", B7_QUEUE);
  assert.deepEqual(
    lanesOf(r.studio, r.repo),
    [
      "advise lane E2 of queue engineering names ~, but W-002 (#2) is building and fills it: lanes: is advisory, the occupancy is derived from the opera's states (D-213)",
      "advise W-003 (#3) is verifying and no lane of queue engineering is free for it: 3 busy for 2 lanes (D-213)",
    ],
    "an in-flight entry the map does not name: one advisory where it fills a lane, one where no lane is free",
  );
  assert.deepEqual(lanesOf(r.studio), [], "no --repo: queue.lanes is inert");
  const head = readFileSync(join(r.studio, "queue.yml"), "utf8");
  writeFileSync(join(r.studio, "queue.yml"), head.replace("E1: W-006, E2: ~", "E1: W-002, E2: W-003"));
  assert.deepEqual(lanesOf(r.studio, r.repo), [], "a map that agrees with the derived occupancy: no queue.lanes finding");
  writeFileSync(join(r.studio, "queue.yml"), head);
  branchRecord(r, "W-006", readFileSync(join(r.studio, "opera", "W-006.md"), "utf8").replace("state: greenlit\n", "state: halted\n"));
  branchRecord(r, "W-003", undefined);
  assert.deepEqual(
    lanesOf(r.studio, r.repo),
    [
      "advise opera/W-003.md is not a readable blob on refs/heads/opus/W-003: the lanes read W-003's master record (D-213)",
      "advise lane E1 of queue engineering names W-006, which is halted on opus/W-006: the lane is idle; set it to ~ (D-213)",
      "advise lane E1 of queue engineering names W-006, but W-002 (#2) is building and fills it: lanes: is advisory, the occupancy is derived from the opera's states (D-213)",
      "advise lane E2 of queue engineering names ~, but W-003 (#3) is verifying and fills it: lanes: is advisory, the occupancy is derived from the opera's states (D-213)",
    ],
    "the branch records are read: halted on opus/W-006 frees its lane; an unreadable branch record is named and its master record is read",
  );
  assert.equal(checkStudio(r.studio, NOW, { repo: r.repo }).findings.some((f) => f.rule === "queue.lanes" && f.level !== "advise"), false, "queue.lanes never blocks");
});

test("W-555-b6 another valid repository as --repo: one repo.studio block and no queue.lanes", () => {
  const r = repoWith("b6e", B7_QUEUE);
  const tree = join(r.repo, ".worktrees", "w");
  r.g(["worktree", "add", "-q", "--detach", tree, "master"]);
  const separate = repoWith("b6e-other", B7_QUEUE);
  const noQueue = repoWith("b6e-noqueue", B7_QUEUE);
  rmSync(join(noQueue.studio, "queue.yml"));
  const judgedAt = (studio: string, repo: string): string[] =>
    checkStudio(studio, NOW, { repo }).findings.filter((f) => f.rule === "queue.lanes" || f.rule === "repo.studio").map((f) => `${f.rule} ${f.level}`);
  const judged = (repo: string): string[] => judgedAt(join(tree, "studio"), repo);
  assert.deepEqual(
    { own: judged(tree), mainCheckout: judged(r.repo), separate: judged(separate.repo), noQueue: judgedAt(noQueue.studio, separate.repo) },
    { own: ["queue.lanes advise", "queue.lanes advise"], mainCheckout: ["repo.studio block"], separate: ["repo.studio block"], noQueue: [] },
    "another valid repository: one repo.studio block and no queue.lanes, where the officina's own repository gives queue.lanes; another valid repository, no queue.yml: no repo.studio",
  );
});

test("W-555-b6 a held queue.yml counts as the guard's input: another valid repository gives one repo.studio block beside queue.shape", () => {
  const separate = repoWith("b6h-other", B7_QUEUE);
  const judgedHeld = (tag: string, hold: (studio: string) => void): string[] => {
    const r = repoWith(`b6h-${tag}`, B7_QUEUE);
    hold(r.studio);
    return checkStudio(r.studio, NOW, { repo: separate.repo }).findings.filter((f) => f.rule === "repo.studio" || f.rule === "queue.shape").map((f) => `${f.rule} ${f.level}`);
  };
  const malformed = judgedHeld("malformed", (studio) => writeFileSync(join(studio, "queue.yml"), "queues: [unclosed\n"));
  assert.deepEqual(malformed.filter((l) => l.startsWith("repo.studio")), ["repo.studio block"], "a malformed queue.yml: another valid repository gives one repo.studio block");
  assert.ok(malformed.some((l) => l.startsWith("queue.shape")), `a malformed queue.yml is still named by queue.shape (${malformed.join(", ")})`);
  const unreadable = judgedHeld("unreadable", (studio) => {
    rmSync(join(studio, "queue.yml"));
    mkdirSync(join(studio, "queue.yml"));
  });
  assert.deepEqual(unreadable.filter((l) => l.startsWith("repo.studio")), ["repo.studio block"], "an unreadable queue.yml (a directory): another valid repository gives one repo.studio block");
  assert.ok(unreadable.some((l) => l.startsWith("queue.shape")), `an unreadable queue.yml is still named by queue.shape (${unreadable.join(", ")})`);
});

test("W-555-b6 a cited path that is not on disk counts as the guard's input: another valid repository gives one repo.studio block", () => {
  const separate = repoWith("b6c-other", B7_QUEUE);
  const r = repoWith("b6c", B7_QUEUE);
  rmSync(join(r.studio, "queue.yml"));
  mkdirSync(join(r.studio, "lessons"), { recursive: true });
  writeFileSync(join(r.studio, "lessons", "L-001.md"), "---\nid: L-001\nat: 2026-10-02T00:00:00Z\nclass: tests×fixture\naddressed_by: \"prose: fixture\"\nevidence:\n  - ci/W-001-never-written.log\n---\nA fixture lesson.\n");
  assert.equal(readdirSync(join(r.studio, "ci")).includes("W-001-never-written.log"), false, "the cited path is not on disk");
  const judged = checkStudio(r.studio, NOW, { repo: separate.repo }).findings.filter((f) => f.rule === "repo.studio").map((f) => `${f.rule} ${f.level}`);
  assert.deepEqual(judged, ["repo.studio block"], "a lesson citing a path that is not on disk: another valid repository gives one repo.studio block");
});

test("W-555-b6 a symlinked parent of --repo or of the officina is resolved before the comparison: the own repository gives queue.lanes, no repo.studio", () => {
  const own = (tag: string): { real: string; link: string } => {
    const r = repoWith(`b6s-${tag}`, B7_QUEUE);
    const real = mkdtempSync(join(tmpdir(), `w555-b6s-${tag}-real-`));
    const holder = mkdtempSync(join(tmpdir(), `w555-b6s-${tag}-link-`));
    dirs.push(real, holder);
    renameSync(r.repo, join(real, "repo"));
    symlinkSync(real, join(holder, "p"));
    return { real: join(real, "repo"), link: join(holder, "p", "repo") };
  };
  const judged = (studio: string, repo: string): string[] =>
    checkStudio(studio, NOW, { repo }).findings.filter((f) => f.rule === "queue.lanes" || f.rule === "repo.studio").map((f) => `${f.rule} ${f.level}`);
  const lanes = ["queue.lanes advise", "queue.lanes advise"];
  const a = own("repo");
  assert.deepEqual(judged(join(a.real, "studio"), a.link), lanes, "--repo below a symlinked parent, the officina by its real path: the own repository");
  const b = own("officina");
  assert.deepEqual(judged(join(b.link, "studio"), b.real), lanes, "the officina below a symlinked parent, --repo by its real path: the own repository");
});

test("W-555-b6 the real studio: queue.lanes is a registered rule id and never blocks there", () => {
  assert.ok(RULE_IDS.has("queue.lanes"), "queue.lanes is in the rule-id registry (the switch: a rule check can print)");
  const real = checkStudio(join(REPO_ROOT, "studio"), new Date(), { repo: REPO_ROOT });
  assert.deepEqual(real.findings.filter((f) => f.rule === "queue.lanes" && f.level !== "advise"), [], "every queue.lanes finding on the real studio is an advisory");
});

// ---- W-555-b6, --repo below the work-tree top (review round 1, finding 1) -------------------------------------------------
/** A git repository whose work-tree top is above `--repo` (top/sub): the sample officina at sub/studio ("in"), or at sub itself ("at"). */
function nestedWith(tag: string, queue: string, where: "in" | "at"): { top: string; repo: string; studio: string; path: string } {
  const top = mkdtempSync(join(tmpdir(), `w555-${tag}-`));
  dirs.push(top);
  const repo = join(top, "sub");
  const studio = where === "in" ? join(repo, "studio") : repo;
  mkdirSync(repo, { recursive: true });
  cpSync(join(REPO_ROOT, "examples", "sample-studio"), studio, { recursive: true });
  writeFileSync(join(studio, "queue.yml"), queue);
  writeFileSync(join(top, "README.md"), "above --repo\n");
  for (const a of [["init", "-q", "-b", "master"], ["add", "-A"], ["commit", "-q", "-m", "fixture"]]) {
    const r = spawnSync("git", a, { cwd: top, env: SETUP_ENV, encoding: "utf8" });
    assert.equal(r.status, 0, `fixture git ${a.join(" ")}\n${r.stderr}`);
  }
  return { top, repo, studio, path: where === "in" ? "sub/studio" : "sub" };
}
/** refs/heads/opus/<id> at master with <path>/opera/<id>.md replaced by `text` (undefined: removed), `path` from the work-tree top. */
function branchRecordAt(top: string, path: string, id: string, text: string | undefined): void {
  const env = { ...SETUP_ENV, GIT_INDEX_FILE: join(top, ".git", "w555.index") };
  const g = (args: string[], input?: string): string => {
    const x = spawnSync("git", args, { cwd: top, env, encoding: "utf8", ...(input === undefined ? {} : { input }) });
    assert.equal(x.status, 0, `fixture git ${args.join(" ")}\n${x.stderr}`);
    return x.stdout.trim();
  };
  g(["read-tree", "master"]);
  const file = `${path}/opera/${id}.md`;
  if (text === undefined) g(["update-index", "--force-remove", "--", file]);
  else g(["update-index", "--add", "--cacheinfo", `100644,${g(["hash-object", "-w", "--stdin"], text)},${file}`]);
  g(["update-ref", `refs/heads/opus/${id}`, g(["commit-tree", g(["write-tree"]), "-p", "master", "-m", `${id} on its branch`])]);
}
/** The B7 world with W-006 halted and W-003 unreadable on their branches, at the top and with --repo below it: the queue.lanes lines of each. */
function lanesBelow(where: "in" | "at"): { top: string[]; below: string[] } {
  const halted = (studio: string): string => readFileSync(join(studio, "opera", "W-006.md"), "utf8").replace("state: greenlit\n", "state: halted\n");
  const t = repoWith(`b6-top-${where}`, B7_QUEUE);
  branchRecord(t, "W-006", halted(t.studio));
  branchRecord(t, "W-003", undefined);
  const n = nestedWith(`b6-${where}`, B7_QUEUE, where);
  branchRecordAt(n.top, n.path, "W-006", halted(n.studio));
  branchRecordAt(n.top, n.path, "W-003", undefined);
  return { top: lanesOf(t.studio, t.repo), below: lanesOf(n.studio, n.repo) };
}

test("W-555-b6 --repo a work-tree subdirectory: check --json reads the branch record (queue.lanes as at the top, an unreadable branch record still named)", () => {
  const { top, below } = lanesBelow("in");
  assert.ok(top.some((l) => l.includes("W-006, which is halted on opus/W-006")), "at the top the branch's halted record is read (the control)");
  assert.deepEqual(below, top, "with --repo a subdirectory: the same queue.lanes lines as at the top, the halted branch record read and the unreadable one named");
});

/** The next-world rows' fixture (W-901 greenlit on master, building on its branch, one lane): at the top, or moved below it. */
function laneWorld(tag: string, where: "top" | "in" | "at"): World {
  const w = world(tag, "spec");
  put(w.studio, "opera/W-901.md", rec("W-901", "greenlit"));
  put(w.studio, "queue.yml", `queues:\n  engineering:\n    lanes: { E1: ~ }\n    next:\n      - { opus: ${OPUS}, says: "ranked" }\n      - { opus: W-901, says: "ranked" }\nhalted: []\ncut: []\ndeferred: []\n`);
  let at = w;
  let path = "studio";
  if (where !== "top") {
    const sub = join(w.repo, "sub");
    mkdirSync(sub);
    if (where === "in") {
      for (const f of readdirSync(w.repo)) if (f !== ".git" && f !== "sub") renameSync(join(w.repo, f), join(sub, f));
      at = { ...w, repo: sub, studio: join(sub, "studio") };
      path = "sub/studio";
    } else {
      renameSync(w.studio, join(sub, "studio"));
      for (const f of readdirSync(join(sub, "studio"))) renameSync(join(sub, "studio", f), join(sub, f));
      rmSync(join(sub, "studio"), { recursive: true, force: true });
      at = { ...w, repo: sub, studio: sub };
      path = "sub";
    }
  }
  commit(w.repo, "studio: W-555 queue");
  const b = spawnSync("git", ["branch", "-f", "opus/W-901"], { cwd: w.repo, encoding: "utf8" });
  assert.equal(b.status, 0, `git branch opus/W-901\n${b.stderr}`);
  const env = { ...SETUP_ENV, GIT_INDEX_FILE: join(w.root, "w555.index") };
  const g = (args: string[], input?: string): string => {
    const r = spawnSync("git", args, { cwd: w.repo, env, encoding: "utf8", ...(input === undefined ? {} : { input }) });
    assert.equal(r.status, 0, `fixture git ${args.join(" ")}\n${r.stderr}`);
    return r.stdout.trim();
  };
  g(["read-tree", "opus/W-901"]);
  g(["update-index", "--add", "--cacheinfo", `100644,${g(["hash-object", "-w", "--stdin"], rec("W-901", "building"))},${path}/opera/W-901.md`]);
  g(["update-ref", "refs/heads/opus/W-901", g(["commit-tree", g(["write-tree"]), "-p", "opus/W-901", "-m", "studio: W-901 building on its branch"])]);
  return at;
}
const laneLineOf = (w: World): string => {
  const all = spawnSync(process.execPath, ["--import", TSX, MAIN, "next", "--all", "--studio", w.studio, "--repo", w.repo], { cwd: w.repo, encoding: "utf8", timeout: 300_000, env: { ...process.env, BISELLIUM_SELLA: "", HOME: w.home } });
  const lane = (all.stdout ?? "").split("\n").find((l) => l.startsWith("lane: engineering E1")) ?? "";
  assert.ok(lane !== "", `next --all printed a lane line\n${all.stdout}${all.stderr}`);
  return lane;
};
/** The state reader the start order builds, with the studio path `gather` hands it (`relative(realpath repo, realpath studio)`, `/`-joined). */
const stateOf = (w: World, opus: string): ReturnType<ReturnType<typeof branchStates>> =>
  branchStates(w.repo, relative(realpathSync(w.repo), realpathSync(w.studio)).split("\\").join("/"))(opus);

test("W-555-b6 --repo a work-tree subdirectory: the start order's state reader (branchStates with queueOrder's studio path) reads the branch record, as at the top", () => {
  const top = stateOf(laneWorld("w555-b6-os-top", "top"), "W-901");
  assert.deepEqual(top, { kind: "state", state: "building" }, "at the top the branch record is read (the control)");
  assert.deepEqual(stateOf(laneWorld("w555-b6-os-in", "in"), "W-901"), top, "with --repo a subdirectory: the same state as at the top");
});

test("W-555-b6 --repo a work-tree subdirectory: next --all's lane line reads the branch record (as at the top)", () => {
  const top = laneLineOf(laneWorld("w555-b6-al-top", "top"));
  assert.equal(top, "lane: engineering E1 · W-901 building (#2) · in flight; lanes: names ~ here", "at the top the branch record fills the lane (the control)");
  assert.equal(laneLineOf(laneWorld("w555-b6-al-in", "in")), top, "with --repo a subdirectory: the lane line reads the branch, as at the top");
});

test("W-555-b6 the officina at the --repo subdirectory's own top: check, the start order's state reader and next --all read the branch record", () => {
  const { top, below } = lanesBelow("at");
  assert.deepEqual(below, top, "check: the same queue.lanes lines as at the top");
  const w = laneWorld("w555-b6-at", "at");
  assert.equal(laneLineOf(w), "lane: engineering E1 · W-901 building (#2) · in flight; lanes: names ~ here", "next --all: the lane line reads the branch");
  assert.deepEqual(stateOf(w, "W-901"), { kind: "state", state: "building" }, "the start order's state reader: the branch record is read");
});
