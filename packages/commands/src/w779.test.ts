/**
 * W-779 (studio/briefs/W-779.md, D-299 A): the light gates' per-file cap. LIGHT_GATE_TIMEOUT_MS (600 s) stays the
 * default; the exact-path table LIGHT_FILE_MS gives packages/cli/src/next-review.test.ts 1800 s, under the ceiling
 * LIGHT_MAX_MS (b1). A table file's command binds its cap into line 2 as `<cmd> #timeout=1800s`, every other command
 * is as before, and runLightGates and admitLightGates compute one plan from the command (b2). Each log block prints its
 * cap; a timeout reads `exit: 124 (timed out at <s> s: <file>)`, and only ETIMEDOUT is 124 (b3). No row runs the real
 * next-review.test.ts: the fixture repository under the OS temp directory holds a one-line stub at that path. Select
 * one behaviour with --test-name-pattern='^W-779-b<k>\s'.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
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
 * A scratch repository at the OS temp directory: officina `studio`, light_gates [GATE], the brief naming REVIEW and
 * PLAIN, each a one-test stub (never the real next-review.test.ts), committed clean.
 */
function fixture(): { repo: string; studio: string } {
  const repo = mkdtempSync(join(tmpdir(), "w779-"));
  roots.push(repo);
  git(repo, ["init", "-q", "-b", "master"]);
  const studio = join(repo, "studio");
  mkdirSync(join(studio, "briefs"), { recursive: true });
  writeFileSync(join(studio, "bisellium.yml"), `light_gates:\n  - '${GATE}'\nsource_excludes: [ci]\n`);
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
  assert.deepEqual(lg["LIGHT_FILE_MS"], { [REVIEW]: 1_800_000 }, "the table is exactly the next-review entry at 1800 s");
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
