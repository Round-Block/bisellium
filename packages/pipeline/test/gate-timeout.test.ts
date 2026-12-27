/**
 * W-142 behaviour 1: the gate timeout is one exported constant with headroom
 * over the slowest measured suite run. node:test TAP; selected by
 * `--test-name-pattern=W-142-b1`.
 *
 * W-466 adds two rows on the tests gate's log (`--test-name-pattern='^W-466-b1\s'`, `'^W-466-b2\s'`).
 * W-844 adds two rows on the failing TAP blocks a failed tests gate keeps and the order of its failing lines
 * (`--test-name-pattern='^W-844-b1\s'`, `'^W-844-b2\s'`).
 * W-738 added one row on the stopgap cap; W-774 replaces it with `--test-name-pattern='^W-774-b2\s'` (D-294, 75 minutes; amendment 1, 90 minutes).
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import * as pipeline from "../src/index.js";

// The slowest measured suite run: 11 min 09 s locally at master d8bf1fb
// (CI's slowest `npm test` step was 551 s, W-141's PR).
const SLOWEST_SUITE_MS = 669_000;

// W-774 (D-294): the ceiling was an hour, the certify mint's `ci` call (scripts/run-builder-host.mjs:850). The stopgap
// (75 minutes, 90 since D-294 amendment 1) passes it, so the ceiling is now certify's own job timeout, read from the workflow so the two cannot drift.
const certifyJobTimeoutMs = (): number => {
  const text = readFileSync(fileURLToPath(new URL("../../../.github/workflows/ci.yml", import.meta.url)), "utf8");
  const job = /^  certify:\n((?:(?!^  \S)[\s\S])*)/m.exec(text)?.[1] ?? "";
  const minutes = /^    timeout-minutes: (\d+)$/m.exec(job)?.[1];
  assert.ok(minutes, "certify's timeout-minutes is read from .github/workflows/ci.yml");
  return Number(minutes) * 60_000;
};

test("W-142-b1 behaviour 1: the gate timeout has 2x headroom over the slowest suite and stays within certify's job timeout", () => {
  const ms = pipeline.GATE_TIMEOUT_MS;
  assert.equal(typeof ms, "number");
  assert.ok(ms >= 2 * SLOWEST_SUITE_MS, `${ms} < ${2 * SLOWEST_SUITE_MS}`);
  const certify = certifyJobTimeoutMs();
  assert.ok(ms < certify, `${ms} >= ${certify}`);
});

// W-313 behaviour 1 (studio/briefs/W-313.md): a watched run is timed and never silent for long. The child moves on
// only when the test signals it, and the test signals only on the progress line that shows the child's last output.
const W313_CHILD = `process.on("SIGUSR1", () => process.stderr.write("beta \\u001b[31mred\\u001b[0m\\u0007 token=s3cr3t\\n"));
process.on("SIGUSR2", () => process.exit(3));
process.stdout.write("alpha " + process.pid + "\\n");
// an open listening socket keeps the child alive until the test signals it to exit
require("node:net").createServer().listen(0);
`;
const ISO = String.raw`\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z`;

test("W-313-b1 behaviour 1: a watched run prints its start, a progress line each interval naming its output size and last line, and its end, with the time", async () => {
  assert.equal(pipeline.PROGRESS_INTERVAL_MS, 60_000, "the progress line comes every minute");
  assert.equal(typeof pipeline.runWatched, "function", "the pipeline exports runWatched");
  const dir = mkdtempSync(join(tmpdir(), "w313-b1-"));
  try {
    const script = join(dir, "child.cjs");
    writeFileSync(script, W313_CHILD);
    const lines: string[] = [];
    const shape = new RegExp(`^L: running \\d+m\\d\\ds at ${ISO}, (\\d+) bytes of output, last line: (.*)$`);
    let pid = 0;
    let sent = 0;
    const write = (l: string): void => {
      lines.push(l);
      const last = shape.exec(l)?.[2] ?? "";
      const alpha = /^alpha (\d+)$/.exec(last);
      if (sent === 0 && alpha) {
        sent = 1;
        pid = Number(alpha[1]);
        process.kill(pid, "SIGUSR1");
      } else if (sent === 1 && last.startsWith("beta")) {
        sent = 2;
        process.kill(pid, "SIGUSR2");
      }
    };
    const r = await pipeline.runWatched(process.execPath, [script], { label: "L", cwd: dir, timeoutMs: 60_000, everyMs: 50, write });
    assert.equal(r.status, 3, "the child's exit status is returned");
    assert.equal(r.timedOut, false);
    assert.match(r.stdout, /^alpha \d+\n$/, "stdout is captured");
    assert.match(r.stderr, /^beta .*token=s3cr3t\n$/, "stderr is captured unredacted, as the gate log's redact then sees it");
    assert.match(lines[0] ?? "", new RegExp(`^L: start ${ISO}$`), `the first line is the start, with the time: ${JSON.stringify(lines)}`);
    assert.match(lines.at(-1) ?? "", new RegExp(`^L: end ${ISO} after \\d+m\\d\\ds, exited 3$`), `the last line is the end, with the time, the elapsed time and the exit: ${JSON.stringify(lines)}`);
    const progress = lines.slice(1, -1);
    for (const l of progress) assert.match(l, shape, "every middle line is a progress line");
    const seen = progress.map((l) => shape.exec(l)!.slice(1, 3));
    const alpha = r.stdout.length;
    const a = seen.findIndex(([n, last]) => Number(n) === alpha && last === r.stdout.trim());
    assert.ok(a !== -1, `a progress line names the output so far and its last line: ${JSON.stringify(seen)}`);
    const b = seen.findIndex(([n, last]) => Number(n) === alpha + Buffer.byteLength(r.stderr) && last === "beta red? token=***");
    assert.ok(b > a, `a later one names the stderr line, escapes dropped, a bell read as ?, a secret redacted: ${JSON.stringify(seen)}`);
    const count = lines.length;

    assert.equal(pipeline.progressLine(`one\r\n${"x ".repeat(150)}\n  \n`), `${"x ".repeat(100)}…`, "a long last line is cut to 200 characters");
    assert.equal(pipeline.progressLine("50%\r60%\r"), "60%", "a carriage return ends a line, as a progress bar redraws it");
    assert.equal(pipeline.progressLine(" \n\r "), undefined, "blank output has no last line");

    const hung: string[] = [];
    const t = await pipeline.runWatched(process.execPath, [script], { label: "H", cwd: dir, timeoutMs: 300, everyMs: 60_000, write: (l) => void hung.push(l) });
    assert.equal(t.timedOut, true, "a run past its timeout is killed");
    assert.equal(t.status, null);
    assert.match(hung.at(-1) ?? "", new RegExp(`^H: end ${ISO} after \\d+m\\d\\ds, timed out after 0\\.005m$`), `the end line says it timed out: ${JSON.stringify(hung)}`);
    assert.equal(lines.length, count, "no progress line after the end, through a later 300 ms run");

    const killed: string[] = [];
    const k = await pipeline.runWatched(process.execPath, ["-e", "process.kill(process.pid, 'SIGKILL')"], { label: "K", cwd: dir, timeoutMs: 60_000, write: (l) => void killed.push(l) });
    assert.equal(k.signal, "SIGKILL");
    assert.match(killed.at(-1) ?? "", /^K: end .* killed by SIGKILL$/, `the end line names the signal: ${JSON.stringify(killed)}`);

    const missing: string[] = [];
    const m = await pipeline.runWatched(join(dir, "no-such-bin"), [], { label: "M", cwd: dir, timeoutMs: 60_000, write: (l) => void missing.push(l) });
    assert.equal(m.error?.code, "ENOENT", "a spawn failure is returned");
    assert.match(missing.at(-1) ?? "", /^M: end .* failed to start: /, `the end line says it failed to start: ${JSON.stringify(missing)}`);

    const marker = join(dir, "spawned");
    for (const label of ["", " L", "L ", "a\nb", "a\u001b[2Jb", "a\u007fb", "a\u0085b", "a\u202eb", "a\u200bb"]) {
      const refused: string[] = [];
      const bad = await pipeline.runWatched(process.execPath, ["-e", `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "")`], { label, cwd: dir, timeoutMs: 60_000, write: (l) => void refused.push(l) });
      assert.equal(bad.error?.code, "EINVAL", `an invalid label is refused: ${JSON.stringify(label)}`);
      assert.equal(bad.status, null);
      assert.deepEqual(refused, [], `an invalid label is not echoed: ${JSON.stringify(label)}`);
      assert.ok(!existsSync(marker), `an invalid label spawns nothing: ${JSON.stringify(label)}`);
    }

    // a gate that passes its stream cap with a SIGTERM handler still exits 0: the cap error alone must fail the gate
    const loud = join(dir, "loud.cjs");
    writeFileSync(loud, 'process.on("SIGTERM", () => {});\nconst chunk = ("x".repeat(1023) + "\\n").repeat(1024);\nfor (let i = 0; i < 65; i++) process.stdout.write(chunk);\n');
    const logDir = join(dir, "ci");
    const gates = await pipeline.localPipeline.run({ opus: { id: "W-LOUD" } as never, repo: dir, commands: { tests: `exec ${JSON.stringify(process.execPath)} ${JSON.stringify(loud)}` }, treeHash: "0123456789abcdef0123456789abcdef01234567", logDir, now: new Date("2026-10-20T00:00:00Z"), studioDir: dir });
    assert.equal(gates.tests?.status, "failed", "ENOBUFS cannot pass");
    assert.match(readFileSync(join(dir, gates.tests?.evidence ?? "missing"), "utf8"), /ENOBUFS/, "the gate log names the cap error");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// W-466 (studio/briefs/W-466.md): the tests gate runs `node scripts/test-reads.mjs`, whose log keeps the last 200 lines of
// stdout then stderr. The fixture suite prints its failing row on stdout, then 400 lines on stderr, as the real suite does.
const SCRIPTS = fileURLToPath(new URL("../../../scripts/", import.meta.url));
const W466_SUITE = `const fs = require("node:fs");
fs.readFileSync(__dirname + "/studio/x.md");
const lines = JSON.parse(fs.readFileSync(__dirname + "/lines.json", "utf8"));
fs.writeSync(1, lines.map((l) => l + "\\n").join(""));
fs.writeSync(2, Array.from({ length: 400 }, (_, i) => "stderr noise " + (i + 1) + "\\n").join(""));
process.exitCode = Number(process.argv[2]);
`;

/** A scratch checkout holding scripts/test-reads.mjs and the two scripts it runs, `studio/x.md`, and a package.json whose
 *  `test` and `test:record` read it, print `lines` on stdout and 400 lines on stderr, and exit `code` (W-335's shape). */
function w466Checkout(lines: string[], code: number): string {
  const dir = mkdtempSync(join(tmpdir(), "w466-"));
  mkdirSync(join(dir, "scripts"));
  for (const name of ["test-reads.mjs", "record-reads.mjs", "ci-scope.mjs"]) copyFileSync(join(SCRIPTS, name), join(dir, "scripts", name));
  mkdirSync(join(dir, "studio"));
  writeFileSync(join(dir, "studio", "x.md"), "x\n");
  writeFileSync(join(dir, "w466.test.cjs"), W466_SUITE);
  writeFileSync(join(dir, "lines.json"), JSON.stringify(lines));
  const test = `node w466.test.cjs ${code}`;
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "w466", private: true, scripts: { test, "test:record": test } }));
  return dir;
}

/** npm's update notice is its own stderr, printed on some runs and not others. */
const QUIET_NPM = { npm_config_update_notifier: "false" };

async function w466Gate(dir: string): Promise<{ status: string | undefined; log: string }> {
  const logDir = join(dir, "studio", "ci");
  const gates = await pipeline.localPipeline.run({ opus: { id: "W-466" } as never, repo: dir, commands: { tests: "node scripts/test-reads.mjs" }, commandEnv: { tests: QUIET_NPM }, treeHash: "0123456789abcdef0123456789abcdef01234567", logDir, now: new Date("2026-10-30T00:00:00Z"), studioDir: join(dir, "studio") });
  return { status: gates.tests?.status, log: readFileSync(join(dir, "studio", gates.tests?.evidence ?? "missing"), "utf8") };
}

test("W-466-b1 behaviour 1: a failing tests gate's log ends with the suite's failing lines and its last stdout lines, however loud its stderr", async () => {
  const dirs: string[] = [];
  try {
    const passing = Array.from({ length: 300 }, (_, i) => `ok ${i + 1} - passing row ${i + 1}`);
    const failingLines = ["not ok 301 - W-466 fixture: the failing row", "FAIL  house harness row          detail", "  \u2716 spec reporter row (1.2ms)", "\u2139 fail 1", "# fail 1"];
    const notFailing = ["  ---", "  error: 'boom'", "  ...", "# fail 0", "\u2139 fail 0", "  ok 302 - an indented ok", "xnot ok 1 - a glued word", "PASS  house harness row", "FAILED is a word"];
    const lines = ["TAP version 13", ...passing, failingLines[0]!, ...notFailing.slice(0, 3), ...failingLines.slice(1), ...notFailing.slice(3)];
    const one = w466Checkout(lines, 1);
    dirs.push(one);
    const gate = await w466Gate(one);
    assert.equal(gate.status, "failed", "the failing suite fails the gate");
    assert.ok(gate.log.includes("\nnot ok 301 - W-466 fixture: the failing row\n"), "the gate log names the failing row");
    const expected = [`--- npm test failed (exit 1): its last 5 of 5 failing lines on stdout ---`, ...failingLines, "--- npm test: its last 50 lines of stdout ---", ...lines.slice(-50)];
    assert.deepEqual(gate.log.trimEnd().split("\n").slice(-expected.length), expected, "the log ends with the failing lines in order and the last 50 stdout lines");
    assert.ok(gate.log.lastIndexOf("\nstderr noise 400\n") < gate.log.lastIndexOf(`\n${expected[0]}\n`), "the blocks follow the suite stderr");

    // more failing lines than the block keeps: the last 50, and the header counts them all
    const many = Array.from({ length: 120 }, (_, i) => `not ok ${i + 1} - row ${i + 1}`);
    const two = w466Checkout(["TAP version 13", ...many, "# fail 120"], 1);
    dirs.push(two);
    const capped = await w466Gate(two);
    assert.equal(capped.status, "failed");
    assert.ok(capped.log.includes(`\n--- npm test failed (exit 1): its last 50 of 121 failing lines on stdout ---\n${[...many.slice(-49), "# fail 120"].join("\n")}\n--- npm test: its last 50 lines of stdout ---\n`), "the last 50 failing lines, counted out of all 121");
    assert.ok(!capped.log.includes("not ok 71 - row 71\n"), "an earlier failing line is not kept");

    // a passing suite: stdout passes through whole, and stderr ends with the guard, as before
    const three = w466Checkout(lines, 0);
    dirs.push(three);
    const env: NodeJS.ProcessEnv = { ...process.env, ...QUIET_NPM };
    for (const key of ["NODE_OPTIONS", "BISELLIUM_RECORD_READS", "BISELLIUM_RECORD_ROOT", "BISELLIUM_RECORD_OWNER"]) delete env[key];
    const green = spawnSync(process.execPath, [join(three, "scripts", "test-reads.mjs")], { cwd: three, env, encoding: "utf8" });
    assert.equal(green.status, 0, "a passing suite passes");
    assert.equal(green.stdout.slice(green.stdout.indexOf("TAP version 13\n")), `${lines.join("\n")}\n`, "its stdout passes through whole");
    assert.doesNotMatch(green.stderr, /--- npm test/, "a passing suite repeats nothing");
    assert.match(green.stderr.split("\n").slice(-3).join("\n"), /^test-reads: node scripts\/ci-scope\.mjs --check-reads \S+\nrecord_reads=ok\n$/, "its stderr ends with the guard, as before");
  } finally {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  }
});

// W-844 (D-314; meet w844-capture-meet-3201 point 2; L-443): W-823's 12-24 log (lines 146-152) kept only `not ok 87`, read
// "existing candidate regression" first, and kept no assertion. The fixture: 300 passing rows with a fixture's four
// spec-reporter lines among them, a nested subtest's failing block, the failing row's 11-line block, 60 more passing rows
// (so both blocks are outside W-466's 50-line stdout tail), and a block stdout ends inside, never closed by its `...`.
const W844_MISLABEL = ["✖ existing candidate regression (2.513891ms)", "ℹ fail 1", "✖ failing tests:", "✖ existing candidate regression (2.513891ms)"];
const W844_NESTED = ["    not ok 1 - W-844 fixture: a nested subtest", "      ---", "      error: 'the nested assertion failed'", "      ..."];
const W844_BLOCK = [
  "not ok 301 - W-844 fixture: the failing row",
  "  ---",
  "  duration_ms: 1.5",
  "  type: 'test'",
  "  location: '/repo/packages/fixture.test.ts:3:13'",
  "  failureType: 'testCodeFailure'",
  "  error: 'the W-844 fixture assertion failed'",
  "  code: 'ERR_ASSERTION'",
  "  stack: |-",
  "    TestContext.<anonymous> (/repo/packages/fixture.test.ts:9:12)",
  "  ...",
];
const W844_UNCLOSED = ["not ok 362 - W-844 fixture: an unclosed row", "  ---", "  error: 'stdout ended inside this block'"];
const w844Lines = (): string[] => {
  const passing = Array.from({ length: 300 }, (_, i) => `ok ${i + 1} - passing row ${i + 1}`);
  const after = Array.from({ length: 60 }, (_, i) => `ok ${i + 302} - passing row ${i + 302}`);
  return ["TAP version 13", ...passing.slice(0, 200), ...W844_MISLABEL, ...passing.slice(200), "# Subtest: W-844 fixture: the failing row", "    # Subtest: W-844 fixture: a nested subtest", ...W844_NESTED, ...W844_BLOCK, ...after, ...W844_UNCLOSED];
};

test("W-844-b1 behaviour 1: a failed tests gate's log keeps the last three failing TAP blocks whole, each cut to 30 lines, under their own header ahead of W-466's", async () => {
  const dirs: string[] = [];
  try {
    const one = w466Checkout(w844Lines(), 1);
    dirs.push(one);
    const gate = await w466Gate(one);
    assert.equal(gate.status, "failed", "the failing suite fails the gate");
    const log = gate.log.split("\n");
    const blocks = ["--- npm test failed (exit 1): its last 3 of 3 failing TAP blocks on stdout ---", ...W844_NESTED, ...W844_BLOCK, ...W844_UNCLOSED, "--- npm test failed (exit 1): its last 7 of 7 failing lines on stdout ---"];
    const at = log.indexOf(blocks[0]!);
    assert.deepEqual(log.slice(at, at + blocks.length), blocks, "the gate log keeps the failing TAP blocks whole, nested and unclosed too, under their own header ahead of W-466's");

    // four blocks, the second 40 lines long: the last three kept, the long one cut to its first 30 lines and a count line
    const long = ["not ok 2 - W-844 fixture: a long block", "  ---", ...Array.from({ length: 37 }, (_, i) => `  stack line ${i + 1}`), "  ..."];
    const short = (n: number): string[] => [`not ok ${n} - W-844 fixture: row ${n}`, "  ---", `  error: 'row ${n} failed'`, "  ..."];
    const two = w466Checkout(["TAP version 13", ...short(1), ...long, ...short(3), ...short(4), "# fail 4"], 1);
    dirs.push(two);
    const capped = await w466Gate(two);
    assert.equal(capped.status, "failed", "the capped suite fails the gate");
    const kept = ["--- npm test failed (exit 1): its last 3 of 4 failing TAP blocks on stdout ---", ...long.slice(0, 30), "  ... 10 more lines of this block not kept", ...short(3), ...short(4), "--- npm test failed (exit 1): its last 5 of 5 failing lines on stdout ---"];
    const cut = capped.log.split("\n");
    const from = cut.indexOf(kept[0]!);
    assert.deepEqual(cut.slice(from, from + kept.length), kept, "only the last three blocks are kept, one over 30 lines cut to 30 lines and a count line");
  } finally {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  }
});

test("W-844-b2 behaviour 2: a failed tests gate's failing lines name the top-level TAP rows first, then the other lines, each in stdout order", async () => {
  const dirs: string[] = [];
  try {
    const dir = w466Checkout(w844Lines(), 1);
    dirs.push(dir);
    const gate = await w466Gate(dir);
    assert.equal(gate.status, "failed", "the failing suite fails the gate");
    const log = gate.log.split("\n");
    const failing = ["--- npm test failed (exit 1): its last 7 of 7 failing lines on stdout ---", W844_BLOCK[0]!, W844_UNCLOSED[0]!, ...W844_MISLABEL, W844_NESTED[0]!, "--- npm test: its last 50 lines of stdout ---"];
    const at = log.indexOf(failing[0]!);
    assert.deepEqual(log.slice(at, at + failing.length), failing, "the failing lines name the TAP rows first, then the others in stdout order");
  } finally {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  }
});

// W-844 (Sol spec review round 2, advisory 1): `not ok` opens a block only when its number is whole digits.
test("W-844 advisory 1: a malformed `not ok 1garbage` pseudo-row opens no failing TAP block", async () => {
  const dirs: string[] = [];
  try {
    const row = ["not ok 2 - W-844 fixture: a real row", "  ---", "  error: 'row 2 failed'", "  ..."];
    const dir = w466Checkout(["TAP version 13", "not ok 1garbage - W-844 fixture: not a TAP row", "  ---", "  error: 'not a block'", "  ...", ...row, "# fail 1"], 1);
    dirs.push(dir);
    const gate = await w466Gate(dir);
    assert.equal(gate.status, "failed", "the failing suite fails the gate");
    const log = gate.log.split("\n");
    const kept = ["--- npm test failed (exit 1): its last 1 of 1 failing TAP blocks on stdout ---", ...row];
    const at = log.indexOf(kept[0]!);
    assert.deepEqual(log.slice(at, at + kept.length), kept, "only the whole-digit row opens a block, and its block is not the pseudo-row's");
  } finally {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  }
});

test("W-466-b2 behaviour 2: no-vendor.test.mjs's row-3 fixture reports on its own piped stderr, asserted there, and none of it reaches the suite's stderr", () => {
  const r = spawnSync(process.execPath, [join(SCRIPTS, "no-vendor.test.mjs"), "9"], { encoding: "utf8", timeout: 120_000 });
  assert.equal(r.status, 0, "behaviour 9 passes");
  assert.doesNotMatch(r.stderr, /row3-violation|vendor-spend violation/, "none of the row 3 sentinel report reaches the stderr of behaviour 9");
  const report = "vendor-sentinel: 1 vendor-spend violation(s) detected:\n  row3-violation\n";
  assert.ok(r.stdout.split("\n").includes(`PASS  [9] row 3 (W-466): A's own stderr, piped, is exactly its sentinel report of the violation ${JSON.stringify(report)}`), "behaviour 9 asserts the row 3 report on its own pipe, exactly");
});

// W-774 (D-294; leads' meet suite-cap-meet-2028 item (a), Patron s188): the tests cap is 75 minutes on every host, a
// stopgap until W-739 meets its <20 min suite bar on the box, with per-host values W-756's. It replaces W-738-b1's 45
// minutes. Measured: hosted CI's slowest tests gate is certify run 45530514297's 38m12s (W-738); on the 4-vCPU box,
// W-761's ci tests gate ran about 53 minutes and its process tree to 69m53s at the longest (W-774 draft 1, diagnosis).
// D-294 amendment 1 (meet 2333, Patron s232): 90 minutes; W-792's tests gate measured 64m23s on 12-05 and projects to about
// 76-78 minutes at 88d1b87e.
const SLOWEST_CI_TESTS_GATE_MS = (38 * 60 + 12) * 1000;
const SLOWEST_BOX_TESTS_TREE_MS = (69 * 60 + 53) * 1000;
const W792_PROJECTED_TESTS_GATE_MS = 78 * 60_000;
/** The doc comment right above `export const GATE_TIMEOUT_MS` in the pipeline's source, its lines joined by spaces. */
const capDoc = (): string => {
  const text = readFileSync(fileURLToPath(new URL("../src/index.ts", import.meta.url)), "utf8");
  const body = /\/\*\*((?:(?!\*\/)[\s\S])*)\*\/\s*export const GATE_TIMEOUT_MS = /.exec(text)?.[1] ?? "";
  return body.replace(/\s*\n\s*\*\s*/g, " ").trim();
};

test("W-774-b2 behaviour 2: the gate timeout is 90 minutes on every host, above the slowest measured tests gates, and its doc names D-294, W-756 and when the stopgap ends", () => {
  const ms = pipeline.GATE_TIMEOUT_MS;
  assert.equal(ms, 90 * 60_000, "the gate timeout is 90 minutes");
  assert.ok(ms > SLOWEST_CI_TESTS_GATE_MS, `${ms} <= ${SLOWEST_CI_TESTS_GATE_MS}: the cap is not above the slowest measured CI tests gate`);
  assert.ok(ms > SLOWEST_BOX_TESTS_TREE_MS, `${ms} <= ${SLOWEST_BOX_TESTS_TREE_MS}: the cap is not above the box's longest measured tests run`);
  assert.ok(ms > W792_PROJECTED_TESTS_GATE_MS, `${ms} <= ${W792_PROJECTED_TESTS_GATE_MS}: the cap is not above W-792's projected tests gate`);
  assert.ok(ms < certifyJobTimeoutMs(), `${ms} >= certify's job timeout: the cap does not fit inside the job`);
  const doc = capDoc();
  assert.match(doc, /(?:^|\. )D-294: 90 minutes on every host, /, "the cap's doc cites D-294 and the value on every host");
  assert.match(doc, / until W-756 gives per-host values\.(?: |$)/, "the cap's doc names W-756 for the per-host values");
  const end = doc.slice(doc.indexOf(" kill_when: ") + 1);
  assert.equal(end, "kill_when: W-739 meets its <20 min suite bar on the box.", "the cap's doc names when the stopgap ends");
});
