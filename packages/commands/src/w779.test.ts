/**
 * W-779 (studio/briefs/W-779.md, D-299 A): the light gates' per-file cap. LIGHT_GATE_TIMEOUT_MS (600 s) stays the
 * default; the exact-path table LIGHT_FILE_MS gives packages/cli/src/next-review.test.ts 1800 s, under the ceiling
 * LIGHT_MAX_MS (b1). A table file's command binds its cap into line 2 as `<cmd> #timeout=1800s`, every other command
 * is as before, and runLightGates and admitLightGates compute one plan from the command (b2). Each log block prints its
 * cap; a timeout reads `exit: 124 (timed out at <s> s: <file>)`, and only ETIMEDOUT is 124; a LightCap outside its domain
 * is refused before any spawn and by a direct lightExit (b3, spec r2 finding 1). A light_gates entry holding #timeout= is
 * refused (b2, review r1 finding 2); a non-ETIMEDOUT error with status 124 is exit 1 (b3, review r1 finding 1). No row runs the real
 * next-review.test.ts: the fixture repository under the OS temp directory holds a one-line stub at that path. Select
 * one behaviour with --test-name-pattern='^W-779-b<k>\s'.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { after, test } from "node:test";
import { commandLine } from "@bisellium/shim";

/** One row; its failing assertion's message is the pin the brief names, as written (no title prefix). */
function row(name: string, body: () => void | Promise<void>): void {
  test(name, { timeout: 120_000 }, body);
}
/** The module as a record, so a row reads a name the base does not export as undefined (an assertion), never a load error. */
const lightGates = async (): Promise<Record<string, unknown>> => (await import("./light-gates.js")) as Record<string, unknown>;

const OPUS = "W-900";
const REVIEW = "packages/cli/src/next-review.test.ts";
const PLAIN = "packages/a/plain.test.ts";
const GATE = "node -e 0";
const REVIEW_CMD = `node --test-reporter=tap --import tsx ${REVIEW} #timeout=1800s`;
const PLAIN_CMD = `node --test-reporter=tap --import tsx ${PLAIN}`;
/** Input domain record 6 (brief revision 3): the refusal of a light_gates entry holding #timeout=; it names the entry's index, never the entry. */
const NO_CAP = (n: number): string => `bisellium.yml#light_gates entry ${n} holds #timeout=; a manifest command cannot bind a cap (W-779)`;
const BRIEF = `## Files owned\n\n- \`${REVIEW}\`: a stub here\n- \`${PLAIN}\`: a stub\n`;
type Cap = { ms: number; subject: string };
type Commands = (manifest: Record<string, unknown>, studioRel: string, brief: string) => string[] | { error: string };
type Run = (studio: string, opus: string, commands: string[], capOf?: (c: string) => Cap) => { rel: string; exitCode: number } | { error: string };

const roots: string[] = [];
after(() => {
  for (const r of roots) rmSync(r, { recursive: true, force: true });
});
const ENV = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" };
const git = (cwd: string, args: string[]): string => {
  const r = spawnSync("git", args, { cwd, env: ENV, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
};
/** This checkout's node_modules, linked (git-ignored) into the fixture so `--import tsx` resolves there. */
const NODE_MODULES = resolve(dirname(fileURLToPath(import.meta.url)), "../../../node_modules");
/**
 * A scratch repository at the OS temp directory: officina `studio`, light_gates `gates` ([GATE]), the brief naming REVIEW and
 * PLAIN, each a one-test stub (never the real next-review.test.ts), committed clean.
 */
function fixture(gates: string[] = [GATE]): { repo: string; studio: string } {
  const repo = mkdtempSync(join(tmpdir(), "w779-"));
  roots.push(repo);
  git(repo, ["init", "-q", "-b", "master"]);
  const studio = join(repo, "studio");
  mkdirSync(join(studio, "briefs"), { recursive: true });
  writeFileSync(join(studio, "bisellium.yml"), `light_gates:\n${gates.map((g) => `  - '${g}'\n`).join("")}source_excludes: [ci]\n`);
  writeFileSync(join(studio, "briefs", `${OPUS}.md`), BRIEF);
  for (const f of [REVIEW, PLAIN]) {
    mkdirSync(join(repo, dirname(f)), { recursive: true });
    writeFileSync(join(repo, f), 'import { test } from "node:test";\ntest("stub", () => {});\n');
  }
  writeFileSync(join(repo, ".gitignore"), "node_modules\n");
  symlinkSync(NODE_MODULES, join(repo, "node_modules"));
  git(repo, ["add", "-A"]);
  git(repo, ["commit", "-q", "-m", "init"]);
  return { repo, studio };
}
/** The light log's lines at `rel` under the fixture officina. */
const logLines = (studio: string, rel: string): string[] => readFileSync(join(studio, rel), "utf8").split("\n");
/** The two lines after a command's `$ <command>` line in a log body. */
const blockAfter = (lines: string[], c: string): string[] => {
  const at = lines.indexOf(`$ ${c}`);
  return at === -1 ? [`no block for ${c}`] : lines.slice(at + 1, at + 3);
};

row("W-779-b1 the light-gate caps: the default, the next-review entry, the ceiling", async () => {
  const lg = await lightGates();
  assert.deepEqual(lg["LIGHT_FILE_MS"], { [REVIEW]: 1_800_000, "packages/cli/src/next-branch.test.ts": 1_200_000, "packages/cli/src/next-done.test.ts": 1_200_000, "packages/cli/src/next-spec.test.ts": 900_000 }, "the table is exactly the next-review entry at 1800 s, the next-branch entry at 1200 s (W-797), the next-done entry at 1200 s (meet 2541) and the next-spec entry at 900 s (meet 3463)");
  assert.equal(lg["LIGHT_GATE_TIMEOUT_MS"], 600_000, "the default stays 600 s");
  assert.equal(lg["LIGHT_MAX_MS"], 1_800_000, "the ceiling is 1800 s");
  assert.ok(Object.isFrozen(lg["LIGHT_FILE_MS"]), "the table is frozen");
  for (const [file, ms] of Object.entries(lg["LIGHT_FILE_MS"] as Record<string, number>)) {
    assert.ok(Number.isInteger(ms / 1000) && ms > (lg["LIGHT_GATE_TIMEOUT_MS"] as number), `${file}: a whole number of seconds above the default (${ms})`);
    assert.ok(ms <= (lg["LIGHT_MAX_MS"] as number), `${file}: at or under the ceiling (${ms})`);
  }
});

row("W-779-b2 a table file's command binds its cap; every other command is as before", async () => {
  const lg = await lightGates();
  const commands = lg["lightGateCommands"] as Commands;
  assert.deepEqual(commands({ light_gates: [GATE] }, "studio", BRIEF), [GATE, REVIEW_CMD, PLAIN_CMD], "the table file's command carries #timeout=1800s");
  // a command at the default hashes exactly as before W-779: the strings, and so line 2's digest, are unchanged
  assert.deepEqual(commands({ light_gates: [GATE] }, "studio", `## Files owned\n\n- \`${PLAIN}\`\n`), [GATE, PLAIN_CMD], "an unlisted file's command is unchanged");
  assert.equal(commandLine([GATE, PLAIN_CMD]), "command: sha256:cfce9d331c8e9c86c27171362bcf80b7b581aa9cc60a59f89f166ba12209f5e7", "a default plan's line 2 is master's");
  const cap = lg["lightGateCap"] as ((c: string) => Cap) | undefined;
  assert.equal(typeof cap, "function", "light-gates.ts exports lightGateCap, the one cap the run reads");
  const of = cap as (c: string) => Cap;
  assert.deepEqual(of(REVIEW_CMD), { ms: 1_800_000, subject: REVIEW }, "the bound table command runs under 1800 s");
  assert.deepEqual(of(PLAIN_CMD), { ms: 600_000, subject: PLAIN }, "an unlisted file runs under the default");
  assert.deepEqual(of(GATE), { ms: 600_000, subject: GATE }, "a manifest command runs under the default");
  assert.equal(of(`node --test-reporter=tap --import tsx ${REVIEW}`).ms, 600_000, "the table file without its bound cap runs under the default");
  assert.equal(of(`node --test-reporter=tap --import tsx ${REVIEW} #timeout=3600s`).ms, 600_000, "a cap the table does not give is not honoured");
  assert.equal(of(`${GATE} #timeout=1800s`).ms, 600_000, "a manifest command naming a cap runs under the default");
});
row("W-779-b2 runLightGates and admitLightGates compute one plan", async () => {
  const lg = await lightGates();
  const { repo, studio } = fixture();
  const cmds = (lg["currentLightCommands"] as (s: string, o: string) => string[] | { error: string })(studio, OPUS);
  assert.deepEqual(cmds, [GATE, REVIEW_CMD, PLAIN_CMD], "the plan read at HEAD binds the table cap");
  const run = (lg["runLightGates"] as Run)(studio, OPUS, cmds as string[]);
  assert.ok(!("error" in run) && run.exitCode === 0, `the light gates run on the stubs: ${JSON.stringify(run)}`);
  const rel = (run as { rel: string }).rel;
  assert.equal(logLines(studio, rel)[1], commandLine(cmds as string[]), "line 2 binds the plan with its cap");
  git(repo, ["add", "-A"]);
  git(repo, ["commit", "-q", "-m", "the light log"]);
  const admit = lg["admitLightGates"] as (s: string, o: string) => { ok: boolean; error?: string };
  assert.deepEqual(admit(studio, OPUS), { ok: true }, "the admission recomputes the same plan");
  // a log run for the plan without the bound cap (the default for every command) is another plan
  const unbound = (lg["runLightGates"] as Run)(studio, OPUS, [GATE, `node --test-reporter=tap --import tsx ${REVIEW}`, PLAIN_CMD]);
  assert.ok(!("error" in unbound) && unbound.exitCode === 0, `the unbound plan runs: ${JSON.stringify(unbound)}`);
  git(repo, ["add", "-A"]);
  git(repo, ["commit", "-q", "-m", "an unbound light log"]);
  const refused = admit(studio, OPUS);
  assert.ok(!refused.ok && /was not run for the current light-gate commands/.test(refused.error ?? ""), `a log of the unbound plan is refused: ${JSON.stringify(refused)}`);
});

row("W-779-b2 a light_gates entry holding #timeout= is refused", async () => {
  const lg = await lightGates();
  const commands = lg["lightGateCommands"] as Commands;
  // review r1 finding 2: REVIEW_CMD in light_gates ran under 1800 s, since lightGateCap reads the command string alone
  assert.deepEqual(commands({ light_gates: [GATE, REVIEW_CMD] }, "studio", BRIEF), { error: NO_CAP(2) }, "REVIEW_CMD itself in light_gates is refused");
  assert.deepEqual(commands({ light_gates: [`${GATE} #timeout=1800s`, GATE] }, "studio", BRIEF), { error: NO_CAP(1) }, "a manifest command naming a cap is refused");
  assert.deepEqual(commands({ light_gates: ["ls {studio} #timeout=1s"] }, "studio", BRIEF), { error: 'bisellium.yml#light_gates entry 1 holds {studio}; name the officina path as "$BISELLIUM_STUDIO" (D-196)' }, "the {studio} check comes first");
  const { repo, studio } = fixture([GATE, REVIEW_CMD]);
  assert.deepEqual((lg["currentLightCommands"] as (s: string, o: string) => string[] | { error: string })(studio, OPUS), { error: NO_CAP(2) }, "currentLightCommands returns the refusal");
  // the plan the r1 build's lightGateCommands gave for this manifest: a log of it was admitted, the entry at 1800 s
  const run = (lg["runLightGates"] as Run)(studio, OPUS, [GATE, REVIEW_CMD, REVIEW_CMD, PLAIN_CMD]);
  assert.ok(!("error" in run) && run.exitCode === 0, `the light gates run on the stubs: ${JSON.stringify(run)}`);
  git(repo, ["add", "-A"]);
  git(repo, ["commit", "-q", "-m", "the light log"]);
  assert.deepEqual((lg["admitLightGates"] as (s: string, o: string) => unknown)(studio, OPUS), { ok: false, error: `${OPUS}: ${NO_CAP(2)}` }, "admitLightGates refuses");
});

row("W-779-b3 each block prints its cap; a timeout names the cap and the file", async () => {
  const lg = await lightGates();
  const { studio } = fixture();
  const run = (lg["runLightGates"] as Run)(studio, OPUS, [GATE, REVIEW_CMD, PLAIN_CMD]);
  assert.ok(!("error" in run) && run.exitCode === 0, `the light gates run on the stubs: ${JSON.stringify(run)}`);
  const lines = logLines(studio, (run as { rel: string }).rel);
  assert.deepEqual(blockAfter(lines, REVIEW_CMD), ["cap: 1800 s", "exit: 0"], "the table file's block prints its 1800 s cap");
  assert.deepEqual(blockAfter(lines, GATE), ["cap: 600 s", "exit: 0"], "a manifest command's block prints the default");
  assert.deepEqual(blockAfter(lines, PLAIN_CMD), ["cap: 600 s", "exit: 0"], "an unlisted file's block prints the default");
  // a cap the run is given is the one the command runs under: a 0.3 s cap ends a 3 s command as a timeout
  const short = (lg["runLightGates"] as Run)(studio, OPUS, ["sleep 3"], () => ({ ms: 300, subject: REVIEW }));
  assert.ok(!("error" in short) && short.exitCode === 124, `a timed-out command is exit 124: ${JSON.stringify(short)}`);
  const timed = logLines(studio, (short as { rel: string }).rel);
  assert.equal(timed[2], "exit code: 124", "the log's line 3 is the timeout's exit");
  assert.deepEqual(blockAfter(timed, "sleep 3"), ["cap: 0.3 s", `exit: 124 (timed out at 0.3 s: ${REVIEW})`], "the timeout line names the cap and the file");
  // the plain exit-124 limit (brief revision 3): a command that itself exits 124 stops the run as 124, and only a timeout prints a timeout line
  const own = (lg["runLightGates"] as Run)(studio, OPUS, ["exit 124"]);
  assert.ok(!("error" in own) && own.exitCode === 124, `a command's own exit 124 stops the run as 124: ${JSON.stringify(own)}`);
  assert.deepEqual(blockAfter(logLines(studio, (own as { rel: string }).rel), "exit 124"), ["cap: 600 s", "exit: 124"], "a command's own exit 124 prints no timeout line");
});
row("W-779-b3 124 only on ETIMEDOUT; another spawn error keeps its own text", async () => {
  const lg = await lightGates();
  const exit = lg["lightExit"] as ((r: unknown, c: Cap) => { code: number; line: string }) | undefined;
  assert.equal(typeof exit, "function", "light-gates.ts exports lightExit, the one exit line");
  const of = exit as (r: unknown, c: Cap) => { code: number; line: string };
  const timedOut = spawnSync("sleep", ["3"], { encoding: "utf8", timeout: 100 });
  assert.equal((timedOut.error as NodeJS.ErrnoException | undefined)?.code, "ETIMEDOUT", "the probe times out");
  assert.deepEqual(of(timedOut, { ms: 1_800_000, subject: REVIEW }), { code: 124, line: `exit: 124 (timed out at 1800 s: ${REVIEW})` }, "the D-299 timeout line");
  const noBufs = spawnSync("sh", ["-c", "printf %0100d 0"], { encoding: "utf8", maxBuffer: 10 });
  assert.equal((noBufs.error as NodeJS.ErrnoException | undefined)?.code, "ENOBUFS", "the probe overflows its buffer");
  assert.deepEqual(of(noBufs, { ms: 600_000, subject: GATE }), { code: 1, line: "exit: 1 (spawnSync sh ENOBUFS)" }, "ENOBUFS is exit 1 with its own text, never 124 or 0");
  // review r1 finding 1: an error other than ETIMEDOUT whose status is 124 (a stubbed ENOBUFS) is never 124
  const noBufs124 = { error: Object.assign(new Error("spawnSync sh ENOBUFS"), { code: "ENOBUFS" }), status: 124 };
  assert.deepEqual(of(noBufs124, { ms: 600_000, subject: GATE }), { code: 1, line: "exit: 1 (spawnSync sh ENOBUFS)" }, "a non-ETIMEDOUT error with status 124 is exit 1 with its own text, never 124");
  assert.deepEqual(of({ error: undefined, status: 3 }, { ms: 600_000, subject: GATE }), { code: 3, line: "exit: 3" }, "a plain exit is as before");
  assert.deepEqual(of({ error: undefined, status: null }, { ms: 600_000, subject: GATE }), { code: 1, line: "exit: 1" }, "a signal with no status is exit 1, as before");
  assert.deepEqual(of({ error: undefined, status: 124 }, { ms: 600_000, subject: GATE }), { code: 124, line: "exit: 124" }, "a command's own exit 124 is exit: 124 with no timeout text");
});
row("W-779-b3 an invalid LightCap is refused before spawn and by a direct lightExit", async () => {
  const lg = await lightGates();
  const { repo, studio } = fixture();
  const run = lg["runLightGates"] as Run;
  const mark = join(repo, "spawned");
  // spec r2 finding 1: a cap over the ceiling ran, printed `cap: 1800000.001 s` and exited 0
  const over = run(studio, OPUS, ["touch spawned"], () => ({ ms: 1_800_001, subject: REVIEW }));
  assert.ok("error" in over && /^light-gate command 1 has an invalid cap \([^\r\n]+\); nothing ran \(W-779\)$/.test(over.error) && !existsSync(mark), `an over-ceiling cap is refused before spawn: ${JSON.stringify(over)}`);
  const malformed = run(studio, OPUS, ["touch spawned"], () => ({ ms: 300, subject: `${REVIEW}\nexit: 0` }));
  assert.ok("error" in malformed && /^light-gate command 1 has an invalid cap \([^\r\n]+\); nothing ran \(W-779\)$/.test(malformed.error) && !existsSync(mark), `a malformed subject is refused before spawn: ${JSON.stringify(malformed)}`);
  assert.ok(!existsSync(join(studio, "ci")), "a refused run writes no log");
  const exit = lg["lightExit"] as (r: unknown, c: unknown) => { code: number; line: string };
  const timedOut = Object.assign(new Error("spawnSync sh ETIMEDOUT"), { code: "ETIMEDOUT" });
  const bad: [string, unknown][] = [
    ["over the ceiling", { ms: 1_800_001, subject: REVIEW }],
    ["zero", { ms: 0, subject: REVIEW }],
    ["negative", { ms: -300, subject: REVIEW }],
    ["fractional", { ms: 300.5, subject: REVIEW }],
    ["NaN", { ms: Number.NaN, subject: REVIEW }],
    ["infinite", { ms: Number.POSITIVE_INFINITY, subject: REVIEW }],
    ["ms as text", { ms: "300", subject: REVIEW }],
    ["empty subject", { ms: 300, subject: "" }],
    ["two-line subject", { ms: 300, subject: "a\nb" }],
    ["carriage return", { ms: 300, subject: "a\rb" }],
    ["no subject", { ms: 300 }],
    ["no cap", null],
  ];
  for (const [what, cap] of bad)
    for (const r of [{ error: undefined, status: 0 }, { error: timedOut, status: null }]) {
      const got = exit(r, cap);
      assert.ok(got.code === 1 && /^exit: 1 \(invalid cap: [^\r\n]+\)$/.test(got.line), `a direct lightExit gives a non-zero invalid-cap line (${what}): ${JSON.stringify(got)}`);
    }
  const valid = lg["validateLightCap"] as ((c: unknown) => string | undefined) | undefined;
  assert.equal(typeof valid, "function", "light-gates.ts exports validateLightCap, the one LightCap check");
  const check = valid as (c: unknown) => string | undefined;
  const capOf = lg["lightGateCap"] as (c: string) => Cap;
  for (const c of [GATE, REVIEW_CMD, PLAIN_CMD, `\n${GATE}\n`, `${GATE}\r\nnode -e 1`])
    assert.equal(check(capOf(c)), undefined, `lightGateCap writes a valid cap: ${JSON.stringify(c)}`);
  assert.equal(capOf(`\n${GATE}\n`).subject, GATE, "a manifest command's subject is its first non-blank line");
  assert.equal(check({ ms: 1_800_000, subject: REVIEW }), undefined, "the ceiling itself is a valid cap");
  assert.equal(check({ ms: 1, subject: "x" }), undefined, "one millisecond is a valid cap");
});
