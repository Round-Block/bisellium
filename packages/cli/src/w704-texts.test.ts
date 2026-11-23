/**
 * W-704 behaviours 4-6 (studio/briefs/W-704.md): the real roster's cutover to {collegium}-{role} with every old id an alias,
 * ui-lead folded into design-lead on gpt-6-astra, design-lead the design magister and eng-lead/eng-architect permanent
 * names; the kept texts name the canonical seats; and no kept text or source says "code-owned". It reads the real officina
 * and the tracked tree, so it is a test:record file, apart from w704.test.ts's fixture rows. Select a row with
 * --test-name-pattern='^W-704-b<n>\s'. Each behaviour's kept script is also run on a scratch input it must refuse whole (its
 * own test, named for the behaviour): a rejected input writes nothing.
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import * as native from "@bisellium/adapter-native";
import { checkStudio } from "./check.js";
import { BRANCH, OPUS, T, commit, git, handoffAt, landed, putBrief, ran, review, sign, specNext, srWorld, wtSpec } from "./next-world.test.js";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const STUDIO = join(REPO_ROOT, "studio");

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
/** D-262 B: the two permanent names, interchangeable with their seats' ids. */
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
  const now = new Date("2027-06-01T00:00:00Z");
  for (const name of PERMANENT) assert.deepEqual(native.enterSeat(STUDIO, m, name, now), { id: OLD_IDS[name] }, `${name} is a permanent name: live, no notice, no expiry`);
  const lead = m.sellae.find((r) => r.id === "design-lead");
  assert.deepEqual([lead?.model, lead?.harness], ["gpt-6-astra", "codex"], "design-lead runs gpt-6-astra on codex");
  assert.equal(m.collegia.find((c) => c.id === "design")?.magister, "design-lead", "design-lead is the design magister");
  const qa = m.sellae.find((r) => r.id === "qa-lead");
  assert.deepEqual([qa?.model, qa?.harness, qa?.routes], ["claude-opus-5-5", undefined, undefined], "qa-lead's row is master's: no harness, no routes (the Sol switch is a records PR after the merge)");
  assert.equal(readFileSync(join(STUDIO, "bisellium.yml"), "utf8").split("\n").includes("  - { id: qa-lead, collegium: qa, kind: agent, model: claude-opus-5-5 }"), true, "qa-lead's row is byte-equal to master's studio/bisellium.yml:40");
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
