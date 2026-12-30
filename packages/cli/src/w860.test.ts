/**
 * W-860 (Patron 2026-12-29, state update 2495): the Codex seats move to the 6.x models (studio/briefs/W-860.md): gpt-5.6-sol to
 * gpt-6.2-sol, gpt-5.6-terra to gpt-6.1-terra, gpt-6-astra to gpt-6.3-astra; the seats, gates and reviewers do not change.
 * Select one row with --test-name-pattern='^W-860-b<n>\s'.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import * as native from "@bisellium/adapter-native";
import type { Manifest } from "@bisellium/adapter-native";
import { readUiSpecPairing } from "@bisellium/commands/verdict.js";
import { deriveNext, readSpecReviewer, type Facts } from "./next.js";
import * as nextModule from "./next.js";
import { runVerdict } from "./verdict.js";

type Dict = Record<string, unknown>;
const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const STUDIO = join(REPO_ROOT, "studio");
const roots: string[] = [];
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});
const RETIRED = ["gpt-5.6-sol", "gpt-5.6-terra", "gpt-6-astra"];
const SOL = "gpt-6.2-sol";
const OLD_SOL = "gpt-5.6-sol";
const RULED = { "gpt-5.6-sol": "gpt-6.2-sol", "gpt-5.6-terra": "gpt-6.1-terra", "gpt-6-astra": "gpt-6.3-astra" };

// ---------------------------------------------------------------------------
// W-860-b2 (D-150 B): a spec review recorded on a retired id reads as its successor's through bisellium.yml#model_aliases.
// ---------------------------------------------------------------------------
const SR = "spec-reviewer";
const OPUS_MODEL = "claude-opus-5-5";
/** The legacy route (the design magister signs, spec_reviewer reviews) with the reviewer on gpt-6.2-sol and the given table. */
function aliasManifest(aliases?: unknown): Manifest {
  return {
    bisellium: 1,
    studio: "W-860 aliases",
    collegia: [
      { id: "production", name: "Production", magister: "producer" },
      { id: "design", name: "Design", magister: "architect" },
      { id: "ops", name: "Ops", magister: "ops-lead" },
      { id: "qa", name: "QA", magister: "qa-lead" },
    ],
    sellae: [
      { id: "producer", collegium: "production", kind: "orchestrator", model: OPUS_MODEL },
      { id: "architect", collegium: "design", kind: "agent", model: OPUS_MODEL },
      { id: "ops-lead", collegium: "ops", kind: "agent", model: OPUS_MODEL },
      { id: "qa-lead", collegium: "qa", kind: "agent", model: OPUS_MODEL },
      { id: SR, collegium: "qa", kind: "agent", model: SOL, harness: "codex" },
    ],
    probationes: [],
    spec_reviewer: SR,
    ...(aliases === undefined ? {} : { model_aliases: aliases }),
  } as unknown as Manifest;
}
/** A brief with the six design-lex sections, as spec-seats.test.ts's. */
const BRIEF = ["# W-900 fixture brief", "", "## Intent", "", "Fixture.", "", "## Files owned", "", "- `source.txt`", "", "## Interfaces", "", "None.", "", "## Behaviours to test", "", "1. **Fixture behaviour 1.**", "", "## Acceptance", "", "Fixture.", "", "## Out of scope", "", "Fixture.", ""].join("\n");
const PIN = `briefs/W-900.md blob:${createHash("sha1").update(`blob ${Buffer.byteLength(BRIEF)}\0`).update(BRIEF).digest("hex")}`;
const specLog = (round: number, sella: string, o: { model?: string; outcome?: string } = {}): string =>
  ["# opus: W-900", "# phase: spec", `# round: ${round}`, `# sella: ${sella}`, ...(o.model === undefined ? [] : [`# model: ${o.model}`]), `# outcome: ${o.outcome ?? "passed"}`, `# at: 2026-12-20T00:00:0${round}.000Z`, `# brief: ${PIN}`, "", "## Findings", "No findings", ""].join("\n");
const src = (files: Record<string, string | undefined>) => ({
  read: (rel: string) => files[rel],
  list: (dir: string) => Object.keys(files).filter((rel) => rel.startsWith(`${dir}/`)).map((rel) => rel.slice(dir.length + 1)),
});
/** next's facts for W-900 (ops, greenlit) after opus/W-900, the spec evidence on the branch, as spec-seats.test.ts's seatFacts. */
function aliasFacts(manifest: Manifest, files: Record<string, string>): Facts {
  const record = { id: "W-900", kind: "feature", state: "greenlit", collegium: "ops", title: "aliases fixture", probationes: {} };
  const s = src({ "briefs/W-900.md": BRIEF, ...files });
  return {
    id: "W-900",
    repo: "/fixture",
    studioRel: "studio",
    studioAbs: "/fixture/studio",
    excludes: [],
    design: "architect",
    tip: "branch-tip",
    wt: { dir: "/fixture/.worktrees/W-900", studio: "/fixture/.worktrees/W-900/studio", usable: true },
    trunk: src({}),
    trunkRecord: record,
    certified: () => false,
    branch: s,
    branchRecord: record,
    work: src({}),
    choreDone: false,
    residue: false,
    pushed: false,
    manifest,
    specOwner: { where: "the opus branch", record, manifest },
    curTree: () => undefined,
    buildRounds: () => ({ error: "unused" }),
    gates: () => undefined,
    redFindings: () => [],
    replay: () => undefined,
    uiSpecProblems: () => [],
    uiSpecInput: () => undefined,
    uiReviewProblems: () => [],
    uiReviewInput: () => undefined,
    pr: () => ({ kind: "none" }),
    owed: () => ({ owed: [] }),
    daily: () => ({ owed: undefined }),
    evidenceAt: () => 0,
    wtCiProblem: () => undefined,
    wtChanges: () => ({ spec: [], other: [], bad: [] }),
    mainChanges: () => ({ spec: [], other: [], bad: [] }),
  } as unknown as Facts;
}
const REVIEWED_OLD = { "ci/W-900-spec-1.log": specLog(1, "architect"), "ci/W-900-spec-2.log": specLog(2, SR, { model: OLD_SOL }) };
const EXACT = /^ci\/W-900-spec-2\.log: the header "# model:" must be gpt-6\.2-sol, exactly$/;

// W-860-b2 (route 3666, the cut; meet 3667): the table is read only where a spec-review sequence is judged; a malformed one reads as
// no table: next's result deep-equals the absent table's wherever the spec is judged, and an old-id review holds with the base's message.
const SCALAR = "gpt-6.2-sol";
const PASSED = { status: "passed", sella: "architect", evidence: "briefs/W-900.md", at: "2026-12-21T00:00:00.000Z" };
/** refs/heads/opus/W-900 in a new repo, committing studio/ with `files`: the committed branch next reads past ready (W-206). */
function opusRepo(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "bisellium-w860-git-"));
  roots.push(root);
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, "studio", rel)), { recursive: true });
    writeFileSync(join(root, "studio", rel), text);
  }
  const git = (...args: string[]): void => void execFileSync("git", ["-C", root, "-c", "user.name=w860", "-c", "user.email=w860@bisellium.invalid", "-c", "commit.gpgsign=false", ...args], { stdio: "pipe" });
  git("init", "-q", "-b", `opus/W-900`);
  git("add", "-A");
  git("commit", "-q", "-m", "fixture");
  return root;
}
/** next's facts for W-900 with its branch record past ready (building, the spec gate passed), the trunk `trunk`, the spec evidence
 *  committed on opus/W-900 and in the worktree; `fallback`: the worktree's ci/ cannot be listed, so its view holds the brief alone;
 *  `unusable`: no usable worktree, so the committed ref alone is read. */
function pastFacts(manifest: Manifest, files: Record<string, string>, o: { trunk: "greenlit" | "building"; fallback?: boolean; unusable?: boolean }): Facts {
  const all = { "briefs/W-900.md": BRIEF, ...files };
  const branchRecord = { id: "W-900", kind: "feature", state: "building", collegium: "ops", title: "aliases fixture", builder_runtime: "isolated", probationes: { spec: PASSED } };
  const trunkRecord = o.trunk === "building" ? branchRecord : { id: "W-900", kind: "feature", state: "greenlit", collegium: "ops", title: "aliases fixture", probationes: {} };
  const base = aliasFacts(manifest, files);
  return {
    ...base,
    repo: opusRepo(all),
    treeRel: "studio",
    trunkRecord,
    branchRecord,
    branch: o.fallback === true ? src({ "briefs/W-900.md": all["briefs/W-900.md"] }) : src(all),
    specOwner: { where: "the opus branch", record: branchRecord, manifest },
    wt: o.unusable === true ? { ...base.wt, usable: false } : base.wt,
    wtCiProblem: () => (o.fallback === true ? "ci/ is not listable in the fixture worktree" : undefined),
  } as unknown as Facts;
}
/** next's facts for W-900 before opus/W-900: the main checkout carries the brief and the spec logs (W-293), its lane free. */
function preFacts(manifest: Manifest, files: Record<string, string>): Facts {
  const record = { id: "W-900", kind: "feature", state: "greenlit", collegium: "ops", title: "aliases fixture", probationes: {} };
  return {
    ...aliasFacts(manifest, files),
    tip: undefined,
    wt: { dir: "/fixture/.worktrees/W-900", studio: "/fixture/.worktrees/W-900/studio", usable: false },
    branch: undefined,
    branchRecord: undefined,
    work: src({ "briefs/W-900.md": BRIEF, ...files }),
    specOwner: { where: "the main checkout (studio)", record, manifest },
    order: () => ({ kind: "free" }),
  } as unknown as Facts;
}
/** The same facts with `table` as the manifests' model_aliases (the spec owner's, which next reads it from, and the main checkout's). */
function withTable(f: Facts, table: unknown): Facts {
  const manifest = aliasManifest(table);
  return { ...f, manifest, specOwner: { ...(f.specOwner as unknown as Dict), manifest } } as unknown as Facts;
}
/** A failed review on the reviewer's own id with one blocking finding whose design is `design`. */
const failedLog = (round: number, design: "keeps" | "changes"): string =>
  specLog(round, SR, { model: SOL, outcome: "failed" }).replace("No findings", `1. blocking — brief:7 the fixture's blocker [severity: S1] [design: ${design}] — check: test`);
const AMENDED = { "briefs/W-900.md": `${BRIEF}Amended after ready.\n`, "ci/W-900-spec-1.log": specLog(1, "architect"), "ci/W-900-spec-2.log": specLog(2, SR, { model: SOL }) };

test("W-860-b2 a scalar table past ready: an old-id review walks back with the base's message", () => {
  // branch-ready (the branch record past ready, the trunk greenlit): the spec gate still applies and its old-id review does not read
  const got = deriveNext(pastFacts(aliasManifest(SCALAR), REVIEWED_OLD, { trunk: "greenlit" }));
  assert.deepEqual([got.step, EXACT.test(got.why)], ["spec", true], `a scalar table past ready walks an old-id review back with the base's message: ${got.why}`);
  // a building trunk is past the gate: no reviewer is judged, so no table is read and it proceeds, as with no table
  const building = pastFacts(aliasManifest(), REVIEWED_OLD, { trunk: "building" });
  assert.deepEqual(deriveNext(withTable(building, SCALAR)), deriveNext(building), "a scalar table on a building trunk gives the absent table's result");
});

test("W-860-b2 round 4's findings replayed: a malformed table changes nothing on the worktree or the committed ref", () => {
  // finding 1: approvals by a keeps-only failed review and by the D-061 split; finding 2: an edited tracked verdict, a second
  // pending verdict with no signature, a committed duplicate `# outcome:`, each the base's hold
  const split = { "ci/W-900-spec-1.log": specLog(1, "architect"), "ci/W-900-spec-2.log": failedLog(2, "changes"), "ci/W-900-spec-3.log": specLog(3, "architect"), "ci/W-900-spec-4.log": failedLog(4, "changes"), "ci/W-900-spec-5.log": specLog(5, "architect") };
  const current = { "ci/W-900-spec-1.log": specLog(1, "architect"), "ci/W-900-spec-2.log": specLog(2, SR, { model: SOL }) };
  const cases: [string, string, Facts][] = [];
  for (const [path, o] of [["the worktree", {}], ["the committed ref", { unusable: true }]] as const) {
    cases.push([path, "a keeps-only approval proceeds", pastFacts(aliasManifest(), { "ci/W-900-spec-1.log": specLog(1, "architect"), "ci/W-900-spec-2.log": failedLog(2, "keeps") }, { trunk: "greenlit", ...o })]);
    cases.push([path, "the D-061 split proceeds", pastFacts(aliasManifest(), split, { trunk: "greenlit", ...o })]);
    const dup = { ...current, "ci/W-900-spec-2.log": current["ci/W-900-spec-2.log"].replace("# outcome: passed", "# outcome: failed\n# outcome: passed") };
    cases.push([path, "a committed duplicate outcome holds", pastFacts(aliasManifest(), dup, { trunk: "greenlit", ...o })]);
  }
  const edited = pastFacts(aliasManifest(), current, { trunk: "greenlit" });
  edited.branch = src({ "briefs/W-900.md": BRIEF, ...current, "ci/W-900-spec-2.log": `${current["ci/W-900-spec-2.log"]}\nExtra comment.\n` });
  edited.wtChanges = () => ({ spec: [], other: [], bad: ["studio/ci/W-900-spec-2.log"] });
  cases.push(["the worktree", "an edited tracked verdict holds", edited]);
  const extra = pastFacts(aliasManifest(), current, { trunk: "greenlit" });
  extra.branch = src({ "briefs/W-900.md": BRIEF, ...current, "ci/W-900-spec-3.log": specLog(3, SR, { model: SOL }) });
  extra.wtChanges = () => ({ spec: ["studio/ci/W-900-spec-3.log"], other: [], bad: [] });
  cases.push(["the worktree", "a second pending verdict with no signature holds", extra]);
  for (const [path, name, f] of cases) {
    const none = deriveNext(f);
    assert.equal(none.step, name.endsWith("proceeds") ? "reds" : "spec", `round 4's fixture on ${path}: ${name}: ${none.why}`);
    assert.deepEqual(deriveNext(withTable(f, SCALAR)), none, `round 4's findings replayed: a scalar table gives the absent table's result: ${path}: ${name}`);
    assert.deepEqual(deriveNext(withTable(f, RULED)), none, `the ruled table gives the base's result: ${path}: ${name}`);
  }
});

test("W-860-b2 a malformed table drops a retired-id pass from the sequence: the split stands where the ruled table orders a review", () => {
  // meet 3667 item 2 (iii): a pass recorded on the retired id between two failures on the reviewer's own id resets the D-061 count
  // only when it reads; this order is not the one move's history (every retired-id log predates every new-id one), so it is constructed
  const logs = { "ci/W-900-spec-1.log": specLog(1, "architect"), "ci/W-900-spec-2.log": failedLog(2, "changes"), "ci/W-900-spec-3.log": specLog(3, "architect"), "ci/W-900-spec-4.log": specLog(4, SR, { model: OLD_SOL }), "ci/W-900-spec-5.log": specLog(5, "architect"), "ci/W-900-spec-6.log": failedLog(6, "changes"), "ci/W-900-spec-7.log": specLog(7, "architect") };
  const ruled = deriveNext(aliasFacts(aliasManifest(RULED), logs));
  const scalar = deriveNext(aliasFacts(aliasManifest(SCALAR), logs));
  assert.deepEqual([ruled.step, scalar.step], ["spec", "ready"], `the ruled table orders a review and a scalar table stands the split: ${ruled.why} / ${scalar.why}`);
  assert.deepEqual(scalar, deriveNext(aliasFacts(aliasManifest(), logs)), "a scalar table's split is the absent table's");
});

test("W-860-b2 behaviour 2: a spec review recorded on a retired id reads as its successor's through model_aliases, and a malformed table reads as no table", () => {
  const read = deriveNext(aliasFacts(aliasManifest(RULED), REVIEWED_OLD));
  assert.equal(read.step, "ready", `a passed review recorded on gpt-5.6-sol reads as the gpt-6.2-sol reviewer's, so the spec reaches ready: ${read.why}`);
  const none = deriveNext(aliasFacts(aliasManifest(), REVIEWED_OLD));
  assert.deepEqual([none.step, EXACT.test(none.why)], ["spec", true], `with no table the old id is another model and holds as before: ${none.why}`);
  const elsewhere = deriveNext(aliasFacts(aliasManifest({ "gpt-5.6-sol": "gpt-6.1-terra" }), REVIEWED_OLD));
  assert.deepEqual([elsewhere.step, EXACT.test(elsewhere.why)], ["spec", true], `an old id the table maps to another model is not the reviewer's: ${elsewhere.why}`);
  const current = deriveNext(aliasFacts(aliasManifest(RULED), { "ci/W-900-spec-1.log": specLog(1, "architect"), "ci/W-900-spec-2.log": specLog(2, SR, { model: SOL }) }));
  assert.equal(current.step, "ready", `a review on the reviewer's own id reads as before: ${current.why}`);
  assert.deepEqual(readSpecReviewer(aliasManifest(RULED), { id: "W-900", kind: "feature", state: "greenlit", collegium: "ops" }), { signer: "architect", reviewer: { sella: SR, model: SOL, design: "architect" } }, "the reviewer next orders is the seat's own id, never an alias");
  // each malformed table against the absent table's facts, built once: before the branch, on it, past ready (a greenlit and a
  // building trunk), on the committed-branch fallback, and reopened (the brief amended after a pass on the reviewer's own id)
  const fixtures: [string, Facts][] = [
    ["before the branch", preFacts(aliasManifest(), REVIEWED_OLD)],
    ["on the branch", aliasFacts(aliasManifest(), REVIEWED_OLD)],
    ["past ready, a greenlit trunk", pastFacts(aliasManifest(), REVIEWED_OLD, { trunk: "greenlit" })],
    ["past ready, a building trunk", pastFacts(aliasManifest(), REVIEWED_OLD, { trunk: "building" })],
    ["on the committed-branch fallback", pastFacts(aliasManifest(), REVIEWED_OLD, { trunk: "greenlit", fallback: true })],
    ["reopened", pastFacts(aliasManifest(), AMENDED, { trunk: "greenlit" })],
  ];
  const held = (name: string, table: unknown, why: RegExp): void => {
    for (const [where, f] of fixtures) assert.deepEqual(deriveNext(withTable(f, table)), deriveNext(f), `${name}: next's result equals the absent table's: ${where}`);
    const v = nextModule.readModelAliases(aliasManifest(table));
    assert.ok("error" in v && why.test(v.error), `${name}: the table fails validation: ${JSON.stringify("error" in v ? v.error : [...v.aliases])}`);
  };
  held("a table that is not a mapping", "gpt-5.6-sol", /^bisellium\.yml#model_aliases: must be a mapping of retired model id to the id that took its seat$/);
  held("a list", [OLD_SOL, SOL], /^bisellium\.yml#model_aliases: must be a mapping of retired model id to the id that took its seat$/);
  held("an id mapped to itself", { [SOL]: SOL }, /^bisellium\.yml#model_aliases: gpt-6\.2-sol maps to itself$/);
  held("a blank successor", { [OLD_SOL]: "" }, /^bisellium\.yml#model_aliases: "gpt-5\.6-sol": each entry maps a non-blank model id to a non-blank model id$/);
  held("a successor that is no string", { [OLD_SOL]: 6.2 }, /^bisellium\.yml#model_aliases: "gpt-5\.6-sol": each entry maps a non-blank model id to a non-blank model id$/);
  held("a partly bad table", { [OLD_SOL]: SOL, x: "" }, /^bisellium\.yml#model_aliases: "x": each entry maps a non-blank model id to a non-blank model id$/);
  held("a chain whose first hop names the reviewer", { [OLD_SOL]: SOL, [SOL]: "gpt-6.3-sol" }, /^bisellium\.yml#model_aliases: gpt-6\.2-sol is both a retired id and a successor; map each retired id to the live one$/);
  held("a successor holding a space", { [OLD_SOL]: "gpt 6.2" }, /^bisellium\.yml#model_aliases: "gpt-5\.6-sol": each entry maps a non-blank model id to a non-blank model id$/);
  held("a chain", { [OLD_SOL]: "gpt-6.1-sol", "gpt-6.1-sol": SOL }, /^bisellium\.yml#model_aliases: gpt-6\.1-sol is both a retired id and a successor; map each retired id to the live one$/);
});
