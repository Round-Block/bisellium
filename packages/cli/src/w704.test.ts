/**
 * packages/cli/src/w704.test.ts — W-704 behaviours 1-3 (studio/briefs/W-704.md): an old id's live use follows its
 * declaration (a seat's routes, a permanent name); spec_seats.legacy_signer signs legacy opera and every magister reader
 * reads the seat it means; next and the sweep refuse a production magister that does not resolve. node:test TAP, selected
 * by `--test-name-pattern=^W-704-b<n>\s` (a behaviour's row is every test named for it; each opens on its own pin). Fixtures are in-memory manifests or scratch directories under the OS tmp dir;
 * nothing here reads or writes the real officina. W-730's rows b1-b2 (studio/briefs/W-730.md) close the file, selected by
 * `--test-name-pattern=^W-730-b<n>\s`.
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import * as native from "@bisellium/adapter-native";
import { briefAdmissionProblems } from "@bisellium/commands/lifecycle.js";
import * as seats from "@bisellium/commands/spec-seats.js";
import { talkOnce } from "@bisellium/commands/talk.js";
import * as verdict from "@bisellium/commands/verdict.js";
import type { HarnessProfile } from "@bisellium/shim";
import * as branch from "./branch.js";
import { checkStudio } from "./check.js";
import { buildContext } from "@bisellium/commands/context.js";
import * as opusModel from "@bisellium/commands/opus-model.js";
import * as nextMod from "./next.js";
import { routeRefusal } from "./fix-route.js";
import { deriveNext, gather, readSpecReviewer } from "./next.js";
import { readOpusVerdicts } from "./retro.js";
import { checkBriefStale } from "./rules/brief-stale.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const MAIN = join(HERE, "main.ts");
const REPO_ROOT = join(HERE, "..", "..", "..");
const NOW = new Date("2026-11-23T00:00:00Z");

test("W-704-b1 behaviour 1: a seat's declaration decides its live use and its records: routes, a permanent name, the models it records", () => {
  const m = {
    sellae: [
      { id: "engineering-builder", collegium: "engineering", kind: "agent", model: "claude-sonnet-5", routes: [{ model: "gpt-5.6-sol", harness: "codex" }] },
      { id: "engineering-lead", collegium: "engineering", kind: "agent", model: "claude-opus-5-5" },
      { id: "design-builder", collegium: "design", kind: "agent", model: "claude-sonnet-5" },
    ],
    sella_aliases: {
      since: "2026-11-22T00:00:00Z",
      live_until: "2027-02-20T00:00:00Z",
      ids: {
        "builder-codex": { to: "engineering-builder", model: "gpt-5.6-sol", harness: "codex" },
        "builder-terra": { to: "design-builder", model: "gpt-5.6-terra", harness: "codex" },
        builder: "engineering-builder",
      },
    },
  };
  // D-262 B: the permanent name's own table (a table master cannot read, so the routing rows above stay apart from it)
  const mp = { ...m, sella_aliases: { ...m.sella_aliases, ids: { ...m.sella_aliases.ids, "eng-lead": { to: "engineering-lead", permanent: true } } } };
  const resolved = native.resolveSeat(m, "builder-codex.W-001");
  assert.ok(resolved !== undefined, "builder-codex resolves");
  const live = native.aliasLiveUse(m, resolved, NOW);
  assert.equal(live !== undefined && "notice" in live, true, "an old id whose routing the seat declares is live");
  assert.deepEqual(native.seatRoute(m, resolved), { model: "gpt-5.6-sol", harness: "codex" }, "a dispatch of the old id runs its declared route");
  assert.deepEqual(native.seatRoute(m, native.resolveSeat(m, "engineering-builder.W-001")!), { model: "claude-sonnet-5", harness: "claude-code" }, "a dispatch of the seat runs its own row");
  const terra = native.aliasLiveUse(m, native.resolveSeat(m, "builder-terra.W-001")!, NOW);
  assert.equal(terra !== undefined && "error" in terra, true, "an old id whose routing the seat does not declare is refused");
  const after = new Date("2027-03-01T00:00:00Z");
  assert.equal(native.aliasLiveUse(mp, native.resolveSeat(mp, "eng-lead")!, after), undefined, "a permanent name is live with no notice past live_until");
  const plain = native.aliasLiveUse(mp, native.resolveSeat(mp, "builder")!, after);
  assert.equal(plain !== undefined && "error" in plain, true, "a plain old id is read-only past live_until");
  assert.deepEqual(
    native.routesProblems([{ id: "x", routes: [{ harness: "codex" }] }, { id: "y", routes: "codex" }, { id: "z", model: "n", routes: [{ model: "m", harness: "codex" }, { model: "m", harness: "codex" }] }]),
    ["sellae[0].routes[0] must be { model, harness? } with non-empty strings", "sellae[1].routes must be a list of { model, harness? }", "sellae[2].routes[1] repeats harness codex: a seat runs one model per harness (its row's own pair or one route)"],
    "a malformed routes list is refused, every problem named",
  );
  assert.equal(native.modelRefusal(m, "builder-codex.W-001", "gpt-5.6-sol"), undefined, "a model the seat declares as a route is recorded");
  assert.equal(
    native.modelRefusal(m, "engineering-builder.W-001", "gpt-6-astra"),
    '--model gpt-6-astra is not a model sella "engineering-builder" declares (claude-sonnet-5, gpt-5.6-sol): name its row\'s model or one of its routes, or declare the route in bisellium.yml',
    "a model the seat does not declare is refused by name",
  );
  // the verb refuses it before any read or write (verdict here; review reads the same modelRefusal)
  const dir = mkdtempSync(join(tmpdir(), "w704-b1-"));
  const studio = join(dir, "studio");
  execFileSync("git", ["init", "-q", "-b", "master"], { cwd: dir });
  execFileSync(process.execPath, ["--import", "tsx", MAIN, "init", studio, "--now", "2026-11-22T00:00:00Z"], { cwd: HERE });
  const yml = join(studio, "bisellium.yml");
  writeFileSync(yml, readFileSync(yml, "utf8").replace("probationes:", "  - { id: qa-lead, collegium: production, kind: agent, model: gpt-5.6-sol, harness: codex, routes: [{ model: claude-opus-5-5, harness: claude-code }] }\nprobationes:"));
  execFileSync(process.execPath, ["--import", "tsx", MAIN, "new", "--kind", "feature", "--collegium", "production", "--title", "t", studio], { cwd: HERE });
  const v = spawnSync(process.execPath, ["--import", "tsx", MAIN, "verdict", "W-001", "--round", "1", "--sella", "qa-lead", "--outcome", "passed", "--model", "gpt-6-astra", "--studio", studio], { cwd: HERE, encoding: "utf8" });
  assert.deepEqual([v.status, v.stderr.trim()], [2, 'W-001: verdict --model gpt-6-astra is not a model sella "qa-lead" declares (gpt-5.6-sol, claude-opus-5-5): name its row\'s model or one of its routes, or declare the route in bisellium.yml'], "verdict refuses a model the recording seat does not declare");
  const bad = native.readSellaAliases({ sellae: m.sellae, sella_aliases: { since: "2026-11-22T00:00:00Z", ids: { "eng-lead": { to: "engineering-lead", permanent: "yes" } } } });
  assert.equal("error" in bad, true, "a permanent flag that is not true refuses the table");
});

test("W-704-b2 behaviour 2: a legacy opus is signed by spec_seats.legacy_signer, and each magister reader reads the seat it means", () => {
  const manifest = {
    bisellium: 1,
    studio: "w704",
    collegia: [{ id: "design", name: "Design", magister: "design-lead" }, { id: "engineering", name: "Engineering", magister: "engineering-lead" }],
    sellae: [
      { id: "design-lead", collegium: "design", kind: "agent", model: "gpt-6-astra", harness: "codex" },
      { id: "design-architect", collegium: "design", kind: "agent", model: "gpt-6.2-sol", harness: "codex" },
      { id: "engineering-architect", collegium: "engineering", kind: "agent", model: "claude-opus-5-5" },
      { id: "engineering-lead", collegium: "engineering", kind: "agent", model: "claude-opus-5-5" },
      { id: "qa-reviewer-engineering", collegium: "qa", kind: "agent", model: "gpt-6.2-sol", harness: "codex" },
      { id: "qa-reviewer-design", collegium: "qa", kind: "agent", model: "claude-opus-5-5" },
    ],
    probationes: [],
    spec_reviewer: "qa-reviewer-engineering",
    spec_seats: {
      since: "2026-11-01T00:00:00Z",
      legacy_signer: "engineering-architect",
      collegia: {
        engineering: { signer: "engineering-architect", reviewer: "qa-reviewer-engineering" },
        design: { signer: "design-architect", reviewer: "qa-reviewer-design", ui_ruler: "design-lead" },
      },
    },
  };
  const rec = { id: "W-169", collegium: "engineering", kind: "feature", state: "greenlit" };
  // its first spec log is older than since: a legacy opus (D-150 B)
  const log = "# opus: W-169\n# phase: spec\n# round: 1\n# sella: engineering-architect\n# outcome: passed\n# at: 2026-10-01T00:00:00.000Z\n\nbody\n";
  const src = { read: (rel: string) => (rel === "ci/W-169-spec-1.log" ? log : undefined), list: (dir: string) => (dir === "ci" ? ["W-169-spec-1.log"] : []) };
  const r = readSpecReviewer(manifest as never, rec, { id: "W-169", src: src as never });
  assert.equal("signer" in r ? r.signer : r.error, "engineering-architect", "a legacy opus is signed by the legacy signer");
  const ordered = verdict.readDesignMagister(manifest);
  assert.equal("magister" in ordered ? ordered.magister : ordered.error, "engineering-architect", "verdict orders the legacy signer for a legacy opus");
  assert.equal(seats.uiRulingSeat(manifest), "design-lead", "the design lead holds the delegated UI rulings");
  const ghost = seats.readSpecSeats({ ...manifest, spec_seats: { ...manifest.spec_seats, legacy_signer: "ghost" } }, "W-169", rec, src);
  assert.equal("error" in ghost ? ghost.error : JSON.stringify(ghost), "bisellium.yml#spec_seats: legacy_signer: ghost is not a declared seat", "a legacy signer that is no declared seat refuses the setting");
  // brief.stale reads the signature of the seat that signs the opus's spec, the legacy signer here
  const root = mkdtempSync(join(tmpdir(), "w704-b2-"));
  mkdirSync(join(root, "opera"));
  mkdirSync(join(root, "ci"));
  writeFileSync(join(root, "ci", "W-169-spec-1.log"), log);
  writeFileSync(
    join(root, "opera", "W-169.md"),
    '---\nid: "W-169"\ntitle: "new title"\nkind: "feature"\ncollegium: "engineering"\nstate: greenlit\namendments:\n  - { at: 2026-10-02T00:00:00.000Z, sella: producer, field: title, reason: r, superseded: "old title" }\n---\nbody\n',
  );
  const stale = checkBriefStale(root, { now: NOW, manifest } as never).map((f) => f.where);
  assert.deepEqual(stale, ["opera/W-169.md"], "brief.stale reads the legacy signer's signature");
});

test("W-704-b3 behaviour 3: next and the sweep refuse a production magister that does not resolve", () => {
  const repo = mkdtempSync(join(tmpdir(), "w704-b3-"));
  const run = (cmd: string, args: string[], cwd = repo): string => execFileSync(cmd, args, { cwd, encoding: "utf8" });
  run("git", ["init", "-q", "-b", "master"]);
  run(process.execPath, ["--import", "tsx", MAIN, "init", join(repo, "studio"), "--now", "2026-11-22T00:00:00Z"], HERE);
  run(process.execPath, ["--import", "tsx", MAIN, "new", "--kind", "feature", "--collegium", "production", "--title", "t", join(repo, "studio")], HERE);
  const yml = join(repo, "studio", "bisellium.yml");
  writeFileSync(yml, readFileSync(yml, "utf8").replace("magister: producer", "magister: ghost"));
  run("git", ["add", "-A"]);
  run("git", ["-c", "user.name=w704", "-c", "user.email=w704@invalid", "commit", "-qm", "fixture"]);
  const d = deriveNext(gather(repo, join(repo, "studio"), "W-001"));
  assert.equal(d.status, "held", "next refuses an undeclared production magister");
  assert.equal(d.why, 'bisellium.yml: the production collegium\'s magister "ghost" is not a declared sella (a row or a sella_aliases id); next names no step for it', "next names the production magister it cannot resolve");
  const sweep = spawnSync(process.execPath, [join(REPO_ROOT, "scripts", "sweep-traditio-stage.mjs"), "--studio", join(repo, "studio"), "--repo", REPO_ROOT], { encoding: "utf8" });
  assert.deepEqual([sweep.status, sweep.stderr.trim()], [2, 'sweep-traditio-stage: bisellium.yml: the production collegium\'s magister "ghost" is not a declared sella (a row or a sella_aliases id)'], "the sweep refuses an undeclared production magister before any write");
  assert.equal(existsSync(join(repo, "studio", "opera", "W-001.md")), true, "the fixture opus is still there");
});

/** A scratch officina from `init`, its manifest edited by `edit`; returns the studio path. */
function scratchStudio(prefix: string, edit: (yml: string) => string): { repo: string; studio: string } {
  const repo = mkdtempSync(join(tmpdir(), prefix));
  const studio = join(repo, "studio");
  execFileSync("git", ["init", "-q", "-b", "master"], { cwd: repo });
  execFileSync(process.execPath, ["--import", "tsx", MAIN, "init", studio, "--now", "2026-11-22T00:00:00Z"], { cwd: HERE });
  const yml = join(studio, "bisellium.yml");
  writeFileSync(yml, edit(readFileSync(yml, "utf8")));
  return { repo, studio };
}

const QA_ROW = "  - { id: qa-lead, collegium: production, kind: agent, model: gpt-5.6-sol, harness: codex, routes: [{ model: claude-opus-5-5, harness: claude-code }] }\n";

test("W-704-b1 behaviour 1, one model per harness: a seat's routes name each harness once, its row's own included", () => {
  const { studio } = scratchStudio("w704-b1-harness-", (y) => y.replace("probationes:", `${QA_ROW.replace("harness: claude-code }]", "harness: claude-code }, { model: claude-sonnet-5 }]")}probationes:`));
  const refused = ((): string | undefined => {
    try {
      native.readManifest(studio);
      return undefined;
    } catch (e) {
      return (e as Error).message;
    }
  })();
  const why = "sellae[1].routes[1] repeats harness claude-code: a seat runs one model per harness (its row's own pair or one route)";
  assert.equal(refused, `bisellium.yml#sellae routes are refused: ${why}`, "a harness occurs once per seat, its row's own included");
  const own = native.routesProblems([{ id: "b", model: "claude-sonnet-5", routes: [{ model: "claude-opus-5-5" }] }]);
  assert.deepEqual(own, ["sellae[0].routes[0] repeats harness claude-code: a seat runs one model per harness (its row's own pair or one route)"], "a route on the row's own harness is refused");
  const found = checkStudio(studio, NOW).findings.filter((f) => f.rule === "manifest.shape" && f.message === why).length;
  assert.equal(found, 1, "check blocks the repeated harness");
});

test("W-704-b1 behaviour 1, talk: an explicit harness selects one whole declared pair, or refuses before dispatch", async () => {
  const { studio } = scratchStudio("w704-b1-talk-", (y) => `${y.replace("probationes:", `${QA_ROW}probationes:`)}sella_aliases:\n  since: 2026-11-22T00:00:00Z\n  ids:\n    censor: { to: qa-lead, model: claude-opus-5-5, harness: claude-code }\n`);
  const calls: [string, string | undefined][] = [];
  const stub = (id: string): HarnessProfile => ({
    id,
    tier: 1,
    available: async () => true,
    start: async (o) => (calls.push([id, o.model]), { sessionId: `s-${id}`, reply: "ok", exitCode: 0 }),
    resume: async (o) => (calls.push([id, o.model]), { sessionId: o.sessionId, reply: "ok", exitCode: 0 }),
  });
  const harnesses = { "claude-code": stub("claude-code"), codex: stub("codex") };
  const talk = (sella: string, harness?: string): Promise<string | undefined> =>
    talkOnce({ studio, sella, message: "w704 route probe", now: NOW, harnesses, ...(harness === undefined ? {} : { harness }) }).then(
      () => undefined,
      (e: Error) => e.message,
    );
  assert.equal(
    await talk("censor", "codex"),
    'censor: talk --harness codex conflicts with the route "censor" names (claude-opus-5-5 on claude-code): name "qa-lead" with --harness codex, or drop --harness',
    "an explicit harness that conflicts with the old id's route exits before dispatch",
  );
  assert.deepEqual(calls, [], "nothing was dispatched");
  assert.equal(await talk("qa-lead", "claude-code"), undefined, "the seat with --harness claude-code talks");
  assert.equal(await talk("censor"), undefined, "the old id talks on its route");
  assert.equal(await talk("censor", "claude-code"), undefined, "the old id with its route's own harness talks");
  assert.equal(await talk("qa-lead"), undefined, "the seat talks on its row");
  assert.deepEqual(
    calls,
    [["claude-code", "claude-opus-5-5"], ["claude-code", "claude-opus-5-5"], ["claude-code", "claude-opus-5-5"], ["codex", "gpt-5.6-sol"]],
    "each dispatch runs one whole declared pair",
  );
});

test("W-704-b2 behaviour 2, no fallback: a bad legacy signer refuses every reader before it reads a seat", () => {
  const { repo, studio } = scratchStudio(
    "w704-b2-ghost-",
    (y) => `${y.replace("collegia:\n", "collegia:\n  - { id: design, name: Design, magister: design-lead }\n").replace("probationes:", "  - { id: design-lead, collegium: design, kind: agent, model: gpt-6-astra, harness: codex }\nprobationes:")}spec_seats:\n  since: 2026-11-01T00:00:00Z\n  legacy_signer: ghost\n  collegia: {}\n`,
  );
  execFileSync(process.execPath, ["--import", "tsx", MAIN, "new", "--kind", "feature", "--collegium", "production", "--title", "t", studio], { cwd: HERE });
  execFileSync("git", ["add", "-A"], { cwd: repo });
  execFileSync("git", ["-c", "user.name=w704", "-c", "user.email=w704@invalid", "commit", "-qm", "fixture"], { cwd: repo });
  const why = "bisellium.yml#spec_seats: legacy_signer: ghost is not a declared seat";
  const manifest = native.readManifest(studio);
  const admission = briefAdmissionProblems(studio, manifest, "W-001", "# W-001\n", 6).filter((p) => p.includes("legacy_signer"));
  assert.deepEqual(admission, [why], "the brief admission refuses a bad legacy signer");
  const stale = checkBriefStale(studio, { now: NOW, manifest } as never).map((f) => [f.rule, f.level, f.where, f.message]);
  assert.deepEqual(stale, [["brief.stale", "block", "bisellium.yml#spec_seats", why]], "brief.stale blocks on a bad legacy signer");
  const d = deriveNext(gather(repo, studio, "W-001"));
  assert.deepEqual([d.status, d.why], ["held", why], "next holds on a bad legacy signer");
  const ordered = verdict.readDesignMagister(manifest);
  assert.equal("error" in ordered ? ordered.error : ordered.magister, why, "verdict refuses a bad legacy signer");
  const retro = readOpusVerdicts(studio, "W-001");
  assert.equal("error" in retro ? retro.error : "read", why, "retro refuses a bad legacy signer");
});

test("W-704-b2 behaviour 2, fail closed: brief.stale blocks an open opus whose spec seats readSpecSeats refuses", () => {
  const manifest = {
    bisellium: 1,
    studio: "w704",
    collegia: [{ id: "design", name: "Design", magister: "design-lead" }, { id: "ops", name: "Ops", magister: "ops-lead" }],
    sellae: [
      { id: "design-lead", collegium: "design", kind: "agent", model: "gpt-6-astra", harness: "codex" },
      { id: "engineering-architect", collegium: "engineering", kind: "agent", model: "claude-opus-5-5" },
      { id: "ops-lead", collegium: "ops", kind: "agent", model: "claude-opus-5-5" },
    ],
    probationes: [],
    spec_seats: { since: "2026-11-01T00:00:00Z", legacy_signer: "engineering-architect", collegia: {} },
  };
  // an open ops opus started under spec_seats (no spec log before since), and collegia declares no seats for ops
  const root = mkdtempSync(join(tmpdir(), "w704-b2-seats-"));
  mkdirSync(join(root, "opera"));
  mkdirSync(join(root, "ci"));
  writeFileSync(join(root, "opera", "W-170.md"), '---\nid: "W-170"\ntitle: "t"\nkind: "feature"\ncollegium: "ops"\nstate: greenlit\n---\nbody\n');
  const stale = checkBriefStale(root, { now: NOW, manifest } as never).map((f) => [f.rule, f.level, f.where, f.message]);
  const why = "bisellium.yml#spec_seats: collegia declares no seats for ops";
  assert.deepEqual(stale, [["brief.stale", "block", "opera/W-170.md", why]], "brief.stale blocks an opus whose spec seats are refused");
});

/** A stale-traditio opus record (state done, its handoff still building): the sweep's input. */
function staleOpus(studio: string, id: string): void {
  writeFileSync(
    join(studio, "opera", `${id}.md`),
    `---\nid: "${id}"\ntitle: "t"\nkind: "feature"\ncollegium: "production"\nstate: done\ntraditio:\n  sella: producer\n  stage: building\n  next: build\n  blocked_on: none\n  at: 2026-11-20T00:00:00.000Z\n---\nbody\n`,
  );
}

const sweepRun = (studio: string) => spawnSync(process.execPath, [join(REPO_ROOT, "scripts", "sweep-traditio-stage.mjs"), "--studio", studio, "--repo", REPO_ROOT], { encoding: "utf8" });

test("W-704-b3 behaviour 3, one resolution: the sweep refuses the production magister next refuses, before any handoff", () => {
  const { studio } = scratchStudio("w704-b3-alias-", (y) => `${y.replace("magister: producer", "magister: prod-lead")}sella_aliases:\n  since: 2026-11-22T00:00:00Z\n  ids:\n    prod-lead: production-leed\n`);
  staleOpus(studio, "W-001");
  const before = readFileSync(join(studio, "opera", "W-001.md"), "utf8");
  const sweep = sweepRun(studio);
  assert.deepEqual(
    [sweep.status, sweep.stderr.trim()],
    [2, 'sweep-traditio-stage: bisellium.yml#sella_aliases is refused: alias "prod-lead" must name a live declared sella, not "production-leed"'],
    "the sweep refuses a production magister next cannot resolve, before any handoff",
  );
  assert.equal(readFileSync(join(studio, "opera", "W-001.md"), "utf8"), before, "no record was written");
});

test("W-704-b3 behaviour 3, a failed handoff: the sweep exits 2 and sweeps no further", () => {
  const { studio } = scratchStudio("w704-b3-handoff-", (y) => y.replace("{ id: producer, collegium: production, kind: agent }", "{ id: producer, collegium: production, kind: agent, retired: true }"));
  staleOpus(studio, "W-001");
  staleOpus(studio, "W-002");
  const second = readFileSync(join(studio, "opera", "W-002.md"), "utf8");
  const sweep = sweepRun(studio);
  const last = sweep.stderr.trim().split("\n").at(-1);
  assert.deepEqual([sweep.status, last], [2, "sweep-traditio-stage: handoff W-001 exited 2; W-002 not swept"], "the sweep returns 2 on a failed handoff, before the next opus");
  assert.equal(readFileSync(join(studio, "opera", "W-002.md"), "utf8"), second, "the next opus was not swept");
});

test("W-704-b3 behaviour 3, fix-route: a route is refused while the production magister does not resolve", () => {
  const home = mkdtempSync(join(tmpdir(), "w704-b3-home-"));
  mkdirSync(join(home, ".bisellium-evidence", "meet"), { recursive: true });
  const route = join(home, ".bisellium-evidence", "meet", "ops-lead.route.md");
  writeFileSync(route, "opus: W-001\nphase: review\nround: 1\ncause: ci\nthe runner lacks its cache\n");
  const studio = mkdtempSync(join(tmpdir(), "w704-b3-studio-"));
  writeFileSync(
    join(studio, "bisellium.yml"),
    "bisellium: 1\nstudio: studio\npatron: patron\ncollegia:\n  - { id: production, name: Production, magister: ghost }\n  - { id: ops, name: Ops, magister: ops-lead }\nsellae:\n  - { id: producer, collegium: production, kind: agent }\n  - { id: ops-lead, collegium: ops, kind: agent, model: claude-opus-5-5 }\nprobationes: []\nspec_seats:\n  since: 2026-11-01T00:00:00Z\n  collegia:\n    ops: { signer: ops-lead, reviewer: ops-lead }\n",
  );
  const prompt = `Opus: W-001\nRoute: ${route}\nthe runner lacks its cache\n`;
  const why = routeRefusal(prompt, "W-001", [{ phase: "review", round: 1 }], "production", studio, home);
  assert.equal(why?.includes('the production collegium\'s magister "ghost" is not a declared sella') ?? false, true, "fix-route refuses a route while the production magister does not resolve");
});

test("W-704-b1 behaviour 1, sweep S8: merge and the source excludes refuse a present manifest readManifest refuses", () => {
  const why = "sellae[1].routes[1] repeats harness claude-code: a seat runs one model per harness (its row's own pair or one route)";
  const { repo, studio } = scratchStudio("w704-b1-s8-", (y) => y.replace("probationes:", `${QA_ROW.replace("harness: claude-code }]", "harness: claude-code }, { model: claude-sonnet-5 }]")}probationes:`));
  assert.equal(typeof branch.sourceExcludeDirs, "function", "branch.ts exports sourceExcludeDirs");
  assert.equal(typeof branch.mergeOpusBranch, "function", "branch.ts exports mergeOpusBranch");
  const merged = branch.mergeOpusBranch(repo, "W-001", studio);
  assert.equal(merged.ok === false ? merged.error : "merged", `bisellium.yml#sellae routes are refused: ${why}`, "merge refuses a present manifest readManifest refuses, naming the refusal");
  const excludes = ((): string => {
    try {
      return `returned ${JSON.stringify(branch.sourceExcludeDirs(repo, studio, "master"))}`;
    } catch (e) {
      return (e as Error).message;
    }
  })();
  assert.equal(excludes, `bisellium.yml#sellae routes are refused: ${why}`, "the source excludes refuse a present manifest readManifest refuses");
  // review r1 finding 1: a malformed manifest committed on the branch, the checkout's manifest valid
  const onBranch = scratchStudio("w704-b1-s8-branch-", (y) => y);
  const gitIn = (args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { cwd: onBranch.repo, stdio: "pipe" });
  gitIn(["add", "-A"]);
  gitIn(["commit", "-q", "-m", "base"]);
  gitIn(["checkout", "-q", "-b", "opus/W-001"]);
  const ymlPath = join(onBranch.studio, "bisellium.yml");
  const validYml = readFileSync(ymlPath, "utf8");
  writeFileSync(ymlPath, validYml.replace("probationes:", `${QA_ROW.replace("harness: claude-code }]", "harness: claude-code }, { model: claude-sonnet-5 }]")}probationes:`));
  gitIn(["commit", "-q", "-am", "malformed manifest on the branch"]);
  gitIn(["checkout", "-q", "master"]);
  const branchRead = ((): string => {
    try {
      return `returned ${JSON.stringify(branch.sourceExcludeDirs(onBranch.repo, onBranch.studio, "opus/W-001"))}`;
    } catch (e) {
      return (e as Error).message;
    }
  })();
  assert.equal(branchRead, `bisellium.yml#sellae routes are refused: ${why}`, "the source excludes refuse a manifest committed on the branch that readManifest refuses, the checkout's being valid");
  // an absent manifest keeps master's fallback (a bare studio dir with only opera/)
  const bare = mkdtempSync(join(tmpdir(), "w704-b1-s8-bare-"));
  execFileSync("git", ["init", "-q", "-b", "master"], { cwd: bare });
  mkdirSync(join(bare, "studio", "opera"), { recursive: true });
  const absent = branch.mergeOpusBranch(bare, "W-001", join(bare, "studio"));
  assert.equal(absent.ok === false ? absent.error : "merged", "branch opus/W-001 does not exist", "an absent manifest keeps the fast-forward fallback");
  assert.deepEqual(branch.sourceExcludeDirs(bare, join(bare, "studio"), "master"), ["studio", ".bisellium"], "an absent manifest keeps the always-excluded set");
});

const DESIGN_ROW = "  - { id: design-lead, collegium: design, kind: agent, model: gpt-6-astra, harness: codex }\n";
const DESIGN_COLLEGIUM = "  - { id: design, name: Design, magister: design-lead }\n";
const GHOST_SPEC_SEATS = "spec_seats:\n  since: 2026-11-01T00:00:00Z\n  legacy_signer: ghost\n  collegia: {}\n";
const GHOST_WHY = "bisellium.yml#spec_seats: legacy_signer: ghost is not a declared seat";
const TWICE_WHY = "bisellium.yml#collegia declares the design collegium 2 times; exactly one row names the magister";

/** A scratch officina with a design collegium (`collegia` lists its rows) and one committed opus W-001. */
function designOfficina(prefix: string, collegia: string, tail: string): { repo: string; studio: string } {
  const made = scratchStudio(prefix, (y) => `${y.replace("collegia:\n", `collegia:\n${collegia}`).replace("probationes:", `${DESIGN_ROW}probationes:`)}${tail}`);
  execFileSync(process.execPath, ["--import", "tsx", MAIN, "new", "--kind", "feature", "--collegium", "production", "--title", "t", made.studio], { cwd: HERE });
  execFileSync("git", ["add", "-A"], { cwd: made.repo });
  execFileSync("git", ["-c", "user.name=w704", "-c", "user.email=w704@invalid", "commit", "-qm", "fixture"], { cwd: made.repo });
  return made;
}

test("W-704-b2 behaviour 2, sweep S1: gather refuses a bad legacy signer before it assigns Facts.design", () => {
  const { repo, studio } = designOfficina("w704-b2-s1-", DESIGN_COLLEGIUM, GHOST_SPEC_SEATS);
  const f = gather(repo, studio, "W-001");
  assert.equal(f.design, "", "gather assigns no Facts.design while the legacy signer is refused (never the design magister)");
  assert.equal(f.designError, GHOST_WHY, "gather names the refusal");
  assert.equal(typeof nextMod.redSella, "function", "next exports the seat the reds perform records under");
  assert.deepEqual(nextMod.redSella(f), { error: GHOST_WHY }, "the reds perform records no red under the design magister");
});

test("W-704-b2 behaviour 2, sweep S5: next refuses duplicate design collegium rows with no spec_reviewer set", () => {
  const { repo, studio } = designOfficina("w704-b2-s5-", `${DESIGN_COLLEGIUM}  - { id: design, name: Design again, magister: design-lead }\n`, "");
  const rec = { id: "W-001", collegium: "production", kind: "feature", state: "greenlit" };
  const r = readSpecReviewer(native.readManifest(studio), rec);
  assert.equal("error" in r ? r.error : r.signer, TWICE_WHY, "readSpecReviewer refuses duplicate design rows");
  const f = gather(repo, studio, "W-001");
  assert.equal(f.design, "", "gather's design default is no first-of-duplicates row");
  const d = deriveNext(f);
  assert.deepEqual([d.status, d.why], ["held", TWICE_WHY], "next holds on duplicate design rows");
});

test("W-704-b2 behaviour 2, sweep S6: brief.stale blocks duplicate design collegium rows", () => {
  const manifest = {
    bisellium: 1,
    studio: "w704",
    collegia: [{ id: "design", name: "Design", magister: "design-lead" }, { id: "design", name: "Design again", magister: "design-lead" }],
    sellae: [{ id: "design-lead", collegium: "design", kind: "agent", model: "gpt-6-astra", harness: "codex" }],
    probationes: [],
  };
  const root = mkdtempSync(join(tmpdir(), "w704-b2-s6-"));
  mkdirSync(join(root, "opera"));
  const found = checkBriefStale(root, { now: NOW, manifest } as never).map((f) => [f.rule, f.level, f.where, f.message]);
  assert.deepEqual(found, [["brief.stale", "block", "bisellium.yml#collegia", TWICE_WHY]], "brief.stale blocks duplicate design collegium rows");
});

test("W-704-b2 behaviour 2, sweep S9: censorSella refuses duplicate qa rows and next names no built-in qa-lead", () => {
  assert.equal(typeof opusModel.censorRefusal, "function", "opus-model exports censorRefusal");
  assert.equal(typeof nextMod.reviewCensor, "function", "next exports reviewCensor");
  const twice = { collegia: [{ id: "qa", name: "QA", magister: "qa-lead" }, { id: "qa", name: "QA again", magister: "qa-other" }] };
  assert.equal(opusModel.censorSella(twice as never), undefined, "duplicate qa rows name no censor");
  const why = "bisellium.yml#collegia declares the qa collegium 2 times; exactly one row names the censor";
  assert.equal(opusModel.censorRefusal(twice as never), why, "censorRefusal names the duplicate rows");
  assert.deepEqual(nextMod.reviewCensor(twice as never), { error: `${why}; next names no review step for it` }, "next names no review step on duplicate qa rows");
  const none = { collegia: [{ id: "production", name: "Production", magister: "producer" }] };
  assert.deepEqual(nextMod.reviewCensor(none as never), { error: "bisellium.yml#collegia: the qa collegium declares no magister (the censor); next names no review step for it" }, "next names no built-in qa-lead");
  assert.deepEqual(nextMod.reviewCensor({ collegia: [{ id: "qa", name: "QA", magister: "qa-lead" }] } as never), { censor: "qa-lead" }, "one qa magister is the censor");
});

test("W-704-b2 behaviour 2, sweep S10: the context bundle refuses duplicate collegium rows", () => {
  const { studio } = scratchStudio("w704-b2-s10-", (y) => y.replace("collegia:\n", "collegia:\n  - { id: production, name: Production again, magister: producer }\n"));
  const bundle = buildContext(studio, "producer", { now: NOW });
  assert.deepEqual(
    [bundle.text, bundle.truncated, bundle.notice],
    ["", ["not a studio"], "bisellium.yml#collegia declares the production collegium 2 times; exactly one row names the lex a seat boots with"],
    "the context bundle refuses duplicate collegium rows, naming them",
  );
});

const PRODUCTION_TWICE_WHY = "bisellium.yml#collegia declares the production collegium 2 times; exactly one row names the magister";

test("W-704-b3 behaviour 3, sweep S2: productionMagister refuses a malformed manifest before next, the sweep or fix-route acts", () => {
  assert.equal(typeof native.productionMagister, "function", "the adapter exports productionMagister");
  const sellae = [{ id: "producer", collegium: "production", kind: "agent" }];
  const row = { id: "production", name: "Production", magister: "producer" };
  const forms: [string, unknown, string][] = [
    ["a scalar manifest", 5, "bisellium.yml: the manifest is not a mapping"],
    ["a collegia that is no list", { collegia: "production", sellae }, "bisellium.yml#collegia is not a list"],
    ["two production rows", { collegia: [row, { ...row, name: "Production again" }], sellae }, PRODUCTION_TWICE_WHY],
    ["a magister that resolves through no row or alias", { collegia: [{ ...row, magister: "ghost" }], sellae }, 'bisellium.yml: the production collegium\'s magister "ghost" is not a declared sella (a row or a sella_aliases id)'],
  ];
  for (const [name, form, why] of forms) {
    assert.deepEqual(native.productionMagister(form as never), { error: why }, `productionMagister refuses ${name}, naming it`);
    assert.deepEqual(nextMod.productionMagister(form as never), { error: `${why}; next names no step for it` }, `next names no step for ${name}`);
  }
  assert.deepEqual(native.productionMagister({ collegia: [{ id: "ops", name: "Ops", magister: "ops-lead" }], sellae }), { id: "producer" }, "zero production rows keep the built-in producer");
  // through gather: two production rows hold next before any rung is named
  const { repo, studio } = scratchStudio("w704-b3-s2-", (y) => y.replace("collegia:\n", "collegia:\n  - { id: production, name: Production again, magister: producer }\n"));
  execFileSync(process.execPath, ["--import", "tsx", MAIN, "new", "--kind", "feature", "--collegium", "production", "--title", "t", studio], { cwd: HERE });
  execFileSync("git", ["add", "-A"], { cwd: repo });
  execFileSync("git", ["-c", "user.name=w704", "-c", "user.email=w704@invalid", "commit", "-qm", "fixture"], { cwd: repo });
  const d = deriveNext(gather(repo, studio, "W-001"));
  assert.deepEqual([d.status, d.why], ["held", `${PRODUCTION_TWICE_WHY}; next names no step for it`], "next holds on two production rows");
});

test("W-704-b3 behaviour 3, sweep S3: the sweep refuses a manifest productionMagister refuses, and an opus record that does not parse, before any handoff", () => {
  const forms: [string, (y: string) => string, string][] = [
    ["a scalar manifest", () => "5\n", SWEEP_SCALAR],
    ["a collegia that is no list", (y) => y.replace(/^collegia:\n(?: {2}- .*\n)+/m, "collegia: production\n"), SWEEP_NOLIST],
    ["two production rows", (y) => y.replace("collegia:\n", "collegia:\n  - { id: production, name: Production again, magister: producer }\n"), PRODUCTION_TWICE_WHY],
  ];
  for (const [name, edit, why] of forms) {
    const { studio } = scratchStudio("w704-b3-s3-", edit);
    staleOpus(studio, "W-001");
    const before = readFileSync(join(studio, "opera", "W-001.md"), "utf8");
    const sweep = sweepRun(studio);
    assert.deepEqual([sweep.status, sweep.stderr.trim()], [2, `sweep-traditio-stage: ${why}`], `the sweep refuses ${name} before any handoff`);
    assert.equal(readFileSync(join(studio, "opera", "W-001.md"), "utf8"), before, `no record was written for ${name}`);
  }
  const { studio } = scratchStudio("w704-b3-s3-opus-", (y) => y);
  staleOpus(studio, "W-001");
  writeFileSync(join(studio, "opera", "W-002.md"), '---\nid: "W-002"\ntitle: [unterminated\n---\nbody\n');
  const before = readFileSync(join(studio, "opera", "W-001.md"), "utf8");
  const sweep = sweepRun(studio);
  assert.equal(sweep.status, 2, "the sweep exits 2 on an opus record whose front matter does not parse");
  assert.equal(sweep.stderr.startsWith("sweep-traditio-stage: opera/W-002.md: front matter does not parse: "), true, "the sweep names the record");
  assert.equal(readFileSync(join(studio, "opera", "W-001.md"), "utf8"), before, "no handoff ran before the refusal");
  // review r1 finding 2: a record with no front matter delimiters, or an unclosed block, is refused too
  const delimiterForms: [string, string][] = [
    ["a missing delimiter", "id: W-002\ntitle: t\nbody with no front matter\n"],
    ["a malformed delimiter", '---\nid: "W-002"\nstate: done\nbody never closes the block\n'],
  ];
  for (const [name, text] of delimiterForms) {
    const fresh = scratchStudio("w704-b3-s3-delim-", (y) => y);
    staleOpus(fresh.studio, "W-001");
    writeFileSync(join(fresh.studio, "opera", "W-002.md"), text);
    const kept = readFileSync(join(fresh.studio, "opera", "W-001.md"), "utf8");
    const run = sweepRun(fresh.studio);
    assert.equal(run.status, 2, `the sweep exits 2 on ${name}`);
    assert.equal(run.stderr.startsWith("sweep-traditio-stage: opera/W-002.md: front matter "), true, `the sweep names the record with ${name}`);
    assert.equal(readFileSync(join(fresh.studio, "opera", "W-001.md"), "utf8"), kept, `no handoff ran before the refusal of ${name}`);
  }
});

test("W-704-b3 behaviour 3, sweep S4: fix-route refuses every route on duplicate collegium rows", () => {
  const home = mkdtempSync(join(tmpdir(), "w704-b3-s4-home-"));
  mkdirSync(join(home, ".bisellium-evidence", "meet"), { recursive: true });
  const route = join(home, ".bisellium-evidence", "meet", "ops-lead.route.md");
  writeFileSync(route, "opus: W-001\nphase: review\nround: 1\ncause: ci\nthe runner lacks its cache\n");
  const studio = mkdtempSync(join(tmpdir(), "w704-b3-s4-studio-"));
  writeFileSync(
    join(studio, "bisellium.yml"),
    "bisellium: 1\nstudio: studio\npatron: patron\ncollegia:\n  - { id: production, name: Production, magister: producer }\n  - { id: ops, name: Ops, magister: ops-lead }\n  - { id: ops, name: Ops again, magister: ops-other }\nsellae:\n  - { id: producer, collegium: production, kind: agent }\n  - { id: ops-lead, collegium: ops, kind: agent, model: claude-opus-5-5 }\nprobationes: []\nspec_seats:\n  since: 2026-11-01T00:00:00Z\n  collegia:\n    ops: { signer: ops-lead, reviewer: ops-lead }\n",
  );
  const prompt = `Opus: W-001\nRoute: ${route}\nthe runner lacks its cache\n`;
  const why = routeRefusal(prompt, "W-001", [{ phase: "review", round: 1 }], "production", studio, home);
  assert.equal(why?.includes("collegia declares the ops collegium 2 times; exactly one row names the magister") ?? false, true, "fix-route refuses every route on duplicate collegium rows");
});

test("W-704-b3 behaviour 3, sweep S7: describeLifecycle refuses a production magister productionMagister refuses", () => {
  const { studio } = scratchStudio("w704-b3-s7-", (y) => y.replace("magister: producer", "magister: ghost"));
  const refused = ((): string => {
    try {
      native.describeLifecycle(native.readManifest(studio));
      return "described";
    } catch (e) {
      return (e as Error).message;
    }
  })();
  assert.equal(refused, 'bisellium.yml: the production collegium\'s magister "ghost" is not a declared sella (a row or a sella_aliases id)', "describeLifecycle refuses a production magister productionMagister refuses");
  const ok = native.describeLifecycle(native.readManifest(scratchStudio("w704-b3-s7-ok-", (y) => y).studio));
  assert.deepEqual(ok.transitions.find((t) => t.to === "halted")?.actors, ["producer"], "a resolved production magister is the halted actor");
});

const SWEEP_SCALAR = "bisellium.yml: the manifest is not a mapping";
const SWEEP_NOLIST = "bisellium.yml#collegia is not a list";

// route w704-route3u-1123 item 2, route w704-route3v-1123 item 1: next's D-061 §4 count survives a contract that moves and comes back (not a behaviour row).
// The fixture is built here (a scratch repo, the real verdict and next verbs); it imports no other test file, so W-179-b1's next-row count does not see this file.
const N1_OPUS = "W-900";
const N1_BRIEF = [
  `# ${N1_OPUS} fixture brief`,
  "",
  "## Intent",
  "",
  "Fixture.",
  "",
  "## Files owned",
  "",
  "- `source.txt`",
  "",
  "## Interfaces",
  "",
  "None.",
  "",
  "## Behaviours to test",
  "",
  "1. **Fixture behaviour 1.**",
  "",
  "## Acceptance",
  "",
  "Fixture.",
  "",
  "## Out of scope",
  "",
  "Fixture.",
  "",
].join("\n");
const N1_MANIFEST = [
  "bisellium: 1",
  "studio: W-704 n1 fixture",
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
  "  - { id: spec-reviewer, collegium: qa, kind: agent, model: gpt-6.2-sol, harness: codex }",
  "probationes:",
  "  - { id: spec, name: Spec, kind: agent }",
  "  - { id: review, name: Lead review, kind: agent }",
  "source_excludes: []",
  "spec_reviewer: spec-reviewer",
  "spec: { delta_review: on }",
  "",
].join("\n");

test("W-704-n1 a reverted contract move keeps the D-061 split count: the signature that stood by the split still stands", { timeout: 1_800_000 }, () => {
  const root = mkdtempSync(join(tmpdir(), "w704-n1-"));
  const repo = join(root, "repo");
  const studio = join(repo, "studio");
  const home = join(root, "home");
  mkdirSync(home);
  mkdirSync(join(studio, "opera"), { recursive: true });
  mkdirSync(join(studio, "briefs"), { recursive: true });
  mkdirSync(join(repo, "docs"), { recursive: true });
  const env: NodeJS.ProcessEnv = {
    PATH: process.env["PATH"] ?? "/usr/bin:/bin",
    HOME: home,
    TMPDIR: tmpdir(),
    LANG: "C.UTF-8",
    TZ: "UTC",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_TERMINAL_PROMPT: "0",
    BISELLIUM_SESSION: "w704-n1-fixture",
    BISELLIUM_TEST_CLOCK: "1",
    GIT_AUTHOR_NAME: "W-704 Test",
    GIT_AUTHOR_EMAIL: "w704@example.invalid",
    GIT_COMMITTER_NAME: "W-704 Test",
    GIT_COMMITTER_EMAIL: "w704@example.invalid",
  };
  const git = (...args: string[]): void => void execFileSync("git", args, { cwd: repo, env, encoding: "utf8" });
  const bis = (args: string[]): { status: number | null; out: string; err: string } => {
    const r = spawnSync(process.execPath, ["--import", "tsx", MAIN, ...args], { cwd: HERE, env, encoding: "utf8", timeout: 120_000, maxBuffer: 16 * 1024 * 1024 });
    return { status: r.status, out: r.stdout ?? "", err: r.stderr ?? "" };
  };
  const verb = (args: string[]): void => {
    const r = bis(args);
    assert.equal(r.status, 0, `fixture bisellium ${args.join(" ")} exited ${r.status}\n${r.err}\n${r.out}`);
  };
  git("init", "-q", "-b", "master");
  writeFileSync(join(repo, ".gitignore"), ".bisellium/\nreceipts/\nnode_modules/\n");
  writeFileSync(join(repo, "source.txt"), "candidate source\n");
  writeFileSync(join(repo, "docs", "SESSION-HANDOFF.md"), "# Handoff\n\n## Queue\n\n- (nothing queued)\n");
  writeFileSync(join(studio, "bisellium.yml"), N1_MANIFEST);
  writeFileSync(join(studio, "opera", `${N1_OPUS}.md`), `---\nid: "${N1_OPUS}"\ntitle: "W-704 n1 fixture"\nkind: "opus"\ncollegium: "engineering"\nstate: "greenlit"\nprobationes: {}\n---\nFixture body.\n`);
  git("add", "-A");
  git("commit", "-q", "-m", "test: n1 fixture");
  verb(["handoff", "--opus", N1_OPUS, "--sella", "producer", "--next", "resume from the handover artifact", "--studio", studio, "--now", "2026-10-02T09:00:00.000Z"]);
  git("add", "-A");
  git("commit", "-q", "-m", "studio: n1 handoff");
  const briefFile = join(studio, "briefs", `${N1_OPUS}.md`);
  writeFileSync(briefFile, N1_BRIEF);
  const verdictOf = (round: number, sella: string, outcome: "passed" | "failed"): void => {
    const from = join(root, `n1-${round}-${sella}.md`);
    const body = outcome === "passed" ? "## Findings\nNo findings\n" : "## Findings\n1. blocking brief:7 the Input domain omits a record it reads [design: changes]. check: none: no rule\n";
    writeFileSync(from, body);
    const model = sella === "spec-reviewer" ? ["--model", "gpt-6.2-sol"] : [];
    verb(["verdict", N1_OPUS, "--round", String(round), "--sella", sella, ...model, "--outcome", outcome, "--phase", "spec", "--from", from, "--studio", studio, "--now", "2026-10-02T01:00:00.000Z"]);
  };
  const sign = (round: number): void => verdictOf(round, "architect", "passed");
  const review = (round: number): void => verdictOf(round, "spec-reviewer", "failed");
  const edit = (from: string, to: string): void => {
    const text = readFileSync(briefFile, "utf8");
    assert.ok(text.includes(from), `the fixture brief holds ${JSON.stringify(from)}`);
    writeFileSync(briefFile, text.replace(from, to));
  };
  sign(1);
  review(2);
  edit("## Intent\n\nFixture.", "## Intent\n\nFixture, revised.");
  sign(3);
  review(4);
  edit("## Intent\n\nFixture, revised.", "## Intent\n\nFixture, revised twice.");
  for (let n = 5; n <= 10; n++) sign(n);
  edit("## Intent\n\nFixture, revised twice.", "## Intent\n\nFixture, moved.");
  sign(11);
  edit("## Intent\n\nFixture, moved.", "## Intent\n\nFixture, revised twice.");
  sign(12);
  const o = bis(["next", N1_OPUS, "--budget", "100000", "--repo", repo, "--studio", studio, "--now", "2026-10-02T12:00:00.000Z"]);
  const ran = `--- exit ${o.status}\n--- stdout\n${o.out}\n--- stderr\n${o.err.slice(0, 600)}`;
  assert.equal(/^role: /m.test(o.out), false, `the split gate stands over ci/${N1_OPUS}-spec-2.log and ci/${N1_OPUS}-spec-4.log: no reviewer is ordered (D-061 §4)\n${ran}`);
  assert.match(o.out.split("\n")[0] ?? "", /^next: W-900 branch (named|held)$/, `the 12th signature stands without a third review\n${ran}`);
});

// W-704-n2 (route w704-route5-1123 items 2-3): a builder handover ends the build when its recorded seat, resolved under the
// trunk or the branch manifest, is that manifest's builder seat for this opus. Not a behaviour row (`^W-704-b<n>\s`): its
// red is the row run on the row commit, as W-704-n1's. Each case builds its own scratch repository; no next-world import.
const N2_OPUS = "W-900";
const N2_SEATED = [
  "bisellium: 1",
  "studio: W-704 n2 fixture",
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
  '  - { id: tests, name: Tests, kind: automated, command: "node -e 0" }',
  "source_excludes: []",
  "",
].join("\n");
/** The cut-over roster: `builder` is an old id of `engineering-builder` (the branch's own shape, studio/bisellium.yml:31,65). */
const N2_ALIASED = N2_SEATED.replace("  - { id: builder, collegium: engineering, kind: agent }", "  - { id: engineering-builder, collegium: engineering, kind: agent }").replace(
  "source_excludes: []",
  "sella_aliases:\n  since: 2026-10-01T00:00:00Z\n  live_until: 2027-02-20T00:00:00Z\n  last_opus: W-900\n  ids:\n    builder: engineering-builder\nsource_excludes: []",
);

/** A scratch officina at W-900's build: signed on master, branched, ready, its red logged at 03:00; `cutover` says which
 *  manifests alias `builder` and whether the 09:00 builder handoff is written before or after the cutover. */
function n2World(tag: string, cutover: "branch" | "both"): { next: () => { status: number | null; out: string; err: string; kv: Map<string, string> }; sella: () => string } {
  const root = mkdtempSync(join(tmpdir(), `w704-n2-${tag}-`));
  const repo = join(root, "repo");
  const studio = join(repo, "studio");
  const wt = join(repo, ".worktrees", N2_OPUS);
  const wtStudio = join(wt, "studio");
  const home = join(root, "home");
  mkdirSync(home);
  mkdirSync(join(studio, "opera"), { recursive: true });
  mkdirSync(join(studio, "briefs"), { recursive: true });
  mkdirSync(join(repo, "docs"), { recursive: true });
  const env: NodeJS.ProcessEnv = {
    PATH: process.env["PATH"] ?? "/usr/bin:/bin",
    HOME: home,
    TMPDIR: tmpdir(),
    LANG: "C.UTF-8",
    TZ: "UTC",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_TERMINAL_PROMPT: "0",
    BISELLIUM_SESSION: `w704-n2-${tag}`,
    BISELLIUM_TEST_CLOCK: "1",
    GIT_AUTHOR_NAME: "W-704 Test",
    GIT_AUTHOR_EMAIL: "w704@example.invalid",
    GIT_COMMITTER_NAME: "W-704 Test",
    GIT_COMMITTER_EMAIL: "w704@example.invalid",
  };
  const git = (cwd: string, ...args: string[]): string => execFileSync("git", args, { cwd, env, encoding: "utf8" }).trim();
  const commit = (cwd: string, msg: string): void => {
    git(cwd, "add", "-A");
    git(cwd, "commit", "-q", "-m", msg);
  };
  const bis = (args: string[]): { status: number | null; out: string; err: string } => {
    const r = spawnSync(process.execPath, ["--import", "tsx", MAIN, ...args], { cwd: HERE, env, encoding: "utf8", timeout: 120_000, maxBuffer: 16 * 1024 * 1024 });
    return { status: r.status, out: r.stdout ?? "", err: r.stderr ?? "" };
  };
  const verb = (args: string[]): void => {
    const r = bis(args);
    assert.equal(r.status, 0, `fixture bisellium ${args.join(" ")} exited ${r.status}\n${r.err}\n${r.out}`);
  };
  const origin = join(root, "origin.git");
  git(root, "init", "-q", "--bare", "-b", "master", origin);
  git(repo, "init", "-q", "-b", "master");
  git(repo, "remote", "add", "origin", origin);
  writeFileSync(join(repo, ".gitignore"), ".bisellium/\nreceipts/\nnode_modules/\n");
  writeFileSync(join(repo, "source.txt"), "candidate source\n");
  writeFileSync(join(repo, "docs", "SESSION-HANDOFF.md"), "# Handoff\n\n## Queue\n\n- (nothing queued)\n");
  writeFileSync(join(studio, "bisellium.yml"), N2_SEATED);
  writeFileSync(join(studio, "opera", `${N2_OPUS}.md`), `---\nid: "${N2_OPUS}"\ntitle: "W-704 n2 fixture"\nkind: "opus"\ncollegium: "engineering"\nstate: "greenlit"\nprobationes: {}\n---\nFixture body.\n`);
  commit(repo, "test: n2 fixture");
  writeFileSync(join(studio, "briefs", `${N2_OPUS}.md`), N1_BRIEF);
  const spec = join(root, "spec.md");
  writeFileSync(spec, "## Findings\nNo findings\n");
  verb(["verdict", N2_OPUS, "--round", "1", "--sella", "architect", "--outcome", "passed", "--phase", "spec", "--from", spec, "--studio", studio, "--now", "2026-10-02T01:00:00.000Z"]);
  commit(repo, `spec(${N2_OPUS}): signed`);
  git(repo, "push", "-q", "-u", "origin", "master");
  git(repo, "branch", `opus/${N2_OPUS}`);
  git(repo, "worktree", "add", "-q", wt, `opus/${N2_OPUS}`);
  verb(["ready", N2_OPUS, "--sella", "architect", "--studio", wtStudio, "--now", "2026-10-02T02:00:00.000Z"]);
  commit(wt, `studio(${N2_OPUS}): ready`);
  const tree = `tree:${git(wt, "rev-parse", "HEAD^{tree}")}`;
  mkdirSync(join(wtStudio, "ci", "reds", N2_OPUS), { recursive: true });
  writeFileSync(
    join(wtStudio, "ci", "reds", N2_OPUS, "01.log"),
    ["# behaviour: 1", "# command: node fixture.test.ts --behaviour 1", "# exit: 1", "# at: 2026-10-02T03:00:00.000Z", `# sella: builder.${N2_OPUS}`, `# tree: ${tree}`, "", `TAP version 13\nnot ok 1 - ${N2_OPUS} behaviour 1: fixture\n  ---\n  code: 'ERR_ASSERTION'\n  ...\n`, ""].join("\n"),
  );
  commit(wt, `studio(${N2_OPUS}): red`);
  const handoff = (): void => {
    verb(["handoff", "--opus", N2_OPUS, "--sella", `builder.${N2_OPUS}`, "--next", "ready for review", "--studio", wtStudio, "--now", "2026-10-02T09:00:00.000Z"]);
    commit(wt, `studio(${N2_OPUS}): builder handoff`);
  };
  const cut = (dir: string, cwd: string): void => {
    writeFileSync(join(dir, "bisellium.yml"), N2_ALIASED);
    commit(cwd, "chore: builder becomes an old id of engineering-builder");
  };
  if (cutover === "branch") {
    // W-704's own case: the branch alone cuts over, so its handoff mints engineering-builder.W-900 under the branch manifest
    cut(wtStudio, wt);
    handoff();
  } else {
    // after the merge: a handover recorded as builder.W-900 before the cutover, then trunk and branch both alias builder
    handoff();
    cut(wtStudio, wt);
    cut(studio, repo);
    git(repo, "push", "-q", "origin", "master");
  }
  const sella = (): string => /^ {2}sella: "?([^"\n]+)"?$/m.exec(readFileSync(join(wtStudio, "opera", `${N2_OPUS}.md`), "utf8"))?.[1] ?? "(none)";
  const next = () => {
    const r = bis(["next", N2_OPUS, "--budget", "100000", "--repo", repo, "--studio", studio, "--now", "2026-10-02T12:00:00.000Z"]);
    const kv = new Map<string, string>();
    for (const line of r.out.split("\n")) {
      const m = /^([A-Za-z_-]+): (.*)$/.exec(line);
      if (m && !kv.has(m[1]!)) kv.set(m[1]!, m[2]!);
    }
    return { ...r, kv };
  };
  return { next, sella };
}

test("W-704-n2 a builder handover recorded under the branch's alias ends the build against a trunk that seats builder", { timeout: 1_800_000 }, () => {
  const w = n2World("branch", "branch");
  assert.equal(w.sella(), `engineering-builder.${N2_OPUS}`, "the branch manifest minted the handoff's canonical seat");
  const o = w.next();
  const ran = `--- exit ${o.status}\n--- stdout\n${o.out}\n--- stderr\n${o.err.slice(0, 600)}`;
  assert.equal(o.kv.get("handoff"), `engineering-builder.${N2_OPUS} at 2026-10-02T09:00:00.000Z, after the newest red or review log`, `the builder's handover is read, not a second builder order\n${ran}`);
  assert.equal(o.kv.has("role"), false, `no builder order\n${ran}`);
});

test("W-704-n2 a builder handover recorded as builder.<id> still ends the build against a trunk that aliases builder (guard: green before and after the fix)", { timeout: 1_800_000 }, () => {
  const w = n2World("both", "both");
  assert.equal(w.sella(), `builder.${N2_OPUS}`, "the handover was recorded before the cutover");
  const o = w.next();
  const ran = `--- exit ${o.status}\n--- stdout\n${o.out}\n--- stderr\n${o.err.slice(0, 600)}`;
  // W-531's canonRecord (next.ts:181, :897) reads the record under the trunk roster, so the old id prints as its canonical seat
  assert.equal(o.kv.get("handoff"), `engineering-builder.${N2_OPUS} at 2026-10-02T09:00:00.000Z, after the newest red or review log`, `the builder's handover is read, not a second builder order\n${ran}`);
  assert.equal(o.kv.has("role"), false, `no builder order\n${ran}`);
});

// ======== W-730 (studio/briefs/W-730.md): the W-704 seat-rename gaps in brief admission ========
// Row b1: `check`'s brief admission reads `spec_seats.legacy_signer` and the seat rows, as `next` and `ready` do, so an
// exception ruled by the legacy signer is admitted; b2: an exception's `by:` naming an old id of that seat (`sella_aliases`)
// is that seat's. A row is selected by `--test-name-pattern='^W-730-b<n>\s'`. The fixtures are copies of
// examples/sample-studio under the OS tmp dir; nothing under studio/ is read or written.
const W730_SAMPLE = join(REPO_ROOT, "examples", "sample-studio");
const W730_NOW = new Date("2026-11-24T12:00:00.000Z");
const W730_W900 = "opera/W-900.md";
const w730Dirs: string[] = [];
after(() => {
  for (const d of w730Dirs) rmSync(d, { recursive: true, force: true });
});

function w730Put(dir: string, rel: string, text: string): void {
  mkdirSync(dirname(join(dir, rel)), { recursive: true });
  writeFileSync(join(dir, rel), text);
}

/** A brief of three behaviours (the fixture's limit is 2) whose `Behaviour limit exception:` cites `decision`. */
const w730Brief = (decision: string): string =>
  [
    "# W-900 fixture",
    "",
    "## Intent",
    "",
    "Decree family: seat-rename",
    `Behaviour limit exception: ${decision}`,
    "Red order: one at a time",
    "Read enumeration: `enumerate-reads.mjs` -> `reads.txt`",
    "",
    "## Files owned",
    "",
    "- a.ts",
    "",
    "## Interfaces",
    "",
    "none",
    "",
    "## Input domain",
    "",
    "Each record has one valid domain and one rejecting function; a rejection fails closed.",
    "",
    "| Record | Valid domain | Rejected by |",
    "|---|---|---|",
    "| fixture record | a string | `readFixture` |",
    "",
    "## Behaviours to test",
    "",
    ...[1, 2, 3].flatMap((i) => [`${i}. Behaviour ${i} refuses a thing.`, `   **Genuine red:** row ${i} fails on its assertion, pinned by \`row ${i}\` "its assertion".`]),
    "",
    "## Acceptance",
    "",
    "green",
    "",
    "## Out of scope",
    "",
    "none",
    "",
  ].join("\n");

/**
 * A copy of the sample officina as the real one stands after W-704: the design magister is design-lead, the legacy signer is
 * engineering-architect (`spec_seats.legacy_signer`), and `extra` is appended to bisellium.yml. W-900 is a building
 * engineering opus whose brief's exception is `decision`, ruled `by`.
 */
function w730Studio(tag: string, decision: string, by: string, extra = ""): string {
  const dir = mkdtempSync(join(tmpdir(), `w730-${tag}-`));
  w730Dirs.push(dir);
  cpSync(W730_SAMPLE, dir, { recursive: true });
  const path = join(dir, "bisellium.yml");
  const yml = readFileSync(path, "utf8")
    .replace("  - { id: design, name: Design, magister: architect, lex: leges/design.md }", "  - { id: design, name: Design, magister: design-lead, lex: leges/design.md }")
    .replace(
      "  - { id: eng-lead, collegium: engineering, kind: agent, model: claude-opus-5 }\n",
      "  - { id: eng-lead, collegium: engineering, kind: agent, model: claude-opus-5 }\n  - { id: engineering-architect, collegium: engineering, kind: agent, model: claude-opus-5 }\n  - { id: design-lead, collegium: design, kind: agent, model: gpt-6-astra }\n",
    );
  assert.ok(yml.includes("magister: design-lead") && yml.includes("id: engineering-architect"), "the fixture manifest took both edits");
  writeFileSync(path, `${yml}brief_behaviour_limit: 2\nspec_seats:\n  since: 2026-11-01T00:00:00Z\n  legacy_signer: engineering-architect\n  collegia: {}\n${extra}`);
  w730Put(dir, W730_W900, "---\nid: W-900\ntitle: Seat rename fixture\nkind: feature\ncollegium: engineering\nstate: building\nprobationes: {}\nspec: briefs/W-900.md\n---\nbody\n");
  w730Put(dir, "briefs/W-900.md", w730Brief(decision));
  w730Put(dir, `decisions/${decision}.md`, `---\nid: ${decision}\nby: ${by}\n---\nThe behaviour limit is lifted for W-900 only.\n`);
  return dir;
}
/** `check`'s brief.admission messages on W-900. */
const w730Admission = (dir: string): string[] => checkStudio(dir, W730_NOW).findings.filter((f) => f.rule === "brief.admission" && f.where === W730_W900).map((f) => f.message);
const W730_EXC = "briefs/W-900.md behaviour limit exception:";

// ---- row b1 ----
test("W-730-b1 behaviour 1: check reads spec_seats.legacy_signer as the exception's author, as next and ready do", () => {
  const ruled = w730Studio("b1", "D-900", "engineering-architect");
  assert.deepEqual(w730Admission(ruled), [], "check admits a brief whose exception the legacy signer ruled");
  assert.deepEqual(briefAdmissionProblems(ruled, native.readManifest(ruled), "W-900", readFileSync(join(ruled, "briefs/W-900.md"), "utf8"), 2), [], "next and ready's reading agrees");
  const magister = w730Studio("b1-magister", "D-900", "design-lead");
  assert.deepEqual(w730Admission(magister), [`${W730_EXC} decision "D-900" is by "design-lead", not "engineering-architect"`], "an exception by the design magister is refused once the legacy signer is set");
  const ghost = w730Studio("b1-ghost", "D-900", "engineering-architect");
  const path = join(ghost, "bisellium.yml");
  writeFileSync(path, readFileSync(path, "utf8").replace("legacy_signer: engineering-architect", "legacy_signer: ghost"));
  assert.ok(
    w730Admission(ghost).includes("briefs/W-900.md bisellium.yml#spec_seats: legacy_signer: ghost is not a declared seat"),
    `a legacy signer that is no seat refuses the admission, never falls back to the design magister: ${JSON.stringify(w730Admission(ghost))}`,
  );
});

// ---- row b2 ----
test("W-730-b2 behaviour 2: an exception ruled under an old id of the legacy signer (sella_aliases) is that seat's", () => {
  const ALIASES = "sella_aliases:\n  since: 2026-11-22T00:00:00Z\n  ids:\n    eng-architect: engineering-architect\n    old-design: design-lead\n";
  const old = w730Studio("b2", "D-901", "eng-architect", ALIASES);
  assert.deepEqual(w730Admission(old), [], "check admits an exception by an old id of the legacy signer");
  assert.deepEqual(briefAdmissionProblems(old, native.readManifest(old), "W-900", readFileSync(join(old, "briefs/W-900.md"), "utf8"), 2), [], "next and ready read the old id as the seat too");
  const other = w730Studio("b2-other", "D-901", "old-design", ALIASES);
  assert.deepEqual(w730Admission(other), [`${W730_EXC} decision "D-901" is by "old-design", not "engineering-architect"`], "an old id of another seat is still refused");
  const unaliased = w730Studio("b2-none", "D-901", "eng-architect");
  assert.deepEqual(w730Admission(unaliased), [`${W730_EXC} decision "D-901" is by "eng-architect", not "engineering-architect"`], "with no alias table the id is compared exactly");
});
