/**
 * W-712 rows (studio/briefs/W-712.md): a Patron UI ruling carries forward, at the pr rung and at done, when the design
 * digest is unchanged and the served UI is unchanged but for unit tests and test scripts (the served bytes); missing or
 * uncomparable evidence holds, naming why. node:test TAP, selected by `--test-name-pattern='^W-712-b<n>\s'`. Every row
 * works in fixture repositories and officinae under the OS tmp dir; nothing reads or writes the real repository's
 * `studio/`, `examples/` or the evidence folders. The fixture builders are W-382's (w382.test.ts), copied.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { deflateSync } from "node:zlib";
import { after, test } from "node:test";
import * as shim from "@bisellium/shim";
import { servedUiHash } from "@bisellium/shim";
import * as model from "./opus-model.js";
import { runVerify } from "./verify.js";
import { runDone } from "./lifecycle.js";

const NOW = "2026-10-31T09:00:00.000Z";
const dirs: string[] = [];
const tmp = (tag: string): string => {
  const d = realpathSync(mkdtempSync(join(tmpdir(), `w712-${tag}-`)));
  dirs.push(d);
  return d;
};
after(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

const git = (cwd: string, ...args: string[]): string =>
  execFileSync("git", ["-c", "user.name=w712", "-c", "user.email=w712@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd, encoding: "utf8" }).trim();
const put = (root: string, rel: string, text: string | Buffer): void => {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), text);
};
const commitAll = (repo: string, message: string): string => {
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "--allow-empty", "-m", message);
  return git(repo, "rev-parse", "HEAD");
};
/** The served UI hash computed here, independently of the code under test: sha256 over git's own listing. */
const expectedUi = (repo: string, ref = "HEAD"): string =>
  `sha256:${createHash("sha256").update(execFileSync("git", ["ls-tree", "-r", "--full-tree", ref, "--", "apps", "examples/sample-studio", "package.json", "package-lock.json"], { cwd: repo, encoding: "utf8" })).digest("hex")}`;

/** A fixture repository: served UI paths, paths outside them, and (with `studio`) an officina under `studio/`. */
function fixtureRepo(tag: string): string {
  const repo = tmp(tag);
  git(repo, "init", "-q", "-b", "master");
  put(repo, "apps/web/src/a.tsx", "export const a = 1;\n");
  put(repo, "apps/server/src/s.ts", "export const s = 1;\n");
  put(repo, "examples/sample-studio/bisellium.yml", "bisellium: 1\n");
  put(repo, "examples/other/x.md", "x\n");
  put(repo, "package.json", "{}\n");
  put(repo, "package-lock.json", "{}\n");
  put(repo, "packages/cli/src/c.ts", "export const c = 1;\n");
  put(repo, "docs/d.md", "d\n");
  commitAll(repo, "c0");
  return repo;
}

const VALID_UI_BODY = [
  "## Findings",
  "No findings",
  "The navigation hierarchy remains legible across every supported viewport.",
  "## Recommendation",
  "The interface treatment preserves clear emphasis and predictable interaction order.",
  "Verdict: passed",
  "",
].join("\n");

// One real 1280x900 grayscale PNG for the screenshot manifest the served-e2e policy re-verifies.
const PNG = ((): Buffer => {
  const table = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer): number => {
    let c = 0xffffffff;
    for (const b of buf) c = (table[(c ^ b) & 0xff] as number) ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer): Buffer => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, "latin1");
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4), data])), 0);
    return Buffer.concat([head, data, tail]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1280, 0);
  ihdr.writeUInt32BE(900, 4);
  ihdr[8] = 8;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(Buffer.alloc(900 * 1281))), chunk("IEND", Buffer.alloc(0))]);
})();

const ID = "W-910";
const TITLE = "the carried ruling fixture opus";
const UI_A = `sha256:${"a".repeat(64)}`;
const UI_B = `sha256:${"b".repeat(64)}`;
const TREE_B = `tree:${"b".repeat(40)}`; // the ruled branch tree
const TREE_M = `tree:${"c".repeat(40)}`; // master's tree after the merge

/** A served-e2e log as verify writes one: the header, then a blank line, then the command's output. */
const servedLog = (tree: string, header: string[], output = "  ok served suite"): string =>
  [`certifies: ${tree}`, "command: node scripts/served-e2e.mjs", "exit code: 0", ...header, "", output, ""].join("\n");
const logName = (tree: string): string => `ci/${ID}-served-e2e-${tree.slice(5, 13)}.log`;

interface UiOfficina {
  root: string;
  digest: string;
}

/**
 * A ui officina whose record passes the done policy except for its ruling: ui-lead input at 10:00, review at 10:30, the
 * current served-e2e run at `served` (default TREE_M) at 11:00 with its log naming UI_A at 11:00, the branch run's log at
 * TREE_B naming UI_A at 09:30, and the ruling D-901 on TREE_B at 09:45 (`ruling` overrides its front matter lines).
 */
function uiOfficina(tag: string, opts: { root?: string; served?: string; state?: string; ruling?: string[]; current?: string; branch?: string | null } = {}): UiOfficina {
  const root = opts.root ?? tmp(tag);
  const served = opts.served ?? TREE_M;
  for (const d of ["opera", "briefs", "ci", "decisions"]) mkdirSync(join(root, d), { recursive: true });
  put(root, "bisellium.yml", [
    "bisellium: 1",
    "studio: W-712 fixture",
    "patron: patron",
    "collegia:",
    "  - { id: design, name: Design, magister: ui-lead }",
    "  - { id: qa, name: QA, magister: qa-lead }",
    "sellae:",
    "  - { id: ui-lead, collegium: design, kind: agent, harness: fake }",
    "  - { id: qa-lead, collegium: qa, kind: agent, harness: fake }",
    "probationes:",
    "  - { id: review, name: Review, kind: agent }",
    "wip_limit: 20",
    "",
  ].join("\n"));
  put(root, `briefs/${ID}.md`, `# ${ID}\n\nCarried ruling fixture.\n`);
  const digest = model.designDigest(TITLE, readFileSync(join(root, "briefs", `${ID}.md`)));
  put(root, `ci/${ID}-prompt-1.md`, "retained dispatch context uses wholly separate planning vocabulary for the assigned design review");
  put(root, `ci/${ID}-spec-1.log`, [`# opus: ${ID}`, "# phase: spec", "# round: 1", "# sella: ui-lead", "# outcome: passed", "# at: 2026-10-31T08:00:00.000Z", `# design_digest: ${digest}`, `# dispatch_prompt: ci/${ID}-prompt-1.md`, "", VALID_UI_BODY].join("\n"));
  put(root, `ci/${ID}-review-1.log`, [`# opus: ${ID}`, "# phase: build", "# round: 1", "# sella: qa-lead", "# outcome: passed", "# at: 2026-10-31T08:30:00.000Z", `# ui_input: ci/${ID}-spec-1.log`, `# design_digest: ${digest}`, "", "## UI input disposition", "The cited UI input was considered in the sole censor review.", ""].join("\n"));
  put(root, logName(served), opts.current ?? servedLog(served, [`served-ui: ${UI_A}`, "served-at: 2026-10-31T11:00:00.000Z"]));
  if (opts.branch !== null) put(root, logName(TREE_B), opts.branch ?? servedLog(TREE_B, [`served-ui: ${UI_A}`, "served-at: 2026-10-31T09:30:00.000Z"]));
  put(root, `ci/shots/${ID}/board.png`, PNG);
  put(root, `ci/shots/${ID}/manifest.txt`, [`shots: 1 ci/shots/${ID}`, `shot: board.png 1280x900 ${PNG.length}`, ""].join("\n"));
  const ruling = new Map<string, string>([
    ["id", "D-901"], ["by", "patron"], ["provenance", "stated"], ["title", "the branch screens are approved"], ["kill_when", "when the served UI changes"],
    ["opus", ID], ["certifies", TREE_B], ["design_digest", digest], ["at", "2026-10-31T09:45:00.000Z"],
  ]);
  for (const line of opts.ruling ?? []) ruling.set(line.slice(0, line.indexOf(": ")), line.slice(line.indexOf(": ") + 2));
  put(root, "decisions/D-901.md", ["---", ...[...ruling].map(([k, v]) => `${k}: ${JSON.stringify(v)}`), "---", "", "The Patron approved these screens.", ""].join("\n"));
  put(root, `opera/${ID}.md`, [
    "---",
    `id: "${ID}"`,
    `title: "${TITLE}"`,
    "kind: ui",
    "collegium: design",
    `state: ${opts.state ?? "verifying"}`,
    `spec: briefs/${ID}.md`,
    "ui_rulings: [D-901]",
    "probationes:",
    "  review:",
    "    status: passed",
    `    evidence: ci/${ID}-review-1.log`,
    "    sella: qa-lead",
    "    at: 2026-10-31T08:30:00.000Z",
    "  served-e2e:",
    "    status: passed",
    `    evidence: ${logName(served)}`,
    `    certifies: ${served}`,
    "    at: 2026-10-31T11:00:00.000Z",
    "---",
    "Fixture description.",
    "",
  ].join("\n"));
  return { root, digest };
}

/** The opus.ui.rulings messages the done policy returns for the fixture's record. */
function rulingProblems(root: string, phase: "done" | "check" = "done"): string[] {
  const front = model.loadNativeRecords(root).records.get(ID);
  assert.ok(front !== undefined, "the fixture record parses");
  const manifest = { collegia: [{ id: "design", name: "Design", magister: "ui-lead" }, { id: "qa", name: "QA", magister: "qa-lead" }], sellae: [{ id: "ui-lead", collegium: "design", kind: "agent" }, { id: "qa-lead", collegium: "qa", kind: "agent" }], probationes: [{ id: "review", name: "Review", kind: "agent" }] };
  return model
    .validateUiPolicy({ root, record: front, manifest: manifest as never, phase, id: ID })
    .filter((p) => p.rule === "opus.ui.rulings" && p.level !== "advise")
    .map((p) => p.message);
}


const BYTES_A = `sha256:${"1".repeat(64)}`;
const BYTES_B = `sha256:${"2".repeat(64)}`;
const NONE = "no Patron ruling matches the current served tree and design digest at a sufficiently recent time";
const RULED_LOG = logName(TREE_B);
const CURRENT_LOG = logName(TREE_M);
/** The ruled branch run's log at 09:30 and the current run's log at 11:00, each with its served-ui and served-bytes lines. */
const branchLog = (ui: string, bytes?: string): string => servedLog(TREE_B, [`served-ui: ${ui}`, ...(bytes === undefined ? [] : [`served-bytes: ${bytes}`]), "served-at: 2026-10-31T09:30:00.000Z"]);
const currentLog = (ui: string, bytes?: string): string => servedLog(TREE_M, [`served-ui: ${ui}`, ...(bytes === undefined ? [] : [`served-bytes: ${bytes}`]), "served-at: 2026-10-31T11:00:00.000Z"]);
type Fn = (...a: unknown[]) => unknown;
const fn = (mod: unknown, name: string): Fn | undefined => {
  const f = (mod as Record<string, unknown>)[name];
  return typeof f === "function" ? (f as Fn) : undefined;
};
/** branchUiRuling's read of the fixture's record at `tree` (the branch's current source tree). */
const branchRead = (root: string, tree: string): unknown => model.branchUiRuling(root, model.loadNativeRecords(root).records.get(ID)!, ID, tree);

test("W-712-b1 behaviour 1: servedBytesHash keeps unit tests and test scripts out of the served UI; any other served change moves it", () => {
  const bytes = fn(shim, "servedBytesHash");
  assert.equal(typeof bytes, "function", "servedBytesHash is exported by @bisellium/shim");
  const servedBytesHash = bytes as (repo: string, ref?: string) => string;
  const repo = fixtureRepo("b1");
  const webPkg = (over: Record<string, unknown> = {}, scripts: Record<string, string> = {}): string =>
    `${JSON.stringify({ name: "@bisellium/web", scripts: { build: "vite build", "test:serve": "playwright test --config=playwright.serve.config.ts", "test:policy": "node test/a.test.ts", ...scripts }, dependencies: { react: "^19.3.0" }, ...over }, null, 2)}\n`;
  put(repo, "apps/web/package.json", webPkg());
  put(repo, "package.json", `${JSON.stringify({ name: "root", scripts: { test: "node scripts/no-vendor.mjs", "test:suite": "node a.test.ts", lint: "eslint ." } }, null, 2)}\n`);
  put(repo, "apps/web/test/a.test.ts", "export {};\n");
  put(repo, "apps/web/src/lib/b.test.ts", "export {};\n");
  put(repo, "apps/web/tests/smoke.spec.ts", "export {};\n");
  put(repo, "apps/web/tests-serve/walk.spec.ts", "export {};\n");
  const c0 = commitAll(repo, "c1");
  const h0 = servedBytesHash(repo);
  assert.match(h0, /^sha256:[0-9a-f]{64}$/, "the served bytes are a sha256 hash");
  const keeps: [string, () => void][] = [
    ["a unit test under test/", () => put(repo, "apps/web/test/a.test.ts", "export const changed = 1;\n")],
    ["a new unit test under a server's test/", () => put(repo, "apps/server/test/new.test.ts", "export {};\n")],
    ["a *.test.ts beside the source", () => put(repo, "apps/web/src/lib/b.test.ts", "export const changed = 1;\n")],
    ["a spec under tests/", () => put(repo, "apps/web/tests/smoke.spec.ts", "export const changed = 1;\n")],
    ["the root package.json's test:suite script", () => put(repo, "package.json", `${JSON.stringify({ name: "root", scripts: { test: "node scripts/no-vendor.mjs", "test:suite": "node a.test.ts && node b.test.ts", lint: "eslint ." } }, null, 2)}\n`)],
    ["the web package.json's test:policy script", () => put(repo, "apps/web/package.json", webPkg({}, { "test:policy": "node test/a.test.ts && node test/b.test.ts" }))],
  ];
  for (const [name, change] of keeps) {
    const ui = servedUiHash(repo);
    change();
    commitAll(repo, name);
    assert.notEqual(servedUiHash(repo), ui, `${name}: the served-ui hash moves, as before`);
    assert.equal(servedBytesHash(repo), h0, `${name}: the served bytes are kept`);
  }
  const moves: [string, () => void][] = [
    ["the web source", () => put(repo, "apps/web/src/a.tsx", "export const a = 2;\n")],
    ["the server source", () => put(repo, "apps/server/src/s.ts", "export const s = 2;\n")],
    ["a served spec under tests-serve/", () => put(repo, "apps/web/tests-serve/walk.spec.ts", "export const changed = 1;\n")],
    ["the fixture officina", () => put(repo, "examples/sample-studio/bisellium.yml", "bisellium: 1\nstudio: moved\n")],
    ["the lockfile", () => put(repo, "package-lock.json", "{\"lockfileVersion\": 3}\n")],
    ["a dependency", () => put(repo, "apps/web/package.json", webPkg({ dependencies: { react: "^19.4.0" } }, { "test:policy": "node test/a.test.ts && node test/b.test.ts" }))],
    ["the build script", () => put(repo, "apps/web/package.json", webPkg({ dependencies: { react: "^19.4.0" } }, { build: "vite build --mode x", "test:policy": "node test/a.test.ts && node test/b.test.ts" }))],
    ["the test:serve script", () => put(repo, "apps/web/package.json", webPkg({ dependencies: { react: "^19.4.0" } }, { build: "vite build --mode x", "test:serve": "playwright test", "test:policy": "node test/a.test.ts && node test/b.test.ts" }))],
    ["a package.json that is not JSON", () => put(repo, "apps/web/package.json", "{ not json\n")],
    ["that package.json's bytes, still not JSON", () => put(repo, "apps/web/package.json", "{ not json either\n")],
  ];
  let last = servedBytesHash(repo);
  for (const [name, change] of moves) {
    change();
    commitAll(repo, name);
    const next = servedBytesHash(repo);
    assert.notEqual(next, last, `${name}: the served bytes move`);
    last = next;
  }
  assert.equal(servedBytesHash(repo, c0), h0, "the served bytes read the ref given, not the working tree");
  /** The message `f` throws, or "(no throw)": a pinned refusal fails at its own assertion text (W-381 reads error: as it). */
  const thrown = (f: () => unknown): string => {
    try {
      f();
    } catch (e) {
      return (e as Error).message;
    }
    return "(no throw)";
  };
  assert.match(thrown(() => servedBytesHash(repo, "no-such-ref")), /no-such-ref/, "a ref git cannot read throws");
  // W-712 r3: leaving tests out is sound only when nothing retained reaches them; a reach throws, so verify names neither hash
  const reach = fixtureRepo("b1-reach");
  put(reach, "apps/web/package.json", webPkg());
  put(reach, "apps/web/test/helper.ts", "export const helper = 1;\n");
  put(reach, "apps/web/tests-serve/walk.spec.ts", 'import { helper } from "../test/helper.ts";\nexport const walk = helper;\n');
  commitAll(reach, "a served walk importing an excluded helper");
  assert.match(thrown(() => servedBytesHash(reach)), /apps\/web\/tests-serve\/walk\.spec\.ts imports \.\.\/test\/helper\.ts, a path the served bytes leave out/, "a served walk importing an excluded helper throws");
  put(reach, "apps/web/tests-serve/walk.spec.ts", "export const walk = 1;\n");
  commitAll(reach, "the walk imports nothing excluded");
  assert.match(servedBytesHash(reach), /^sha256:[0-9a-f]{64}$/, "with no reach the served bytes are read");
  put(reach, "apps/web/package.json", webPkg({}, { "test:setup": "node test/setup.ts", "test:serve": "npm run test:setup && playwright test --config=playwright.serve.config.ts" }));
  commitAll(reach, "test:serve delegates to an excluded test script");
  assert.match(thrown(() => servedBytesHash(reach)), /apps\/web\/package\.json's script test:serve runs test:setup, a test script the served bytes leave out/, "a retained script delegating to an excluded test script throws");
  put(reach, "apps/web/package.json", webPkg());
  commitAll(reach, "no delegation");
  const blob = git(reach, "rev-parse", "HEAD:apps/web/package.json");
  rmSync(join(reach, ".git", "objects", blob.slice(0, 2), blob.slice(2)));
  assert.match(thrown(() => servedBytesHash(reach)), /git cat-file cannot read blob/, "a package.json blob git cannot read throws");
});

test("W-712-b1 fix a: a non-ASCII path is read as written: a retained one reaching an excluded helper throws, a non-ASCII unit test stays out", () => {
  const servedBytesHash = fn(shim, "servedBytesHash") as (repo: string, ref?: string) => string;
  const repo = fixtureRepo("b1-utf8");
  put(repo, "apps/web/test/helper.ts", "export const helper = 1;\n");
  put(repo, "apps/web/src/\u00e9.ts", 'import { helper } from "../test/helper.ts";\nexport const e = helper;\n');
  commitAll(repo, "a retained non-ASCII source importing an excluded helper");
  let message = "(no throw)";
  try {
    servedBytesHash(repo);
  } catch (e) {
    message = (e as Error).message;
  }
  assert.match(message, /imports \.\.\/test\/helper\.ts, a path the served bytes leave out/, "a retained non-ASCII source importing an excluded helper throws");
  put(repo, "apps/web/src/\u00e9.ts", "export const e = 1;\n");
  put(repo, "apps/web/src/\u00e9.test.ts", "export {};\n");
  commitAll(repo, "a non-ASCII unit test");
  const h0 = servedBytesHash(repo);
  put(repo, "apps/web/src/\u00e9.test.ts", "export const changed = 1;\n");
  commitAll(repo, "the non-ASCII unit test changes");
  assert.equal(servedBytesHash(repo), h0, "a non-ASCII unit-test path is still left out of the served bytes");
});

test("W-712-b1 fix b: the specifier scan is linear on a long run of spaces, and reads a bare import, a dynamic import and a require", () => {
  const problem = fn(shim, "servedBytesInputProblem") as (files: { path: string; text: string }[]) => string | undefined;
  const path = "apps/web/src/a.ts";
  const want = /apps\/web\/src\/a\.ts imports \.\.\/test\/x\.ts, a path the served bytes leave out/;
  assert.match(problem([{ path, text: 'import "../test/x.ts";\n' }]) ?? "(none)", want, "a bare import reaches an excluded path");
  assert.match(problem([{ path, text: 'const m = import("../test/x.ts");\n' }]) ?? "(none)", want, "a dynamic import reaches an excluded path");
  assert.match(problem([{ path, text: 'const m = require("../test/x.ts");\n' }]) ?? "(none)", want, "a require reaches an excluded path");
  const started = Date.now();
  const result = problem([{ path, text: "import" + " ".repeat(2 ** 18) + "x" }]);
  const elapsed = Date.now() - started;
  assert.equal(result, undefined, "a long run of spaces after import names no specifier");
  assert.ok(0 <= elapsed && elapsed < 1000, `the scan of a long run of spaces took ${elapsed} ms, over the 1000 ms bound`);
});

test("W-712-b2 behaviour 2: a clean verify's served-e2e log names its served bytes between served-ui and served-at; a dirty run names none", async () => {
  const repo = fixtureRepo("b2");
  put(repo, "studio/bisellium.yml", ["bisellium: 1", "studio: W-712 verify fixture", "patron: patron", "collegia:", "  - { id: design, name: Design, magister: ui-lead }", "sellae:", "  - { id: ui-lead, collegium: design, kind: agent, harness: fake }", "probationes:", "  - { id: tests, name: Tests, kind: automated, command: \"true\" }", "wip_limit: 20", ""].join("\n"));
  put(repo, `studio/opera/${ID}.md`, ["---", `id: "${ID}"`, `title: "${TITLE}"`, "kind: ui", "collegium: design", "state: building", "probationes: {}", "---", "Fixture.", ""].join("\n"));
  mkdirSync(join(repo, "studio", "ci"), { recursive: true });
  commitAll(repo, "studio");
  const studio = join(repo, "studio");
  const header = (rel: string): string[] => {
    const text = readFileSync(join(studio, rel), "utf8");
    return text.slice(0, text.indexOf("\n\n")).split("\n");
  };
  const run = async (args: string[]): Promise<number> => {
    const [log, error] = [console.log, console.error];
    console.log = () => undefined;
    console.error = () => undefined;
    try {
      return (await runVerify([ID, "--studio", studio, "--repo", repo, "--now", NOW, ...args], { commandOverride: { "served-e2e": "true" } })).exitCode;
    } finally {
      console.log = log;
      console.error = error;
    }
  };
  assert.equal(await run([]), 0, "the clean verify passes");
  const gate = (): { evidence: string; certifies: string } => (model.loadNativeRecords(studio).records.get(ID) as { probationes: Record<string, { evidence: string; certifies: string }> }).probationes["served-e2e"]!;
  const clean = header(gate().evidence);
  assert.ok(clean.some((line) => /^served-bytes: sha256:[0-9a-f]{64}$/.test(line)), `a clean run's served-e2e log header names its served bytes: ${clean.join(" | ")}`);
  const servedBytesHash = fn(shim, "servedBytesHash") as (repo: string, ref?: string) => string;
  assert.deepEqual(clean, [`certifies: ${gate().certifies}`, "command: true", "exit code: 0", `served-ui: ${expectedUi(repo)}`, `served-bytes: ${servedBytesHash(repo)}`, `served-at: ${NOW}`], "the served bytes at the certified commit, between served-ui and served-at");
  put(repo, "apps/web/src/a.tsx", "export const a = 2;\n");
  assert.equal(await run(["--allow-dirty"]), 0, "the dirty verify passes");
  assert.deepEqual(header(gate().evidence), [`certifies: ${gate().certifies}`, "command: true", "exit code: 0"], "a dirty run's served-e2e log names no served UI and no served bytes");
  put(repo, "apps/web/test/helper.ts", "export const helper = 1;\n");
  put(repo, "apps/web/tests-serve/walk.spec.ts", 'import { helper } from "../test/helper.ts";\nexport const walk = helper;\n');
  commitAll(repo, "a served walk importing an excluded helper");
  assert.equal(await run([]), 0, "the clean verify with a served-bytes input problem passes");
  assert.deepEqual(header(gate().evidence), [`certifies: ${gate().certifies}`, "command: true", "exit code: 0"], "a clean run whose served bytes cannot leave tests out names neither hash");
});

test("W-712-b3 behaviour 3: at done a ruling on another tree carries when only the served bytes match, and done names those bytes", () => {
  const bytesOnly = uiOfficina("b3-bytes", { branch: branchLog(UI_B, BYTES_A), current: currentLog(UI_A, BYTES_A) });
  assert.deepEqual(rulingProblems(bytesOnly.root), [], "a ruling carries when both logs name the same served bytes, the served UI having moved");
  const carry = (root: string): unknown => model.uiRulingCarry(root, model.loadNativeRecords(root).records.get(ID)!, ID);
  assert.deepEqual(carry(bytesOnly.root), { ruling: "D-901", from: TREE_B, to: TREE_M, servedUi: UI_A, servedBytes: BYTES_A }, "uiRulingCarry names the served bytes it carried on");
  const same = uiOfficina("b3-ui", { branch: branchLog(UI_A, BYTES_B), current: currentLog(UI_A, BYTES_A) });
  assert.deepEqual(carry(same.root), { ruling: "D-901", from: TREE_B, to: TREE_M, servedUi: UI_A }, "an unchanged served UI carries as before, with no served bytes named");
  const repo = fixtureRepo("b3-done");
  const studio = join(repo, "studio");
  const tree = `tree:${shimSourceTree(repo)}`;
  uiOfficina("b3-done", { root: studio, served: tree, branch: branchLog(UI_B, BYTES_A), current: servedLog(tree, [`served-ui: ${UI_A}`, `served-bytes: ${BYTES_A}`, "served-at: 2026-10-31T11:00:00.000Z"]) });
  commitAll(repo, "officina");
  const out: string[] = [];
  const err: string[] = [];
  const [log, error] = [console.log, console.error];
  console.log = (...a: unknown[]) => void out.push(a.map(String).join(" "));
  console.error = (...a: unknown[]) => void err.push(a.map(String).join(" "));
  let code: number;
  try {
    code = runDone([ID, "--studio", studio, "--now", "2026-10-31T12:00:00.000Z"]).exitCode;
  } finally {
    console.log = log;
    console.error = error;
  }
  assert.deepEqual({ code, err, out }, { code: 0, err: [], out: [`${ID}: done`, `${ID}: ui ruling D-901 carried from ${TREE_B} to ${tree}: served bytes ${BYTES_A} unchanged`] }, "done passes and names the served bytes it carried on");
});

test("W-712-b4 behaviour 4: at the pr rung a ruling on another tree carries to the branch's served run when its served UI or served bytes are unchanged", () => {
  const ui = uiOfficina("b4-ui");
  assert.deepEqual(branchRead(ui.root, TREE_M), { ruling: "D-901", carried: { from: TREE_B, servedUi: UI_A } }, "a ruling on an earlier branch tree carries when both logs name the same served UI");
  const bytes = uiOfficina("b4-bytes", { branch: branchLog(UI_B, BYTES_A), current: currentLog(UI_A, BYTES_A) });
  assert.deepEqual(branchRead(bytes.root, TREE_M), { ruling: "D-901", carried: { from: TREE_B, servedUi: UI_A, servedBytes: BYTES_A } }, "it carries when only the served bytes match");
  const direct = uiOfficina("b4-direct", { served: TREE_B, current: branchLog(UI_A, BYTES_A), branch: null, ruling: ["at: 2026-10-31T11:30:00.000Z"] });
  assert.deepEqual(branchRead(direct.root, TREE_B), { ruling: "D-901" }, "a ruling current at the branch tree is named with no carry, as before");
});

test("W-712-b5 behaviour 5: missing or uncomparable served evidence never carries, and the hold names why at done and at the pr rung", () => {
  const refused: [string, Parameters<typeof uiOfficina>[1], string | undefined][] = [
    ["the ruled run's log names no served bytes", { branch: branchLog(UI_B), current: currentLog(UI_A, BYTES_A) }, `the served UI differs (${UI_B} to ${UI_A}) and the ruled run's log ${RULED_LOG} names no well-formed served-bytes, so the served bytes cannot be compared`],
    ["the current run's log names no served bytes", { branch: branchLog(UI_B, BYTES_A), current: currentLog(UI_A) }, `the served UI differs (${UI_B} to ${UI_A}) and the current run's log ${CURRENT_LOG} names no well-formed served-bytes, so the served bytes cannot be compared`],
    ["the ruled run's served bytes are not a sha256 hash", { branch: branchLog(UI_B, "sha256:abc"), current: currentLog(UI_A, BYTES_A) }, `the served UI differs (${UI_B} to ${UI_A}) and the ruled run's log ${RULED_LOG} names no well-formed served-bytes, so the served bytes cannot be compared`],
    ["the served bytes differ", { branch: branchLog(UI_B, BYTES_B), current: currentLog(UI_A, BYTES_A) }, `the served bytes differ (${BYTES_B} to ${BYTES_A})`],
    ["the ruled tree has no served-e2e log", { branch: null, current: currentLog(UI_A, BYTES_A) }, `the ruled tree's served-e2e log ${RULED_LOG} is missing, or not a passing served-e2e run certifying ${TREE_B} with a well-formed header`],
    ["the current run's log names a header key twice", { branch: branchLog(UI_B, BYTES_A), current: servedLog(TREE_M, [`served-ui: ${UI_A}`, `served-ui: ${UI_A}`, `served-bytes: ${BYTES_A}`, "served-at: 2026-10-31T11:00:00.000Z"]) }, `the current served-e2e log ${CURRENT_LOG} is not a passing served-e2e run certifying ${TREE_M} with a well-formed header`],
    ["the current run's log names no served-at", { branch: branchLog(UI_B, BYTES_A), current: servedLog(TREE_M, [`served-ui: ${UI_A}`, `served-bytes: ${BYTES_A}`]) }, `the current served-e2e log ${CURRENT_LOG} is not a passing served-e2e run certifying ${TREE_M} with a well-formed header`],
    ["the current run's served-at is not UTC", { branch: branchLog(UI_B, BYTES_A), current: servedLog(TREE_M, [`served-ui: ${UI_A}`, `served-bytes: ${BYTES_A}`, "served-at: yesterday"]) }, `the current served-e2e log ${CURRENT_LOG} is not a passing served-e2e run certifying ${TREE_M} with a well-formed header`],
    ["the current run's log names no served-at and the same served UI", { current: servedLog(TREE_M, [`served-ui: ${UI_A}`]) }, `the current served-e2e log ${CURRENT_LOG} is not a passing served-e2e run certifying ${TREE_M} with a well-formed header`],
    ["the current run's served-at is not UTC and the same served UI", { current: servedLog(TREE_M, [`served-ui: ${UI_A}`, "served-at: 2026-10-31 11:00"]) }, `the current served-e2e log ${CURRENT_LOG} is not a passing served-e2e run certifying ${TREE_M} with a well-formed header`],
    ["the ruling binds another design digest", { branch: branchLog(UI_A, BYTES_A), current: currentLog(UI_A, BYTES_A), ruling: [`design_digest: sha256:${"e".repeat(64)}`] }, undefined],
  ];
  for (const [name, opts, why] of refused) {
    const o = uiOfficina(`b5-${refused.findIndex(([n]) => n === name)}`, opts);
    const reason = why ?? `it binds design digest sha256:${"e".repeat(64)}, not the current ${o.digest}`;
    assert.deepEqual(rulingProblems(o.root), [`${NONE}; D-901 does not carry: ${reason}`], `${name}: done holds and names why`);
    const pr = branchRead(o.root, TREE_M) as { why?: string };
    assert.equal(pr.why, `D-901 rules another served tree or design digest, or an earlier time, and does not carry: ${reason}; it waits for one that binds certifies: ${TREE_M}, design_digest: ${o.digest}, at or after 2026-10-31T11:00:00.000Z`, `${name}: the pr rung holds and names why`);
  }
  const noInput = uiOfficina("b5-no-input");
  rmSync(join(noInput.root, "ci", `${ID}-spec-1.log`));
  assert.deepEqual(rulingProblems(noInput.root), [`${NONE}; D-901 does not carry: no ui-lead input binds the current design digest`], "no ui-lead input: done holds and names why");
  const elsewhere = uiOfficina("b5-tree");
  const other = `tree:${"f".repeat(40)}`;
  const pr = branchRead(elsewhere.root, other) as { why?: string };
  assert.equal(pr.why, `the current served-e2e run certifies ${TREE_M}, not the branch tree ${other}`, "a served run at another tree than the branch's holds the pr rung");
  const stale = uiOfficina("b5-stale-run", { ruling: ["at: 2026-10-31T11:30:00.000Z"] });
  assert.deepEqual(branchRead(stale.root, TREE_B), { why: `the current served-e2e run certifies ${TREE_M}, not the branch tree ${TREE_B}` }, "a ruling current at the branch tree with an old-tree served run holds the pr rung");
});

/** The repository's SOURCE tree as `done` computes it: `studio/` and `.bisellium/` excluded. */
function shimSourceTree(repo: string): string {
  return shim.sourceTreeHash(repo, ["studio", ".bisellium"]);
}
