/**
 * W-704 behaviours 4-6 (studio/briefs/W-704.md): the real roster's cutover to {collegium}-{role} with every old id an alias,
 * ui-lead folded into design-lead on gpt-6-astra, design-lead the design magister and eng-lead/eng-architect ordinary aliases on this branch (permanence returns in W-725);
 * the kept texts name the canonical seats; and no kept text or source says "code-owned". It reads the real officina
 * and the tracked tree, so it is a test:record file, apart from w704.test.ts's fixture rows. Select a row with
 * --test-name-pattern='^W-704-b<n>\s'. Each behaviour's kept script is also run on a scratch input it must refuse whole (its
 * own test, named for the behaviour): a rejected input writes nothing.
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import * as native from "@bisellium/adapter-native";
import { checkStudio } from "./check.js";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const STUDIO = join(REPO_ROOT, "studio");

// The "one roster" row below builds a scratch officina with real verbs. Its fixture is local to this file (route 3h item 3,
// w704-route3h-1123): a trimmed copy of next-world.test.ts's greenlight-stage world, so this file imports no sibling
// test file. Names and bodies follow that fixture; the stub `gh` answers nothing (a spec-stage `next` never calls it).
const OPUS = "W-900";
const BRANCH = `opus/${OPUS}`;
const T = { spec: "2026-10-02T01:00:00.000Z", handoffFresh: "2026-10-02T09:00:00.000Z" };
const NOW_ISO = "2026-10-02T12:00:00.000Z";
const MAIN = join(dirname(fileURLToPath(import.meta.url)), "main.ts");
const TSX = import.meta.resolve("tsx");
const REAL_GIT = process.env["BISELLIUM_TEST_GIT"] ?? execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
const fixtureRoots: string[] = [];
function scratch(tag: string): string {
  const root = mkdtempSync(join(tmpdir(), `w704-${tag}-`));
  fixtureRoots.push(root);
  return root;
}
after(async () => {
  for (const root of fixtureRoots) await rm(root, { recursive: true, force: true });
});
const SETUP_ENV: NodeJS.ProcessEnv = {
  PATH: process.env["PATH"] ?? "/usr/bin:/bin",
  HOME: scratch("home"),
  TMPDIR: tmpdir(),
  LANG: "C.UTF-8",
  TZ: "UTC",
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_TERMINAL_PROMPT: "0",
  BISELLIUM_SESSION: "w704-texts-fixture",
  GIT_AUTHOR_NAME: "W-704 Test",
  GIT_AUTHOR_EMAIL: "w704@example.invalid",
  GIT_COMMITTER_NAME: "W-704 Test",
  GIT_COMMITTER_EMAIL: "w704@example.invalid",
};
function git(cwd: string, args: string[]): string {
  const r = spawnSync("git", args, { cwd, env: SETUP_ENV, encoding: "utf8", timeout: 60_000 });
  if (r.status !== 0) throw new Error(`fixture git ${args.join(" ")} failed in ${cwd}: ${r.stderr}${r.stdout}`);
  return (r.stdout ?? "").trim();
}
function put(dir: string, rel: string, text: string): void {
  const path = join(dir, rel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}
function commit(dir: string, message: string): void {
  git(dir, ["add", "-A"]);
  if (spawnSync("git", ["diff", "--cached", "--quiet"], { cwd: dir, env: SETUP_ENV, timeout: 60_000 }).status !== 0) git(dir, ["commit", "-q", "-m", message]);
}
interface Out {
  status: number | null;
  out: string;
  err: string;
  kv: Map<string, string>;
}
function parse(status: number | null, out: string, err: string): Out {
  const kv = new Map<string, string>();
  for (const line of out.split("\n")) {
    const m = /^([A-Za-z_-]+): (.*)$/.exec(line);
    if (m && !kv.has(m[1]!)) kv.set(m[1]!, m[2]!);
  }
  return { status, out, err, kv };
}
const ran = (label: string, o: Out): string => `${label}\n--- exit ${o.status}\n--- stdout\n${o.out}\n--- stderr\n${o.err.slice(0, 600)}`;
interface World {
  root: string;
  repo: string;
  studio: string;
  wt: string;
  wtStudio: string;
  home: string;
  bin: string;
}
const MANIFEST = [
  "bisellium: 1",
  "studio: W-124 fixture",
  "patron: patron",
  "collegia:",
  "  - { id: production, name: Production, magister: producer }",
  "  - { id: design, name: Design, magister: architect }",
  "  - { id: engineering, name: Engineering, magister: eng-lead }",
  "  - { id: qa, name: QA, magister: qa-lead }",
  "sellae:",
  "  - { id: producer, collegium: production, kind: orchestrator }",
  "  - { id: architect, collegium: design, kind: agent }",
  "  - { id: eng-lead, collegium: engineering, kind: agent }",
  "  - { id: builder, collegium: engineering, kind: agent }",
  "  - { id: qa-lead, collegium: qa, kind: agent }",
  "probationes:",
  "  - { id: spec, name: Spec, kind: agent }",
  "  - { id: review, name: Lead review, kind: agent }",
  "  - { id: sec, name: Security review, kind: agent }",
  "source_excludes: []",
  "",
].join("\n");
const QA_ROW = "  - { id: qa-lead, collegium: qa, kind: agent }";
const SR_ROW = "  - { id: spec-reviewer, collegium: qa, kind: agent, model: gpt-6.2-sol, harness: codex }";
const NO_FINDINGS = "## Findings\nNo findings\n";
const BLOCKER = "## Findings\n1. blocking brief:7 the Input domain omits a record it reads [design: changes]. check: none: no rule\n";
const BRIEF_REL = "studio/briefs/W-900.md";
const briefText = (): string =>
  [
    `# ${OPUS} fixture brief`, "", "## Intent", "", "Fixture.", "", "## Files owned", "", "- `source.txt`",
    "- the paths the fixture rows commit as a builder's (W-498): `apps/web/src/lib/nav.ts` (new), `evidence/`, and the two test files below, each on its own bullet (W-661: a bullet's first span is its path slot)",
    "- `w326.test.mjs` (new)", "- `w462.test.mjs` (new)",
    "- `impl.txt` (new), `.gitignore`, `package.json`, `apps/web/package.json`, `apps/web/build.mjs`, `apps/web/src/main.mjs`, `docs/ADOPTION.md`, `src/plain.ts`",
    "", "## Interfaces", "", "None.", "", "## Behaviours to test", "", "1. **Fixture behaviour 1.**", "2. **Fixture behaviour 2.**", "", "## Acceptance", "", "Fixture.", "", "## Out of scope", "", "Fixture.", "",
  ].join("\n");
function envFor(w: World): NodeJS.ProcessEnv {
  return { ...SETUP_ENV, HOME: w.home, PATH: `${w.bin}:${process.env["PATH"] ?? "/usr/bin:/bin"}`, GIT_STUB_REAL: REAL_GIT, BISELLIUM_TEST_CLOCK: "1" };
}
/** A REAL bisellium verb, run the way an operator would, in `cwd`. */
function verb(cwd: string, args: string[]): void {
  const r = spawnSync(process.execPath, ["--import", TSX, MAIN, ...args], { cwd, env: SETUP_ENV, encoding: "utf8", timeout: 120_000 });
  if (r.error !== undefined || r.status !== 0) throw new Error(`fixture bisellium ${args.join(" ")} (cwd ${cwd}) exited ${r.status ?? "without status"}\n--- stderr\n${r.stderr ?? ""}\n--- stdout\n${r.stdout ?? ""}`);
}
function direct(w: World, cwd: string, args: string[]): Out {
  const r = spawnSync(process.execPath, ["--import", TSX, MAIN, ...args], { cwd, env: envFor(w), encoding: "utf8", timeout: 120_000 });
  return parse(r.status, r.stdout ?? "", r.stderr ?? "");
}
/** A greenlight-stage world whose manifest declares the spec reviewer (`edit` rewrites the manifest before it is committed). */
function srWorld(tag: string, o: { edit?: (manifest: string) => string } = {}): World {
  const root = scratch(tag);
  const w: World = { root, repo: join(root, "repo"), studio: join(root, "repo", "studio"), wt: join(root, "repo", ".worktrees", OPUS), wtStudio: join(root, "repo", ".worktrees", OPUS, "studio"), home: join(root, "home"), bin: join(root, "bin") };
  const origin = join(root, "origin.git");
  mkdirSync(w.home);
  mkdirSync(w.repo);
  mkdirSync(w.bin);
  put(w.bin, "gh", "#!/bin/sh\necho 'gh stub: no calls in a spec-stage fixture' >&2\nexit 97\n");
  chmodSync(join(w.bin, "gh"), 0o755);
  git(root, ["init", "-q", "--bare", "-b", "master", origin]);
  git(w.repo, ["init", "-q", "-b", "master"]);
  git(w.repo, ["remote", "add", "origin", origin]);
  put(w.repo, ".gitignore", ".bisellium/\nreceipts/\nnode_modules/\n");
  put(w.repo, "README.md", "fixture\n");
  put(w.repo, "source.txt", "candidate source\n");
  put(w.repo, "docs/SESSION-HANDOFF.md", "# Handoff\n\n## Queue\n\n- (nothing queued)\n");
  put(w.studio, "bisellium.yml", MANIFEST);
  put(w.studio, "notes.md", "bookkeeping line\n");
  put(w.studio, `opera/${OPUS}.md`, `---\nid: ${OPUS}\ntitle: "W-124 fixture: the cascade ladder"\nkind: "opus"\ncollegium: "engineering"\nstate: "greenlit"\nprobationes: {}\n---\nFixture body.\n`);
  commit(w.repo, "test: establish W-124 fixture");
  git(w.repo, ["push", "-q", "-u", "origin", "master"]);
  const path = join(w.studio, "bisellium.yml");
  let text = readFileSync(path, "utf8");
  text = text.replace(QA_ROW, `${QA_ROW}\n${SR_ROW}`);
  text += "spec_reviewer: spec-reviewer\n";
  writeFileSync(path, o.edit === undefined ? text : o.edit(text));
  commit(w.repo, "studio: W-162 spec_reviewer");
  handoffAt(w, "repo", T.handoffFresh);
  return w;
}
function handoffAt(w: World, dir: "repo" | "wt", at: string): void {
  verb(dir === "repo" ? w.repo : w.wt, ["handoff", "--opus", OPUS, "--sella", "producer", "--next", "resume from the handover artifact", "--studio", dir === "repo" ? w.studio : w.wtStudio, "--now", at]);
  commit(dir === "repo" ? w.repo : w.wt, `studio(${OPUS}): handoff ${at}`);
}
const putBrief = (w: World): void => put(w.repo, BRIEF_REL, briefText());
/** A spec-phase verdict through the real writer, in the main checkout. */
function specVerdict(w: World, round: number, sella: string, outcome: string, body: string, model?: string): void {
  const from = join(w.root, `w162-${round}-${sella}.md`);
  writeFileSync(from, body);
  verb(w.repo, ["verdict", OPUS, "--round", String(round), "--sella", sella, ...(model === undefined ? [] : ["--model", model]), "--outcome", outcome, "--phase", "spec", "--from", from, "--studio", w.studio, "--now", T.spec]);
}
const sign = (w: World, round: number): void => specVerdict(w, round, "architect", "passed", NO_FINDINGS);
const review = (w: World, round: number, outcome: "passed" | "failed"): void => specVerdict(w, round, "spec-reviewer", outcome, outcome === "passed" ? NO_FINDINGS : BLOCKER, "gpt-6.2-sol");
const landed = (w: World): void => commit(w.repo, "spec: signed and reviewed");
function specNext(w: World): Out {
  const r = spawnSync(process.execPath, ["--import", TSX, MAIN, "next", OPUS, "--budget", "100000", "--repo", w.repo, "--studio", w.studio, "--now", NOW_ISO], { cwd: w.repo, env: envFor(w), encoding: "utf8", timeout: 120_000, maxBuffer: 16 * 1024 * 1024 });
  return parse(r.status, r.stdout ?? "", r.stderr ?? "");
}
/** A spec-phase verdict through the real writer, in the opus worktree. */
function wtSpec(w: World, round: number, sella: string, outcome: "passed" | "failed"): Out {
  const from = join(w.root, `w206-${round}-${sella}.md`);
  writeFileSync(from, outcome === "passed" ? NO_FINDINGS : BLOCKER);
  return direct(w, w.wt, ["verdict", OPUS, "--round", String(round), "--sella", sella, "--outcome", outcome, "--phase", "spec", "--from", from, "--studio", w.wtStudio, "--now", T.spec]);
}

/** The old ids of the role meet's roster (collated item 0(c)) and D-243 items 1, 3 and 4, each to its canonical seat. */
const OLD_IDS: Record<string, string> = {
  producer: "production-lead",
  "ladder-lead": "production-architect",
  guest: "production-guest",
  "eng-lead": "engineering-lead",
  "eng-architect": "engineering-architect",
  architect: "engineering-architect",
  builder: "engineering-builder",
  "builder-codex": "engineering-builder",
  "builder-terra": "design-builder",
  "ui-lead": "design-lead",
  "ui-architect": "design-architect",
  "spec-reviewer": "qa-reviewer-engineering",
  "ui-spec-reviewer": "qa-reviewer-design",
  "sec-lead": "ops-reviewer-security",
};
/** D-262 B's two names; on this branch they are ordinary aliases (permanence returns in W-725). */
const PERMANENT = ["eng-lead", "eng-architect"];

/** Red order is one at a time: until 05.log and 06.log exist, this opus's own missing-red finding for b5/b6 alone is in flight. */
const inFlightRed = (f: { rule: string; where: string; message: string }): boolean => {
  const m = /^missing red log\(s\) for behaviour\(s\) ([\d, ]+)$/.exec(f.message);
  return f.rule === "opus.red_evidence" && /opera\/W-704\.md$/.test(f.where) && m !== null && (m[1] ?? "").split(", ").every((n) => n === "5" || n === "6");
};

test("W-704-b4 behaviour 4: the real roster is {collegium}-{role}, every old id an alias", () => {
  const m = native.readManifest(STUDIO);
  const off = m.sellae.filter((r) => r.retired !== true && native.sellaNameProblem(r.id, r.collegium) !== undefined).map((r) => r.id);
  assert.deepEqual(off, [], "every live seat on the real roster is {collegium}-{role}");
  for (const [old, to] of Object.entries(OLD_IDS)) assert.equal(native.resolveSeat(m, old)?.seat.id, to, `${old} reads as ${to}`);
  const now = new Date("2026-12-01T00:00:00Z"); // before live_until (studio/bisellium.yml), so the notice reads live
  for (const name of PERMANENT) assert.deepEqual(native.enterSeat(STUDIO, m, name, now), { id: OLD_IDS[name], notice: `sella "${name}" is now "${OLD_IDS[name]}"; this write records "${OLD_IDS[name]}"` }, `${name} is an ordinary alias on this branch; permanence returns in W-725`);
  const lead = m.sellae.find((r) => r.id === "design-lead");
  assert.deepEqual([lead?.model, lead?.harness], ["gpt-6.3-astra", "codex"], "design-lead runs gpt-6.3-astra on codex");
  assert.equal(m.collegia.find((c) => c.id === "design")?.magister, "design-lead", "design-lead is the design magister");
  const qa = m.sellae.find((r) => r.id === "qa-lead");
  assert.deepEqual([qa?.model, qa?.harness, qa?.routes], ["gpt-6.2-sol", "codex", undefined], "qa-lead's row is plain Sol on Codex, no routes (D-269 s109)");
  assert.equal(readFileSync(join(STUDIO, "bisellium.yml"), "utf8").split("\n").includes("  - { id: qa-lead, collegium: qa, kind: agent, model: gpt-6.2-sol, harness: codex }"), true, "qa-lead's row is exactly the plain Sol row");
  const s = (m as unknown as { spec_seats: { legacy_signer?: string; collegia: Record<string, { signer: string; ui_ruler?: string }> } }).spec_seats;
  assert.deepEqual([s.collegia["design"]?.signer, s.collegia["design"]?.ui_ruler, s.legacy_signer], ["design-architect", "design-lead", "engineering-architect"], "design-architect signs design specs, design-lead rules, the architect signs legacy opera");
  const blocks = checkStudio(STUDIO, new Date(), { repo: REPO_ROOT }).findings.filter((f) => f.level === "block" && !inFlightRed(f));
  assert.deepEqual(blocks, [], "check finds the cut-over roster clean");
});

/** The kept texts the census reads (records, docs/ and the producer's SESSION-HANDOFF are outside it). */
const KEPT = ["studio/leges", "studio/prompts", ".claude/agents", "CLAUDE.md", "AGENTS.md"];

test("W-704-b5 behaviour 5: the kept texts name the canonical seats", () => {
  const prompt = readFileSync(join(STUDIO, "prompts", "ui-input.md"), "utf8");
  assert.equal(prompt.includes("You are the studio's design lead (design-lead, Codex gpt-6-astra), giving your UI input"), true, "the ui input prompt seats design-lead");
  const agents = ["architect", "builder", "clerk", "ladder-runner"].map((a) => readFileSync(join(REPO_ROOT, ".claude", "agents", `${a}.md`), "utf8"));
  assert.equal(agents.some((t) => /--sella (architect|builder|producer)(?![\p{L}\p{M}\p{N}_-])/u.test(t)), false, "no agent file boots an old id");
  // the census: no kept text names an old id (other than a permanent name) as a seat argument or a code span; a lex's
  // amendment-log row is a record and keeps its words
  const old = Object.keys(OLD_IDS).filter((o) => !PERMANENT.includes(o)).join("|");
  const grep = spawnSync("git", ["grep", "-n", "-E", `(--sella (${old})([^-A-Za-z0-9]|$))|\`(${old})(\\.[A-Za-z0-9<>-]+)?\``, "--", ...KEPT], { cwd: REPO_ROOT, encoding: "utf8" });
  assert.ok(grep.status === 0 || grep.status === 1, `git grep runs: ${grep.stderr}`);
  const hits = grep.stdout.split("\n").filter((l) => l !== "" && !/^[^:]+:\d+:\| 20\d\d-/.test(l));
  assert.deepEqual(hits, [], "no kept text names an old seat id");
});

test("W-704-b6 behaviour 6: no kept text or source says code-owned", () => {
  // this row and the kept rename script name the old term to find it, so they are outside the census
  const grep = spawnSync("git", ["grep", "-l", "-E", "code-owned|code_owned|codeOwned|CODE_OWNED", "--", "packages", "apps", "adapters", "scripts", "docs", "studio/leges", "studio/prompts", ".claude", ".github", "CLAUDE.md", "AGENTS.md", ":!docs/design/dossier", ":!packages/cli/src/w704-texts.test.ts", ":!scripts/w704-patron-owned.mjs"], { cwd: REPO_ROOT, encoding: "utf8" });
  assert.ok(grep.status === 0 || grep.status === 1, `git grep runs: ${grep.stderr}`);
  const hits = grep.stdout.split("\n").filter((l) => l !== "");
  assert.deepEqual(hits, [], "no kept text or source says code-owned");
});

/** A scratch git repository holding `files` (path -> text), committed to its index; returns its path. */
function scratchRepo(prefix: string, files: Record<string, string>): string {
  const repo = mkdtempSync(join(tmpdir(), prefix));
  execFileSync("git", ["init", "-q", "-b", "master"], { cwd: repo });
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, rel)), { recursive: true });
    writeFileSync(join(repo, rel), text);
  }
  execFileSync("git", ["add", "-A"], { cwd: repo });
  return repo;
}

const script = (...words: string[]) => spawnSync(words[0]!, words.slice(1), { encoding: "utf8" });

test("W-704-b4 behaviour 4, all or none: the roster script refuses a drifted manifest and writes nothing", () => {
  const repo = scratchRepo("w704-b4-roster-", { "bisellium.yml": "hooks: { default_sella: guest }\ncollegia: []\n" });
  const yml = join(repo, "bisellium.yml");
  const before = readFileSync(yml, "utf8");
  const r = script("python3", join(REPO_ROOT, "scripts", "w704-roster.py"), yml);
  assert.deepEqual(
    [r.status, r.stderr.trim()],
    [2, 'w704-roster: refused: "magister: producer, lex: leges/production.md" occurs 0 times, not once; nothing written'],
    "the roster script refuses a drifted manifest whole",
  );
  assert.equal(readFileSync(yml, "utf8"), before, "the manifest is unchanged");
});

test("W-704-b4 behaviour 4: the roster script writes the committed sella_aliases table line for line", () => {
  const yml = readFileSync(join(REPO_ROOT, "studio", "bisellium.yml"), "utf8").split("\n");
  const start = yml.indexOf("sella_aliases:");
  assert.ok(3 <= start && start <= yml.length - 1, "the manifest has a sella_aliases table, with the three comment lines above it");
  const end = yml.findIndex((l, i) => i > start && /^\S/.test(l));
  assert.ok(end > start, "sella_aliases ends at the next top-level key");
  const roster = readFileSync(join(REPO_ROOT, "scripts", "w704-roster.py"), "utf8").split("\n");
  for (const line of yml.slice(start - 3, end)) assert.ok(roster.includes(line), `w704-roster.py writes ${JSON.stringify(line)}`);
});

test("W-704-b5 behaviour 5, all or none: the texts script refuses a drifted late file and writes no earlier one", () => {
  const clerk = "run: bisellium context --sella producer studio\n";
  const repo = scratchRepo("w704-b5-texts-", { ".claude/agents/clerk.md": clerk, "studio/prompts/ui-input.md": "a drifted prompt\n" });
  const r = script("python3", join(REPO_ROOT, "scripts", "w704-texts.py"), repo);
  assert.deepEqual(
    [r.status, r.stderr.trim()],
    [2, `w704-texts: refused: studio/prompts/ui-input.md: "# UI input prompt: the ui-lead's dispatch" occurs 0 times, not once; nothing written`],
    "the texts script refuses a drifted late file whole",
  );
  assert.equal(readFileSync(join(repo, ".claude", "agents", "clerk.md"), "utf8"), clerk, "no earlier file was written");
});
test("W-704-b6 behaviour 6, all or none: the rename script refuses an unwritable late file and writes no earlier one", () => {
  const early = "// code-owned\n";
  const repo = scratchRepo("w704-b6-rename-", { "packages/a.ts": early, "scripts/z.mjs": "// code-owned\n" });
  chmodSync(join(repo, "scripts", "z.mjs"), 0o444);
  assert.ok(existsSync(join(REPO_ROOT, "scripts", "w704-patron-owned.mjs")), "the rename script is present");
  const r = script(process.execPath, join(REPO_ROOT, "scripts", "w704-patron-owned.mjs"), repo);
  assert.deepEqual([r.status, r.stderr.trim()], [2, "w704-patron-owned: refused: scripts/z.mjs is not readable and writable; nothing written"], "the rename script refuses an unwritable late file whole");
  assert.equal(readFileSync(join(repo, "packages", "a.ts"), "utf8"), early, "no earlier file was written");
});


test("W-704-b4 behaviour 4, one roster: next judges every spec log under the roster that names the spec's seats (the opus worktree's), not the main checkout's", { timeout: 1_800_000 }, () => {
  // main: the old roster, two failed reviews between signatures (the D-061 §4 split), the delta rule on
  const w = srWorld("w704-b4-owner-roster", { edit: (t) => `${t}spec: { delta_review: on }\n` });
  putBrief(w);
  sign(w, 1);
  review(w, 2, "failed");
  sign(w, 3);
  review(w, 4, "failed");
  sign(w, 5);
  landed(w);
  git(w.repo, ["branch", BRANCH]);
  git(w.repo, ["worktree", "add", "-q", w.wt, BRANCH]);
  // the worktree: the new roster, the old ids kept as aliases; the main manifest still names only the old ids
  const yml = join(w.wtStudio, "bisellium.yml");
  writeFileSync(
    yml,
    readFileSync(yml, "utf8")
      .replace("magister: architect }", "magister: design-architect }")
      .replace("{ id: architect, collegium: design", "{ id: design-architect, collegium: design")
      .replace("{ id: spec-reviewer, collegium: qa", "{ id: qa-reviewer-engineering, collegium: qa")
      .replace("spec_reviewer: spec-reviewer", "spec_reviewer: qa-reviewer-engineering")
      .concat("sella_aliases:\n  since: 2026-11-01T00:00:00Z\n  live_until: 2027-02-18T00:00:00Z\n  ids: { architect: design-architect, spec-reviewer: qa-reviewer-engineering }\n"),
  );
  commit(w.wt, "studio: the new roster on opus/W-900");
  handoffAt(w, "wt", T.handoffFresh);
  // a re-signature by the new seat's own id, of the same contract (the brief is unchanged)
  const resigned = wtSpec(w, 6, "design-architect", "passed");
  assert.equal(resigned.status, 0, ran("the worktree verdict accepts the new signer", resigned));
  const o = specNext(w);
  // the spec stands (the signature 6 re-signs signature 5's contract; two failed reviews stand without a third): next orders the
  // producer to commit the signed spec, never a round-7 review
  assert.equal(o.kv.has("role"), false, ran("no reviewer is ordered: the old logs are judged under the roster that names the seats", o));
  assert.equal(o.kv.get("actor"), "producer", ran("the producer commits the signed spec", o));
  assert.match(o.kv.get("why") ?? "", /the signed spec on opus\/W-900 is not committed/, ran("the spec stands, awaiting its commit", o));
  assert.equal(o.kv.get("command"), `bisellium next ${OPUS} --perform --expect spec`, ran("the commit step", o));
});
