/**
 * packages/cli/src/w704.test.ts — W-704 behaviours 1-3 (studio/briefs/W-704.md): an old id's live use follows its
 * declaration (a seat's routes, a permanent name); spec_seats.legacy_signer signs legacy opera and every magister reader
 * reads the seat it means; next and the sweep refuse a production magister that does not resolve. node:test TAP, selected
 * by `--test-name-pattern=^W-704-b<n>\s` (a behaviour's row is every test named for it; each opens on its own pin). Fixtures are in-memory manifests or scratch directories under the OS tmp dir;
 * nothing here reads or writes the real officina.
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import * as native from "@bisellium/adapter-native";
import { briefAdmissionProblems } from "@bisellium/commands/lifecycle.js";
import * as seats from "@bisellium/commands/spec-seats.js";
import { talkOnce } from "@bisellium/commands/talk.js";
import * as verdict from "@bisellium/commands/verdict.js";
import type { HarnessProfile } from "@bisellium/shim";
import * as branch from "./branch.js";
import { checkStudio } from "./check.js";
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

/** A stale-traditio opus record (state done, its handoff still building): the sweep's input. */
function staleOpus(studio: string, id: string): void {
  writeFileSync(
    join(studio, "opera", `${id}.md`),
    `---\nid: "${id}"\ntitle: "t"\nkind: "feature"\ncollegium: "production"\nstate: done\ntraditio:\n  sella: producer\n  stage: building\n  next: build\n  blocked_on: none\n  at: 2026-11-20T00:00:00.000Z\n---\nbody\n`,
  );
}

const sweepRun = (studio: string) => spawnSync(process.execPath, [join(REPO_ROOT, "scripts", "sweep-traditio-stage.mjs"), "--studio", studio, "--repo", REPO_ROOT], { encoding: "utf8" });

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
  // an absent manifest keeps master's fallback (a bare studio dir with only opera/)
  const bare = mkdtempSync(join(tmpdir(), "w704-b1-s8-bare-"));
  execFileSync("git", ["init", "-q", "-b", "master"], { cwd: bare });
  mkdirSync(join(bare, "studio", "opera"), { recursive: true });
  const absent = branch.mergeOpusBranch(bare, "W-001", join(bare, "studio"));
  assert.equal(absent.ok === false ? absent.error : "merged", "branch opus/W-001 does not exist", "an absent manifest keeps the fast-forward fallback");
  assert.deepEqual(branch.sourceExcludeDirs(bare, join(bare, "studio"), "master"), ["studio", ".bisellium"], "an absent manifest keeps the always-excluded set");
});
