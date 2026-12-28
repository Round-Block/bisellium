/**
 * W-604 (studio/briefs/W-604.md): the pre-sign gate runs a shared multi-file test:suite command once (b1), alone after the
 * pool (b2), under a timeout sized to its files (b3), exempt from the start budget (b4), logging its run time on every row it
 * serves (b5); and a reads row judges only the series' files (b6). Every row works in its own scratch git repository under the
 * OS temp directory; none reads studio/, the host HOME or ~/.codex. A probe file pauses at most 2.5 s, the slow checker 3 s. Select one
 * behaviour with --test-name-pattern='^W-604-b<k>\s'. W-774 adds one row on the shared row's ceiling (D-295), which reads
 * packages/commands/src/presign-gate.ts: --test-name-pattern='^W-774-b3\s'.
 * W-797 adds one row on the shared row's light-gate file caps (W-779's LIGHT_FILE_MS): --test-name-pattern='^W-797-b1\s'.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { PER_FILE_MS, ROW_TIMEOUT_MS, runGate, sharedTimeoutMs, SHARED_MAX_MS, type GateOptions } from "@bisellium/commands/presign-gate.js";

/** A row whose failing assertion's message opens with the row's title (`<title>: <message>`), the pin the brief names. */
function row(name: string, body: () => void | Promise<void>): void {
  const title = name.replace(/^W-604-b[1-9] /, "");
  test(name, async () => {
    try {
      await body();
    } catch (e) {
      if (!(e instanceof assert.AssertionError)) throw e;
      throw new assert.AssertionError({ message: `${title}: ${e.message}`, actual: e.actual, expected: e.expected, operator: e.operator });
    }
  });
}
const roots: string[] = [];
after(() => {
  for (const r of roots) rmSync(r, { recursive: true, force: true });
});
const scratch = (tag: string): string => {
  const d = mkdtempSync(join(tmpdir(), `w604-${tag}-`));
  roots.push(d);
  return d;
};
const git = (repo: string, ...args: string[]): string => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const put = (repo: string, rel: string, text: string): void => {
  mkdirSync(dirname(join(repo, rel)), { recursive: true });
  writeFileSync(join(repo, rel), text);
};
const commitAll = (repo: string, msg: string): string => (git(repo, "add", "-A"), git(repo, "commit", "-qm", msg), git(repo, "rev-parse", "HEAD"));
const HOST_SCRIPTS = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "scripts");

/** The fixture's one wait: text the gate's child runs (a probe file or the slow checker), blocking it for `ms` milliseconds. */
// sleep-waiver: fixture -- injected latency: the fixture's child blocks for ms so the gate's timeouts and run seconds have a known floor
const hold = (ms: string): string => `Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${ms});`;
/** A test file that logs `<name> start|end <ms>` to $W604_EVENTS, sleeps $W604_SLEEP_<NAME> ms, and reads studio when $W604_READ_<NAME> is 1. */
const probe = (name: string, extra = ""): string =>
  [
    'import { appendFileSync, readFileSync } from "node:fs";',
    extra,
    `const ev = (s) => process.env.W604_EVENTS && appendFileSync(process.env.W604_EVENTS, \`${name} \${s} \${Date.now()}\\n\`);`,
    'ev("start");',
    `if (process.env.W604_READ_${name.toUpperCase()} === "1") readFileSync("studio/bisellium.yml", "utf8");`,
    hold(`Number(process.env.W604_SLEEP_${name.toUpperCase()} ?? 0)`),
    'ev("end");',
    "",
  ].join("\n");

const SHARED = "node --test --test-reporter=tap src/a.test.mjs src/r.test.mjs";
/**
 * The fixture: check and typecheck are `true`; test:suite holds one multi-file command (a, r) and one single-file command (c);
 * the series touches src/a.mjs (imported by a and c) and adds src/r.test.mjs, which reads studio/ and is in test:record.
 */
function world(o: { record?: string; checkMs?: number } = {}): { repo: string; events: string; run: (opts?: GateOptions & { perFileMs?: number }, env?: Record<string, string>) => Promise<number>; rows: () => string[][] } {
  const repo = mkdtempSync(join(tmpdir(), "w604-repo-"));
  roots.push(repo);
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.email", "fixture@example.invalid");
  git(repo, "config", "user.name", "Fixture");
  git(repo, "config", "commit.gpgsign", "false");
  put(repo, "package.json", JSON.stringify({ scripts: { test: "true", check: "true", typecheck: "true", "test:suite": `${SHARED} && node src/c.test.mjs`, "test:record": o.record ?? "node src/r.test.mjs" } }));
  put(repo, "studio/bisellium.yml", "bisellium: 1\n");
  put(repo, "src/a.mjs", "export const ok = true;\n");
  put(repo, "src/a.test.mjs", probe("a", 'import "./a.mjs";'));
  put(repo, "src/c.test.mjs", probe("c", 'import "./a.mjs";'));
  for (const s of ["record-reads.mjs", "ci-scope.mjs"]) {
    mkdirSync(join(repo, "scripts"), { recursive: true });
    copyFileSync(join(HOST_SCRIPTS, s), join(repo, "scripts", s));
  }
  // a reads check made slow by the fixture: the copied checker waits o.checkMs before it judges a trace
  if (o.checkMs !== undefined) {
    const f = join(repo, "scripts", "ci-scope.mjs");
    writeFileSync(f, `if (process.argv.includes("--check-reads")) ${hold(String(o.checkMs))}\n${readFileSync(f, "utf8")}`);
  }
  const base = commitAll(repo, "base");
  put(repo, "src/a.mjs", "export const ok = true; // the series\n");
  put(repo, "src/r.test.mjs", probe("r", 'readFileSync("studio/bisellium.yml", "utf8");'));
  commitAll(repo, "series");
  const side = scratch("side");
  const mbox = join(side, "series.mbox");
  writeFileSync(mbox, execFileSync("git", ["-C", repo, "format-patch", "--no-numbered", "--stdout", `${base}..HEAD`], { encoding: "utf8" }));
  const out = join(side, "gate.log");
  const events = join(side, "events.log");
  const run = async (opts: GateOptions & { perFileMs?: number } = {}, env: Record<string, string> = {}): Promise<number> => {
    const set = { W604_EVENTS: events, ...env };
    const keep = Object.keys(set).map((k) => [k, process.env[k]] as const);
    Object.assign(process.env, set);
    const error = console.error;
    console.error = () => undefined;
    try {
      return await runGate(["--opus", "W-1", "--worktree", repo, "--base", base, "--series", mbox, "--out", out], opts);
    } finally {
      console.error = error;
      for (const [k, v] of keep) if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  };
  const rows = (): string[][] => readFileSync(out, "utf8").split("\n").filter((l) => l !== "" && !l.startsWith("# ")).map((l) => l.split("\t"));
  return { repo, events, run, rows };
}
const brief = (rows: string[][]): string => rows.map(([exit, , kind, file]) => `${exit} ${kind} ${file}`).join(" | ");
const of = (rows: string[][], kind: string, file: string): string[] => rows.find((r) => r[2] === kind && r[3] === file) ?? [];
const events = (path: string): { name: string; at: string; ms: number }[] =>
  existsSync(path) ? readFileSync(path, "utf8").split("\n").filter((l) => l !== "").map((l) => l.split(" ")).map(([name, at, ms]) => ({ name: name!, at: at!, ms: Number(ms) })) : [];

row("W-604-b1 a shared command with a reads row runs once", async () => {
  const w = world();
  const exit = await w.run();
  assert.equal(exit, 0, `exit (rows ${brief(w.rows())})`);
  const starts = events(w.events).filter((e) => e.name === "a" && e.at === "start");
  assert.equal(starts.length, 1, "the shared command runs once for its test rows and its reads row");
});

row("W-604-b2 a shared command runs after the pool", async () => {
  const w = world();
  const exit = await w.run({}, { W604_SLEEP_C: "800" });
  assert.equal(exit, 0, `exit (rows ${brief(w.rows())})`);
  const ev = events(w.events);
  const cEnd = ev.find((e) => e.name === "c" && e.at === "end")?.ms ?? NaN;
  const sharedStart = Math.min(...ev.filter((e) => (e.name === "a" || e.name === "r") && e.at === "start").map((e) => e.ms));
  assert.ok(sharedStart >= cEnd, `the shared command starts after every pooled row ended (shared start ${sharedStart}, pooled end ${cEnd})`);
});

row("W-604-b3 a shared command's timeout is its files times the per-file cap", async () => {
  const w = world();
  const exit = await w.run({ rowTimeoutMs: 1000, perFileMs: 2500 }, { W604_SLEEP_A: "1500" });
  const rows = w.rows();
  assert.equal(exit, 0, `exit (rows ${brief(rows)})`);
  for (const [kind, file] of [["test", "src/a.test.mjs"], ["test", "src/r.test.mjs"], ["reads", "src/r.test.mjs"]] as const)
    assert.equal(of(rows, kind, file)[0], "0", `the ${kind} row ${file} runs within 2 x 2500 ms`);
  const short = world();
  assert.equal(await short.run({ rowTimeoutMs: 1000, perFileMs: 400 }, { W604_SLEEP_A: "1500" }), 1, "a run past its sized timeout fails the gate");
  assert.equal(of(short.rows(), "test", "src/a.test.mjs")[0], "124", `a run past its sized timeout is recorded 124 (rows ${brief(short.rows())})`);
});

row("W-604-b3 a shared command's timeout never exceeds the ceiling", () => {
  const two = "node --test src/a.test.mjs src/r.test.mjs";
  assert.equal(sharedTimeoutMs(two, SHARED_MAX_MS * 2, 120_000), SHARED_MAX_MS, "a row timeout past the ceiling is clamped to it");
  assert.equal(sharedTimeoutMs(two, 600_000, SHARED_MAX_MS), SHARED_MAX_MS, "files x per-file past the ceiling is clamped to it");
  assert.equal(sharedTimeoutMs(two, 600_000, 120_000), 600_000, "a small command keeps the row timeout");
});

row("W-604-b4 a shared command is exempt from the start budget", async () => {
  const w = world();
  const exit = await w.run({ budgetMs: 0 });
  const rows = w.rows();
  assert.equal(exit, 0, `exit (rows ${brief(rows)})`);
  assert.deepEqual(rows.map(([exit, , kind, file]) => `${exit} ${kind} ${file}`), ["deferred check -", "deferred typecheck -", "0 reads src/r.test.mjs", "0 test src/a.test.mjs", "deferred test src/c.test.mjs", "0 test src/r.test.mjs"], "the pooled rows are deferred, the shared rows run");
});

row("W-604-b5 every row of a shared command logs its run time", async () => {
  const w = world();
  const exit = await w.run({ pool: 1 }, { W604_SLEEP_A: "1200" });
  const rows = w.rows();
  assert.equal(exit, 0, `exit (rows ${brief(rows)})`);
  const secs = [of(rows, "reads", "src/r.test.mjs"), of(rows, "test", "src/a.test.mjs"), of(rows, "test", "src/r.test.mjs")].map((r) => Number(r[1]));
  for (const s of secs) assert.ok(s >= 1.2, `each shared row logs the run's own seconds, at least the 1.2 s pause (got ${secs.join(", ")})`);
  assert.equal(new Set(secs).size, 1, `the shared rows log one run time (got ${secs.join(", ")})`);
});

row("W-604-b5 the shared row's seconds exclude the reads check", async () => {
  const w = world({ checkMs: 3000 });
  const exit = await w.run({ pool: 1 }, { W604_SLEEP_A: "1200" });
  const rows = w.rows();
  assert.equal(exit, 0, `exit (rows ${brief(rows)})`);
  for (const r of [of(rows, "reads", "src/r.test.mjs"), of(rows, "test", "src/a.test.mjs"), of(rows, "test", "src/r.test.mjs")]) {
    assert.ok(Number(r[1]) >= 1.2, `the run's seconds include the 1.2 s pause (got ${r[1]})`);
    assert.ok(Number(r[1]) < 3, `the run's seconds do not include the 3 s reads check (got ${r[1]})`);
  }
});

row("W-604-b6 a reads row judges only the series' files", async () => {
  const w = world({ record: "node src/r.test.mjs && node src/old.test.mjs" });
  const exit = await w.run({}, { W604_READ_A: "1" });
  const rows = w.rows();
  assert.equal(of(rows, "reads", "src/r.test.mjs")[0], "0", `another file's test:record entry or unlisted read does not fail the series' reads row (rows ${brief(rows)})`);
  assert.equal(exit, 0, `exit (rows ${brief(rows)})`);
  const own = world({ record: "node src/old.test.mjs" });
  assert.equal(await own.run(), 1, "the series' own unlisted read fails the gate");
  assert.equal(of(own.rows(), "reads", "src/r.test.mjs")[0], "1", `the series' own unlisted read fails its reads row (rows ${brief(own.rows())})`);
});

// W-774 (D-295; leads' meet w774-presign-gate-meet-2034, Patron s189): the shared row's ceiling is D-294's first 75 minutes (amendment 1 raised GATE_TIMEOUT_MS to 90; D-295's ceiling stays), a
// stopgap until W-739 meets its <20 min suite bar on the box or W-756 gives per-host values. The concurrent next family is
// 19 files at 0e1f23ee; under ci on the 4-core box it ran 41-44 minutes, and past 1800 s alone on an idle box (kit 2035).
const FAMILY_19 = "node --test " + Array.from({ length: 19 }, (_, i) => "src/f" + i + ".test.ts").join(" ");
/** The doc comment right above `export const <name>` in the gate's source, its lines joined by spaces. */
const docAbove = (name: string): string => {
  const text = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "commands", "src", "presign-gate.ts"), "utf8");
  const body = new RegExp("/\\*\\*((?:(?!\\*/)[\\s\\S])*)\\*/\\s*export const " + name + " = ").exec(text)?.[1] ?? "";
  return body.replace(/\s*\n\s*\*\s*/g, " ").trim();
};
const ceilingDoc = (): string => docAbove("SHARED_MAX_MS");
const KILL_WHEN = "kill_when: W-739 meets its <20 min suite bar on the box, or W-756 gives per-host values.";

test("W-774-b3 behaviour 3: the shared row's ceiling is 75 minutes, a 19-file family reaches it, and its doc names D-295 and when the stopgap ends", () => {
  assert.equal(SHARED_MAX_MS, 75 * 60_000, "the shared row's ceiling is 75 minutes");
  assert.equal(sharedTimeoutMs(FAMILY_19, ROW_TIMEOUT_MS, PER_FILE_MS), 75 * 60_000, "a 19-file family's shared row runs under the 75-minute ceiling");
  const doc = ceilingDoc();
  assert.match(doc, /(?:^|\. )D-295: 75 minutes, the D-294 tests cap, /, "the ceiling's doc cites D-295 and the D-294 tests cap");
  const end = doc.slice(doc.indexOf(" kill_when: ") + 1);
  assert.equal(end, KILL_WHEN, "the ceiling's doc names when the stopgap ends");
  const perFile = docAbove("PER_FILE_MS");
  assert.equal(perFile.slice(perFile.indexOf(" kill_when: ") + 1), KILL_WHEN, "the per-file time's doc carries the same kill_when");
});

// W-797 (leads' meet 2462; studio/briefs/W-797.md): a shared row's timeout reads W-779's light-gate per-file cap table
// (LIGHT_FILE_MS, D-299 A): each file it names counts max(PER_FILE_MS, the file's cap), the sum at least the row timeout and
// at most SHARED_MAX_MS (D-295, unchanged). The 5-file command is W-795's pre-sign gate row, killed at 1200.0 s
// (W-795-spec-2454/draft/gate.log). The 3-file command is W-797's own first pre-sign gate row, killed at 720.1 s
// (W-797-spec-2465/draft/attempt3/gate.log); next-branch.test.ts runs 758 s alone (kit 2466) and the light-gate table gives
// it 1200 s (leads' meet 2467). Select with --test-name-pattern='^W-797-b1\s'.
const REVIEW = "packages/cli/src/next-review.test.ts";
const ROW_795 = `node --test --test-concurrency=20 --test-reporter=tap --import tsx ${REVIEW} packages/cli/src/next-spec.test.ts packages/cli/src/w430.test.ts packages/cli/src/w495.test.ts packages/cli/src/w558.test.ts`;
const ROW_797 = "node --test --test-concurrency=20 --test-reporter=tap --import tsx packages/cli/src/next-branch.test.ts packages/cli/src/w610.test.ts packages/cli/src/w699.test.ts";
const NO_TABLE_FILE = ROW_795.replace(REVIEW, "packages/cli/src/next-ladder.test.ts").replace("packages/cli/src/next-spec.test.ts", "packages/cli/src/w512.test.ts");
const FAMILY_19_REVIEW = FAMILY_19.replace("src/f0.test.ts", REVIEW);

test("W-797-b1 behaviour 1: a shared row naming a light-gate table file gets that file's cap in its sum", () => {
  assert.equal(sharedTimeoutMs(ROW_795, ROW_TIMEOUT_MS, PER_FILE_MS), 3_420_000, "the 5-file row naming next-review.test.ts and next-spec.test.ts gets 3 x 240 s + 1800 s + 900 s");
  assert.equal(sharedTimeoutMs(ROW_797, ROW_TIMEOUT_MS, PER_FILE_MS), 1_680_000, "the 3-file row naming next-branch.test.ts gets 1200 s + 2 x 240 s");
  assert.equal(sharedTimeoutMs(ROW_795, ROW_TIMEOUT_MS, PER_FILE_MS, () => undefined), 1_200_000, "with no table entry the same row gets files x 240 s");
  assert.equal(sharedTimeoutMs(ROW_795, ROW_TIMEOUT_MS, PER_FILE_MS, (f) => (f === REVIEW ? 100_000 : undefined)), 1_200_000, "a cap under the per-file time counts the per-file time");
  assert.equal(sharedTimeoutMs(FAMILY_19_REVIEW, ROW_TIMEOUT_MS, PER_FILE_MS), SHARED_MAX_MS, "the 19-file family naming next-review.test.ts still runs under the 75-minute ceiling");
  assert.equal(sharedTimeoutMs(NO_TABLE_FILE, ROW_TIMEOUT_MS, PER_FILE_MS), 1_200_000, "a 5-file row naming no table file is unchanged at files x 240 s");
  assert.equal(sharedTimeoutMs(`node --test ${REVIEW} src/a.test.mjs`, SHARED_MAX_MS * 2, PER_FILE_MS), SHARED_MAX_MS, "a row timeout past the ceiling is still clamped to it");
});
