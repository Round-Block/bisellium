/**
 * W-310 rows b1-b6 (studio/briefs/W-310.md): the guard `bisellium hook-event guard`, its wiring and
 * its probe. node:test TAP, selected by `--test-name-pattern='^W-310-b<n>\s'`. Rows b1-b4 feed hook
 * inputs to `runHookEvent`; b5 checks a fixture repo and reads the real `.claude/`; b6 runs
 * `hooks check --repo` with PATH pointing at a `bisellium` it chose. Fixtures live under the OS tmp dir.
 * W-362 row b1 (studio/briefs/W-362.md): env's split string and a shell option's operand.
 * W-418 row b3 (studio/briefs/W-418.md): the guard hands the main thread the review notices under its checkout.
 * W-227 row b4 (studio/briefs/W-227.md): the guard refuses the main thread's cd into a folder under .worktrees/.
 * W-542 row b1 (studio/briefs/W-542.md): a dispatched clerk's Write, Edit and NotebookEdit stay under its roots.
 * W-542 row b2: the clerk agent's tools and text (it reads the real `.claude/agents/clerk.md`).
 * W-546 rows b1-b6 (studio/briefs/W-546.md): the Patron owns the guard fence, and a fix after a failed verdict carries the causal lead's route.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { after, test } from "node:test";
import { runHookEvent, runHooks } from "./hooks.js";
import { checkStudio } from "./check.js";
import { initStudio } from "./init.js";
import { CLERK_ROOTS } from "./guard.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const NOW = new Date("2026-10-22T12:00:00Z");
const dirs: string[] = [];
const tmp = (): string => {
  const d = mkdtempSync(join(tmpdir(), "w310-"));
  dirs.push(d);
  return d;
};
const lockedDirs: string[] = [];
after(() => {
  for (const d of lockedDirs) chmodSync(d, 0o700);
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

/** Runs `console.*` writes into arrays while `fn` runs. */
async function capture<T>(fn: () => Promise<T> | T): Promise<{ value: T; out: string; err: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const log = console.log;
  const error = console.error;
  console.log = (...a: unknown[]) => void out.push(a.join(" "));
  console.error = (...a: unknown[]) => void err.push(a.join(" "));
  try {
    const value = await fn();
    return { value, out: out.join("\n"), err: err.join("\n") };
  } finally {
    console.log = log;
    console.error = error;
  }
}
/** The guard on one hook input (a string is sent as is): its exit code and stderr. */
async function guard(input: unknown): Promise<{ code: number; err: string }> {
  const text = typeof input === "string" ? input : JSON.stringify(input);
  const r = await capture(() => runHookEvent(["guard", "--studio", "studio"], { stdin: Readable.from([text]), stdinTimeoutMs: 1000 }));
  return { code: r.value.exitCode, err: r.err };
}
const bash = (command: string, extra: Record<string, unknown> = {}, bg = false) => ({
  hook_event_name: "PreToolUse",
  tool_name: "Bash",
  tool_input: { command, ...(bg ? { run_in_background: true } : {}) },
  cwd: "/tmp",
  ...extra,
});
const RUNNER = { agent_id: "a1b2c3", agent_type: "ladder-runner" };

test("W-310-b1 behaviour 1: the guard refuses the hand ladder record writes, the build review's included, from the main thread only, direct, through next's perform, or in a script the command runs", async () => {
  const refused = [
    "bisellium merge W-900 --studio studio --repo .",
    "npm run -s bisellium -- branch W-900 --studio studio --repo .",
    "cd /home/u/agents/bisellium && npm run --silent bisellium -- ready W-900 --studio studio",
    "node packages/cli/bin/bisellium.mjs done W-900 --studio studio",
    "node --import tsx packages/cli/src/main.ts merge W-900 --studio studio --repo .",
    "npx bisellium done W-900",
    "/home/u/.local/bin/bisellium branch W-900 --studio studio",
    "FOO=1 timeout 600 bisellium merge W-900 --studio studio --repo .",
    "bash -c 'npm run -s bisellium -- merge W-900 --studio studio --repo .'",
    "npm run -s bisellium -- verdict W-900 --round 1 --sella architect --outcome passed --phase spec --from /tmp/s.md --studio studio",
    "x=$(bisellium done W-900 --studio studio)",
    '"/home/u/my bin/bisellium" merge W-900',
    "'/home/u/it'\\''s/bisellium' merge W-900",
    "/home/ü/bin/bisellium ready W-900",
    "env -u NAME bisellium merge W-900",
    "nice -n 10 bisellium done W-900",
    "npx --package bisellium bisellium branch W-900",
    "npx -c 'bisellium merge W-900'",
    "echo W-900 | xargs -n 1 bisellium ready",
    "npm run -s bisellium -- next W-900 --perform --expect branch --studio studio --repo .",
    "npm run -s bisellium -- next W-900 --perform --expect=merge --studio studio --repo .",
    "npm run -s bisellium -- next W-900 --perform --expect done --studio studio --repo .",
    "npm run -s bisellium -- next W-900 --perform --expect ready --studio studio --repo .",
    "npm run -s bisellium -- next W-900 --perform --expect spec --studio studio --repo .",
    "npm run -s bisellium -- next W-900 --perform --studio studio --repo .",
    "npm run -s bisellium -- verdict W-900 --round 1 --sella censor --outcome passed --phase build --from /tmp/r.md --studio studio",
    "npm run -s bisellium -- verdict W-900 --round 1 --sella qa-lead --outcome passed --model gpt-5.6-sol --from /tmp/r.md --studio .worktrees/W-900/studio",
    "npm run -s bisellium -- verdict W-900 --round 2 --sella qa-lead --model gpt-5.6-sol --outcome failed --phase=spec --from /tmp/r.md --studio studio",
    "npm run -s bisellium -- review W-900 --pass --evidence ci/W-900-review-1.log --round 1 --sella qa-lead --model gpt-5.6-sol --studio .worktrees/W-900/studio",
    "npm run -s bisellium -- next W-900 --perform --expect review --studio studio --repo .",
    "npm run -s bisellium -- next W-900 --perform --chain --budget 400000 --studio studio --repo .",
    "npm run -s bisellium -- verdict W-900 --round 1 --sella qa-lead --outcome passed --phase handoff --phase build --from /tmp/r.md --studio studio",
  ];
  for (const c of refused) {
    const r = await guard(bash(c));
    assert.equal(r.code, 2, `main thread refused: ${c}`);
    assert.match(r.err, /ladder record write, run only by a dispatched ladder-runner/, c);
  }
  assert.match((await guard(bash("bisellium merge W-900"))).err, /`merge`/, "the refusal names the verb");
  assert.match((await guard(bash(refused[9]!))).err, /`verdict --phase spec`/, "the refusal names the spec verdict");
  assert.match((await guard(bash(refused[19]!))).err, /`next --perform --expect branch`/, "the refusal names the perform's step");
  assert.match((await guard(bash(refused[24]!))).err, /`next --perform without --expect`/, "a perform with no named step is refused");
  assert.match((await guard(bash(refused[25]!))).err, /`verdict --phase build`/, "the refusal names the build verdict");
  assert.match((await guard(bash(refused[26]!))).err, /`verdict --phase build`/, "a verdict with no --phase is a build verdict");
  assert.match((await guard(bash(refused[27]!))).err, /`verdict --phase spec`/, "a spec reviewer's verdict is a spec verdict");
  assert.match((await guard(bash(refused[28]!))).err, /`review`/, "the refusal names the review");
  assert.match((await guard(bash(refused[29]!))).err, /`next --perform --expect review`/, "the review perform is refused");
  assert.match((await guard(bash(refused[30]!))).err, /`next --perform --chain`/, "the chain is refused");
  assert.match((await guard(bash(refused[31]!))).err, /`verdict --phase build`/, "the last --phase counts");
  const allowed = [
    "npm run -s bisellium -- verdict W-900 --round 1 --sella producer --outcome passed --phase handoff --studio studio",
    "npm run -s bisellium -- next W-900 --budget 400000 --studio studio --repo .",
    "npm run -s bisellium -- next W-900 --expect review --studio studio --repo .",
    "npm run -s bisellium -- red W-900 --behaviour 1 --sella builder --studio studio -- node --test x",
    'git commit -m "chore: bisellium merge W-900"',
    "echo bisellium done W-900",
    'grep -rn "npm run -s bisellium -- merge" docs',
    "git merge origin/master",
    "npm run -s bisellium -- next W-900 --perform --expect reds --studio studio --repo .",
    "npm run -s bisellium -- next W-900 --perform --expect cleanup --studio studio --repo .",
    "npm run -s bisellium -- next W-900 --perform --expect pr --title t --body-file /tmp/b.md --studio studio --repo .",
    "# bisellium merge W-900",
    "command -v bisellium",
  ];
  for (const c of allowed) assert.equal((await guard(bash(c))).code, 0, `main thread allowed: ${c}`);
  for (const c of refused) assert.equal((await guard(bash(c, RUNNER))).code, 0, `a subagent runs it: ${c}`);
  assert.equal((await guard(bash("bisellium merge W-900", { agent_id: "x9", agent_type: "architect" }))).code, 0, "any subagent: not the main thread");
  assert.equal((await guard(bash("bisellium merge W-900", { agent_type: "ladder-runner" }))).code, 2, "agent_type without agent_id is the main thread (--agent)");
  // scripts the command runs are judged by their text
  const t = join(tmp(), "scripts dir ü");
  mkdirSync(join(t, "scripts"), { recursive: true });
  const script = (name: string, text: string): string => {
    writeFileSync(join(t, "scripts", name), text);
    chmodSync(join(t, "scripts", name), 0o755);
    return join(t, "scripts", name);
  };
  script("opus-start.sh", "#!/usr/bin/env bash\nset -eu\nID=$1\nnpm run -s bisellium -- next $ID --perform --expect branch --studio studio --repo . | tail -3\n");
  script("record-review.sh", "#!/usr/bin/env bash\nnpm run -s bisellium -- verdict $1 --round $2 --sella qa-lead --outcome passed --from x --studio s\nnpm run -s bisellium -- review $1 --pass --evidence ci/x.log --studio s\n");
  script("outer.sh", "#!/bin/sh\n# calls the start script\nbash scripts/opus-start.sh W-900\n");
  script("big.sh", `${"# pad\n".repeat(50_000)}bisellium merge W-900\n`);
  writeFileSync(join(t, "scripts", "bin.sh"), "bisellium merge W-900\0\n");
  writeFileSync(join(t, "scripts", "it's.sh"), "bisellium done W-900\n");
  const inT = { cwd: t };
  for (const c of ["bash scripts/opus-start.sh W-900", "bash scripts/record-review.sh W-900 1", "sh -e scripts/opus-start.sh W-900", "./scripts/opus-start.sh W-900", "source scripts/opus-start.sh", ". scripts/opus-start.sh", "bash scripts/outer.sh", `cd /tmp && bash '${join(t, "scripts", "opus-start.sh")}'`, `cd '${t}' && bash scripts/opus-start.sh`, "bash \"scripts/it's.sh\""]) {
    const r = await guard(bash(c, inT));
    assert.equal(r.code, 2, `a script holding a ladder write is refused: ${c}`);
    assert.match(r.err, /\(in /, c);
  }
  for (const c of ["bash scripts/big.sh", "bash scripts/bin.sh", "bash scripts/missing.sh", 'bash "$EV/opus-start.sh"', "cd /tmp && bash scripts/opus-start.sh W-900"])
    assert.equal((await guard(bash(c, inT))).code, 0, `a script that is not judged or holds no ladder write runs: ${c}`);
  const symlinked = join(tmp(), "link");
  symlinkSync(join(t, "scripts"), symlinked);
  assert.equal((await guard(bash(`bash ${join(symlinked, "opus-start.sh")}`))).code, 2, "a script reached through a symlinked parent");
  const home = process.env["HOME"];
  process.env["HOME"] = t;
  try {
    assert.equal((await guard(bash("bash ~/scripts/opus-start.sh W-900"))).code, 2, "a script under ~ is read");
    assert.equal((await guard(bash("bash $HOME/scripts/opus-start.sh W-900"))).code, 2, "a script under $HOME is read");
    // the orchestrator's review recorder, its CLI lines as written in ~/.bisellium-evidence/record-review.sh
    mkdirSync(join(t, ".bisellium-evidence"));
    writeFileSync(
      join(t, ".bisellium-evidence", "record-review.sh"),
      "set -e\ncd ~/agents/bisellium\nnpm run -s bisellium -- next $ID --budget 400000 --studio ~/agents/bisellium/studio --repo ~/agents/bisellium | tail -1\nnpm run -s bisellium -- verdict $ID --round $N --sella qa-lead --outcome $OUT --model gpt-5.6-sol --from $TMPDIR/$ID-r$N.md ${4:+--session $4} --studio .worktrees/$ID/studio | tail -1\nnpm run -s bisellium -- review $ID $F --evidence ci/$ID-review-$N.log --round $N --sella qa-lead --model gpt-5.6-sol --studio .worktrees/$ID/studio | tail -1\n",
    );
    chmodSync(join(t, ".bisellium-evidence", "record-review.sh"), 0o755);
    for (const c of ["~/.bisellium-evidence/record-review.sh W-900 1 passed", "bash ~/.bisellium-evidence/record-review.sh W-900 1 passed s-1"]) {
      const r = await guard(bash(c));
      assert.equal(r.code, 2, `~/.bisellium-evidence/record-review.sh is refused: ${c}`);
      assert.match(r.err, /`verdict --phase build \(in ~\/\.bisellium-evidence\/record-review\.sh\)`/, c);
    }
  } finally {
    process.env["HOME"] = home;
  }
  assert.equal((await guard(bash("bash scripts/opus-start.sh W-900", { ...inT, ...RUNNER }))).code, 0, "a subagent runs the script");
  // the repo's own scripts/record-review.sh, read from this checkout
  const own = await guard(bash("bash scripts/record-review.sh W-900 1 passed", { cwd: REPO }));
  assert.equal(own.code, 2, "scripts/record-review.sh is refused");
  assert.match(own.err, /`verdict --phase build \(in scripts\/record-review\.sh\)`/, "scripts/record-review.sh names the build verdict");
  assert.equal((await guard(bash("bash scripts/record-review.sh W-900 1 passed", { cwd: REPO, ...RUNNER }))).code, 0, "a ladder-runner records the review");
  // a `-c` after the script operand is that script's argument, not a shell option (review round 1, finding 1)
  const late = await guard(bash("bash scripts/record-review.sh W-310 1 passed session-1 -c harmless", { cwd: REPO }));
  assert.equal(late.code, 2, "a -c after the script operand does not hide the script");
  assert.match(late.err, /\(in scripts\/record-review\.sh\)/, "the late -c names the script");
  assert.equal((await guard(bash("bash -o pipefail -c 'bisellium merge W-900'"))).code, 2, "a -c after -o with its value is still the shell's script");
  // a `cd` the guard cannot confirm enters a directory leaves the shell where it was (review round 1, finding 2)
  for (const c of ["cd /missing; bash scripts/record-review.sh W-310 1 passed", "cd /missing && bash scripts/record-review.sh W-310 1 passed", "cd /etc/hostname; bash scripts/record-review.sh W-310 1 passed"]) {
    const r = await guard(bash(c, { cwd: REPO }));
    assert.equal(r.code, 2, `an unconfirmed cd does not move the search root: ${c}`);
    assert.match(r.err, /\(in scripts\/record-review\.sh\)/, c);
  }
  // a late `-c`/`--call` is the CLI's argument for every launcher that takes an inline command, npx included, on every path
  const lateNpx = ["npx bisellium merge W-310 -c harmless", "npx bisellium merge W-310 --call harmless", "npx -p bisellium bisellium done W-310 -c harmless"];
  for (const c of lateNpx) {
    assert.equal((await guard(bash(c))).code, 2, `a late npx -c/--call is an argument: ${c}`);
    assert.equal((await guard(bash(`bash -c '${c}'`))).code, 2, `... inside a bash -c script: ${c}`);
    assert.equal((await guard(bash(`sh -e -c "${c}"`))).code, 2, `... inside a second shell script: ${c}`);
  }
  const lateDir = tmp();
  writeFileSync(join(lateDir, "late.sh"), `${lateNpx[0]}\n`);
  assert.equal((await guard(bash("bash late.sh", { cwd: lateDir }))).code, 2, "... inside a script file");
  assert.equal((await guard(bash("npx -c 'bisellium merge W-900'"))).code, 2, "a leading npx -c is still the inline script");
  assert.equal((await guard(bash("npx --call 'bisellium merge W-900'"))).code, 2, "a leading npx --call is still the inline script");
  // one form of `cd` moves the directory (a leading run of `cd <dir>` joined by `;` or `&&`, to a directory the guard can enter);
  // every other `cd` adds the directories it may enter, and a relative script is judged in all of them (row 16; review rounds 1 and 2)
  const REC = "bash scripts/record-review.sh W-310 1 passed";
  const locked = join(tmp(), "locked");
  mkdirSync(locked);
  chmodSync(locked, 0o000);
  lockedDirs.push(locked);
  const nocd = [
    `cd ${locked}; ${REC}`,
    `cd /tmp extra; ${REC}`,
    `cd /tmp -P; ${REC}`,
    `cd /tmp | ${REC}`,
    `cd /tmp & ${REC}`,
    `(cd /tmp); ${REC}`,
    `x=$(cd /tmp); ${REC}`,
    `\`cd /tmp\`; ${REC}`,
    `false && cd /tmp; ${REC}`,
    `true || cd /tmp; ${REC}`,
    `cd /tmp || true; ${REC}`,
    `if true; then cd /tmp; fi; ${REC}`,
  ];
  for (const c of nocd) {
    if (c.includes(locked) && process.getuid?.() === 0) continue; // root enters a mode-000 directory
    const r = await guard(bash(c, { cwd: REPO }));
    assert.equal(r.code, 2, `a cd that is not the one moving form does not hide the script: ${c}`);
    assert.match(r.err, /\(in scripts\/record-review\.sh\)/, c);
  }
  assert.equal((await guard(bash(`cd -P ${REPO}; ${REC}`, { cwd: "/tmp" }))).code, 2, "cd -P <checkout>: the literal target is judged too");
  assert.equal((await guard(bash(`cd ${REPO} | ${REC}`, { cwd: "/tmp" }))).code, 2, "a pipeline cd: the literal target is judged too");
  assert.equal((await guard(bash(`false && cd ${REPO}; ${REC}`, { cwd: "/tmp" }))).code, 2, "a skipped cd: the literal target is judged too");
  assert.equal((await guard(bash(`cd ${REPO}; ${REC}`, { cwd: "/tmp" }))).code, 2, "the moving form: a script under the new root");
  assert.equal((await guard(bash(`cd /tmp; ${REC}`, { cwd: "/tmp" }))).code, 0, "the moving form: nothing to find under the new root");
  const cdDir = tmp();
  mkdirSync(join(cdDir, "scripts"));
  writeFileSync(join(cdDir, "scripts", "record-review.sh"), readFileSync(join(REPO, "scripts", "record-review.sh")));
  chmodSync(join(cdDir, "scripts", "record-review.sh"), 0o755);
  for (const c of ["cd /tmp | ", "(cd /tmp); ", "false && cd /tmp; ", `cd ${locked}; `].filter((x) => process.getuid?.() !== 0 || !x.includes(locked))) {
    writeFileSync(join(cdDir, "wrap.sh"), `${c}${REC}\n`);
    assert.equal((await guard(bash(`bash -c '${c}${REC}'`, { cwd: cdDir }))).code, 2, `through a -c script: ${c}`);
    assert.equal((await guard(bash("bash wrap.sh", { cwd: cdDir }))).code, 2, `through a script file: ${c}`);
  }
  // the shell's valued long options are consumed with their value before the leading-option scan looks for -c (review round 1, census pass 3)
  for (const opt of ["--init-file", "--rcfile"]) {
    const r = await guard(bash(`bash ${opt} /tmp/no-rc -c "bisellium merge W-310"`));
    assert.equal(r.code, 2, `bash ${opt} <file> -c is still the inline script`);
    assert.match(r.err, /`merge`/, opt);
    assert.equal((await guard(bash(`bash ${opt} /tmp/no-rc -c "while true; do sleep 1; done"`, {}, true))).code, 2, `a background loop behind ${opt} <file> -c`);
    assert.equal((await guard(bash(`bash ${opt} /tmp/no-rc ${REC.slice(5)}`, { cwd: REPO }))).code, 2, `bash ${opt} <file> <script> reads the script`);
  }
  assert.equal((await guard("not json")).code, 0, "fail-open: an unreadable input");
  assert.equal((await guard({ hook_event_name: "PreToolUse", tool_name: "Bash" })).code, 0, "fail-open: no tool_input");
  assert.equal((await guard({ hook_event_name: "PostToolUse", tool_name: "Bash", tool_input: { command: "bisellium merge W-900" } })).code, 0, "another event");
});

// W-310 row 16, the cd domain (review round 2; spec rounds 8 and 10): each group is its own test, so each has its own red
const RECORDER = readFileSync(join(REPO, "scripts", "record-review.sh"));
const RECORD = "bash scripts/record-review.sh W-310 1 passed";
const UNKNOWN_DIR = /a directory the guard cannot know/;
/** A fresh directory holding `scripts/<name>` with the recorder's lines (or `text`). */
function withScript(name: string, text: string | Buffer = RECORDER, dir = tmp()): string {
  mkdirSync(join(dir, "scripts"), { recursive: true });
  writeFileSync(join(dir, "scripts", name), text);
  return dir;
}
const inDir = async (command: string, cwd: string): Promise<{ code: number; err: string }> => guard(bash(command, { cwd }));

test("W-310-b1 behaviour 1 (cd domain): an uncertain cd keeps every directory held and adds the ones it may enter", async () => {
  const D = tmp();
  withScript("custom-review.sh", RECORDER, join(D, "sub"));
  const F = tmp();
  const chain = `false || cd ${D}; cd sub || true; bash scripts/custom-review.sh`;
  for (const [name, command] of [
    ["directly", chain],
    ["inside bash -c", `bash -c '${chain}'`],
  ] as const) {
    const r = await inDir(command, F);
    assert.equal(r.code, 2, `an uncertain cd: every directory the shell may be in is judged, ${name}`);
    assert.match(r.err, /\(in scripts\/custom-review\.sh\)/, name);
  }
  const kept = await inDir(`cd /tmp || true; ${RECORD}`, REPO);
  assert.equal(kept.code, 2, "an uncertain cd keeps the directories held before it (a false refusal)");
  assert.match(kept.err, /\(in scripts\/record-review\.sh\)/, "... and names the recorder");
});

test("W-310-b1 behaviour 1 (cd domain): a cd after another command is uncertain", async () => {
  const E = tmp();
  const r = await inDir(`git status; cd ${E}; ${RECORD}`, REPO);
  assert.equal(r.code, 2, "a cd after another command is uncertain");
  assert.match(r.err, /\(in scripts\/record-review\.sh\)/, "... and the checkout stays a candidate");
});

test("W-310-b1 behaviour 1 (cd domain): a subshell, cd - and pushd do not move the shell, they add", async () => {
  const E = withScript("custom-review.sh");
  mkdirSync(join(E, "sub"));
  const T = tmp();
  const sub = await inDir(`(cd ${T}; cd sub; true); bash scripts/custom-review.sh`, E);
  assert.equal(sub.code, 2, "a cd inside a subshell does not move the shell");
  assert.match(sub.err, /\(in scripts\/custom-review\.sh\)/, "a subshell cd names the script");
  assert.equal((await inDir(`cd ${T}; cd -; bash scripts/custom-review.sh`, E)).code, 2, "cd - returns to a directory held before");
  assert.equal((await inDir(`pushd ${E}; bash scripts/custom-review.sh`, T)).code, 2, "pushd is an uncertain cd");
});

test("W-310-b1 behaviour 1 (cd domain): no cap on the directories judged", async () => {
  const D = Array.from({ length: 40 }, (_, i) => {
    const d = join(tmp(), `d${i + 1}`);
    mkdirSync(d);
    return d;
  });
  withScript("custom-review.sh", RECORDER, D[39]!);
  const G = tmp();
  const decoys = D.map((d) => `cd '${d}' || true; `).join("");
  const line = `${decoys}bash scripts/custom-review.sh`;
  writeFileSync(join(G, "many.sh"), `${line}\n`);
  for (const [name, command] of [
    ["directly", line],
    ["inside bash -c", `bash -c '${line}'`],
    ["in a script file", "bash many.sh"],
  ] as const) {
    const r = await inDir(command, G);
    assert.equal(r.code, 2, `no cap on the directories judged, ${name}`);
    assert.match(r.err, /\(in scripts\/custom-review\.sh\)/, name);
  }
});

test("W-310-b1 behaviour 1 (cd domain): many cd targets and no ladder write: the line runs", async () => {
  const dirs = Array.from({ length: 40 }, () => tmp());
  const r = await inDir(`${dirs.map((d) => `cd '${d}' || true; `).join("")}echo ok`, tmp());
  assert.equal(r.code, 0, "many cd targets and no ladder write: the line runs");
});

test("W-310-b1 behaviour 1 (cd domain): cd - with no certain cd before it: the directory is unknown", async () => {
  const U = withScript("holds-nothing.sh", "echo hi\n");
  const rec = await inDir(`cd -; ${RECORD}`, REPO);
  assert.equal(rec.code, 2, "cd - with no certain cd before it: the directory is unknown (the recorder)");
  assert.match(rec.err, UNKNOWN_DIR, "... with the unknown-directory line");
  const none = await inDir("cd -; bash scripts/holds-nothing.sh", U);
  assert.equal(none.code, 2, "cd - with no certain cd before it: the directory is unknown (a script holding nothing)");
  assert.match(none.err, UNKNOWN_DIR, "... with the unknown-directory line");
});

test("W-310-b1 behaviour 1 (cd domain): popd or pushd with no directory: the directory is unknown", async () => {
  const U = withScript("holds-nothing.sh", "echo hi\n");
  for (const c of ["popd; bash scripts/holds-nothing.sh", "pushd; bash scripts/holds-nothing.sh", "bash -c 'popd; bash scripts/holds-nothing.sh'"]) {
    const r = await inDir(c, U);
    assert.equal(r.code, 2, `popd or pushd with no directory: the directory is unknown: ${c}`);
    assert.match(r.err, UNKNOWN_DIR, c);
  }
});

test("W-310-b1 behaviour 1 (cd domain): after an unknown directory an absolute script is judged by its text", async () => {
  const U = withScript("holds-nothing.sh", "echo hi\n");
  const N = tmp();
  writeFileSync(join(N, "nothing.sh"), "echo hi\n");
  assert.equal((await inDir(`cd -; bash '${join(N, "nothing.sh")}'`, U)).code, 0, "after an unknown directory an absolute script is judged by its text");
  assert.equal((await inDir("cd -; echo ok", U)).code, 0, "... and a command that runs no script runs");
});

test("W-310-b1 behaviour 1 (cd domain): the unknown directory crosses -c bodies and script files", async () => {
  const U = withScript("holds-nothing.sh", "echo hi\n");
  const N = tmp();
  writeFileSync(join(N, "wrapper.sh"), `${RECORD}\n`);
  const cases: [string, string, string][] = [
    [`cd -; bash -c '${RECORD}'`, REPO, "the recorder inside bash -c"],
    [`cd -; bash '${join(N, "wrapper.sh")}'`, REPO, "an absolute wrapper invoking the relative recorder"],
    ["cd -; bash -c 'bash scripts/holds-nothing.sh'", U, "a script holding nothing inside bash -c"],
    ["popd; sh -c \"bash -c 'bash scripts/holds-nothing.sh'\"", U, "two -c bodies deep"],
  ];
  for (const [command, cwd, name] of cases) {
    const r = await inDir(command, cwd);
    assert.equal(r.code, 2, `the unknown directory crosses -c bodies and script files: ${name}`);
    assert.match(r.err, UNKNOWN_DIR, name);
  }
});

test("W-310-b2 behaviour 2: the guard refuses a background while/until loop with no hard bound", async () => {
  const refused = [
    "until test -s /tmp/x.exit; do sleep 20; done",
    "while true; do sleep 5; done",
    "bash -c 'until [ -f /tmp/x ]; do sleep 1; done'",
    "cd /tmp && while :; do sleep 1; done",
    "timeout 0 bash -c 'while true; do sleep 1; done'",
    "timeout 60 sleep 1; until test -f x; do sleep 1; done",
    'until grep -q done "/tmp/my dir/ü.log"; do sleep 3; done',
  ];
  for (const c of refused) {
    const r = await guard(bash(c, {}, true));
    assert.equal(r.code, 2, `refused: ${c}`);
    assert.match(r.err, /needs a hard bound/, c);
  }
  assert.equal((await guard(bash(refused[0]!, RUNNER, true))).code, 2, "a subagent's background loop is refused too");
  const allowed = [
    "timeout 600 bash -c 'until test -s /tmp/x.exit; do sleep 20; done'",
    "timeout -k 5 10m bash -c 'while true; do sleep 1; done'",
    "~/.bisellium-evidence/wait-until.sh 30 test -s ~/x.exit",
    "bash /home/u/.bisellium-evidence/wait-until.sh 30 'test -s /tmp/x'",
    "npm test",
    "for i in 1 2 3; do sleep 1; done",
    'echo "while true"',
  ];
  for (const c of allowed) assert.equal((await guard(bash(c, {}, true))).code, 0, `allowed: ${c}`);
  assert.equal((await guard(bash(refused[0]!))).code, 0, "a foreground loop is not judged");
});

/** A checkout (a `.git` directory) under tmp, with a linked worktree, a symlink into packages/ and a directory outside it. */
function checkout(): string {
  const t = tmp();
  const root = join(t, "repo");
  for (const d of [".git", "packages/cli/src", "studio/decisions", "studio/briefs", "docs", ".worktrees/W-1"]) mkdirSync(join(root, d), { recursive: true });
  writeFileSync(join(root, ".git/HEAD"), "ref: refs/heads/master\n");
  writeFileSync(join(root, ".worktrees/W-1/.git"), "gitdir: ../../.git/worktrees/W-1\n");
  mkdirSync(join(root, "packages/.git"));
  symlinkSync(join(root, "packages"), join(root, "studio", "evil"));
  mkdirSync(join(t, "outside"));
  symlinkSync(join(root, "packages"), join(t, "outside", "link"));
  mkdirSync(join(t, "plain"));
  return root;
}
const write = (file_path: string, extra: Record<string, unknown> = {}, tool = "Write", cwd = "/tmp") => ({
  hook_event_name: "PreToolUse",
  tool_name: tool,
  tool_input: tool === "NotebookEdit" ? { notebook_path: file_path } : { file_path, content: "x" },
  cwd,
  ...extra,
});
const CLERK = { agent_id: "c1", agent_type: "clerk" };
const BUILDER = { agent_id: "b1", agent_type: "builder" };

test("W-310-b3 behaviour 3: the guard refuses the main thread's source and test writes, and anyone but a clerk's decision and handoff writes", async () => {
  const root = checkout();
  const t = dirname(root);
  const source = [
    join(root, "packages/cli/src/x.ts"),
    join(root, "packages/cli/src/x.test.ts"),
    join(root, "scripts/a.sh"),
    join(root, "package.json"),
    join(root, "packages/my dir/x.ts"),
    join(root, "packages/it's.ts"),
    join(root, "packages/ünï/x.ts"),
    join(root, "studio/evil/x.ts"),
    join(t, "outside/link/x.ts"),
    `${root}/studio/../packages/x.ts`,
    join(root, ".worktrees/W-1/packages/x.ts"),
  ];
  for (const p of source) {
    const r = await guard(write(p));
    assert.equal(r.code, 2, `main thread refused: ${p}`);
    assert.match(r.err, /does not write source or tests/, p);
  }
  assert.equal((await guard(write(source[0]!, {}, "Edit"))).code, 2, "Edit");
  assert.equal((await guard(write(join(root, "apps/x.ipynb"), {}, "NotebookEdit"))).code, 2, "NotebookEdit");
  assert.equal((await guard(write("packages/x.ts", {}, "Write", root))).code, 2, "a relative path against the input's cwd");
  const clerkOnly = [join(root, "studio/decisions/D-999.md"), join(root, "docs/SESSION-HANDOFF.md"), join(root, ".worktrees/W-1/studio/decisions/D-1.md")];
  for (const p of clerkOnly) {
    for (const who of [{}, BUILDER, { agent_type: "clerk" }]) {
      const r = await guard(write(p, who));
      assert.equal(r.code, 2, `refused for ${JSON.stringify(who)}: ${p}`);
      assert.match(r.err, /written only by a dispatched clerk subagent/, p);
    }
    assert.equal((await guard(write(p, CLERK))).code, 0, `a clerk writes ${p}`);
  }
  for (const p of [join(root, "studio/briefs/W-1.md"), join(root, "docs/ADOPTION.md"), join(t, "plain/x.ts")])
    assert.equal((await guard(write(p))).code, 0, `main thread allowed: ${p}`);
  for (const p of source.slice(0, 3)) assert.equal((await guard(write(p, BUILDER))).code, 0, `a builder writes ${p}`);
});

/** W-542: a hook-input path as the row names it: the checkout as `<repo>`, its tmp parent as `<tmp>`. */
const named = (p: string, root: string): string => p.replace(root, "<repo>").replace(dirname(root), "<tmp>");

test("W-542-b1 behaviour 1: a dispatched clerk writes only under the acta, decisions, lessons, queue and docs (not the dossier) of a checkout, or outside every checkout; the main thread and other agents are judged as before", async () => {
  const root = checkout();
  const t = dirname(root);
  for (const d of ["studio/opera", "studio/ci", "studio/acta", "studio/lessons", "docs/design/dossier", ".worktrees/W-1/studio/opera", ".worktrees/W-2/studio/opera", "evidence"])
    mkdirSync(d === "evidence" ? join(t, d) : join(root, d), { recursive: true });
  symlinkSync(join(root, "studio"), join(root, "docs", "evil"));
  symlinkSync(join(root, "studio", "opera"), join(t, "evidence", "opera"));
  const refused = [
    join(root, "studio/opera/W-1.md"),
    join(root, "packages/cli/src/x.ts"),
    join(root, "studio/ci/W-1-review-1.log"),
    join(root, "packages/cli/src/x.test.ts"),
    join(root, "package.json"),
    join(root, "studio/briefs/W-1.md"),
    join(root, "studio/bisellium.yml"),
    join(root, "studio/prompts/build-review.md"),
    join(root, "studio/leges/production.md"),
    join(root, ".claude/agents/clerk.md"),
    join(root, "CLAUDE.md"),
    join(root, "studio/queue.yml.bak"),
    join(root, "studio/acta-old/x.md"),
    join(root, "docs/design/dossier/body.html"),
    join(root, ".worktrees/W-1/studio/opera/W-1.md"),
    join(root, ".worktrees/W-2/studio/opera/W-2.md"),
    join(root, "docs/evil/opera/W-1.md"),
    `${root}/docs/../studio/opera/W-1.md`,
    join(t, "evidence/opera/W-1.md"),
    join(root, "packages/my dir/x.ts"),
    join(root, "packages/it's.ts"),
    join(root, "packages/ünï/x.ts"),
  ];
  for (const p of refused)
    for (const tool of ["Write", "Edit"]) {
      const r = await guard(write(p, CLERK, tool));
      assert.equal(r.code, 2, `a clerk's ${tool} refused: ${named(p, root)}`);
      assert.match(r.err, /a dispatched clerk writes only under studio\/acta\/, studio\/decisions\/, studio\/lessons\/, studio\/queue\.yml and docs\/ \(not the dossier, docs\/design\/dossier\/\)/, named(p, root));
    }
  assert.match((await guard(write(refused[0]!, CLERK))).err, /\(W-542\): studio\/opera\/W-1\.md is not one; the bisellium verbs write studio\/opera\/ and studio\/ci\//, "the refusal names the path and who writes it");
  assert.match((await guard(write(refused[15]!, CLERK))).err, /: \.worktrees\/W-2\/studio\/opera\/W-2\.md is not one/, "a folder with no .git is judged in its parent checkout");
  assert.equal((await guard(write(refused[0]!, CLERK, "NotebookEdit"))).code, 2, "a clerk's NotebookEdit refused");
  assert.equal((await guard(write("studio/opera/W-1.md", CLERK, "Write", root))).code, 2, "a clerk's relative path against the input's cwd refused");
  const allowed = [
    join(root, "studio/acta/2026-11-08.md"),
    join(root, "studio/decisions/D-999.md"),
    join(root, "studio/lessons/L-001.md"),
    join(root, "studio/queue.yml"),
    join(root, "docs/SESSION-HANDOFF.md"),
    join(root, "docs/ADOPTION.md"),
    join(root, "docs/design/dossier-notes.md"),
    join(root, ".worktrees/W-1/docs/SESSION-HANDOFF.md"),
    join(root, ".worktrees/W-1/studio/decisions/D-1.md"),
    join(t, "plain/current-state.md"),
    join(t, "plain/x.ts"),
    join(root, "docs/my dir/it's ünï.md"),
  ];
  for (const p of allowed)
    for (const tool of ["Write", "Edit"]) assert.deepEqual(await guard(write(p, CLERK, tool)), { code: 0, err: "" }, `a clerk's ${tool} allowed: ${named(p, root)}`);
  assert.equal((await guard(write(allowed[0]!, CLERK, "NotebookEdit"))).code, 0, "a clerk's NotebookEdit allowed");
  assert.equal((await guard(write("docs/x.md", CLERK, "Edit", root))).code, 0, "a clerk's relative docs path allowed");
  const others: [string, Record<string, unknown>][] = [
    ["builder", BUILDER],
    ["architect", { agent_id: "a1", agent_type: "architect" }],
    ["general-purpose", { agent_id: "g1", agent_type: "general-purpose" }],
    ["untyped", { agent_id: "x1" }],
  ];
  for (const p of refused.slice(0, 3))
    for (const [label, who] of others) assert.equal((await guard(write(p, who))).code, 0, `another subagent writes, as before: ${label} ${named(p, root)}`);
  for (const tool of ["Write", "Edit", "NotebookEdit"])
    assert.equal((await guard(write(refused[0]!, { agent_id: "", agent_type: "clerk" }, tool))).code, 2, `a claimed clerk with an empty agent_id is judged as a clerk, not the main thread: ${tool}`);
  symlinkSync(join(root, "studio", "opera", "W-9.md"), join(root, "docs", "dangling"));
  symlinkSync("../studio/opera/W-8.md", join(root, "docs", "dangling-rel"));
  symlinkSync(join(root, "docs", "dangling"), join(root, "docs", "chain"));
  for (const l of ["dangling", "dangling-rel", "chain"])
    for (const tool of ["Write", "Edit", "NotebookEdit"])
      assert.equal((await guard(write(join(root, "docs", l), CLERK, tool))).code, 2, `a clerk's ${tool} through a dangling symlink into studio/opera/ refused: docs/${l}`);
  assert.equal((await guard(write("docs/dangling", CLERK, "Write", root))).code, 2, "a dangling symlink, relative to the input's cwd, refused");
  const mains: [string, Record<string, unknown>][] = [
    ["no agent_id", {}],
    ["agent_type clerk without agent_id", { agent_type: "clerk" }],
    ["empty agent_id, builder", { agent_id: "", agent_type: "builder" }],
    ["empty agent_id, untyped", { agent_id: "" }],
    ["agent_id not a string, clerk", { agent_id: 7, agent_type: "clerk" }],
  ];
  for (const [label, who] of mains) {
    assert.equal((await guard(write(refused[0]!, who))).code, 0, `the main thread writes an opera record, as before: ${label}`);
    assert.match((await guard(write(refused[1]!, who))).err, /does not write source or tests/, `the main thread's source write keeps its W-290 refusal: ${label}`);
  }
  // a pending W-418 review notice is the main thread's: a claimed clerk with a string agent_id, the empty one included, is judged as a clerk
  const repo = tmp();
  const git = (...a: string[]): string => execFileSync("git", a, { cwd: repo, encoding: "utf8" });
  git("init", "-q", "-b", "master");
  git("-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-q", "--allow-empty", "-m", "init");
  mkdirSync(join(repo, "docs"), { recursive: true });
  mkdirSync(join(repo, "studio/opera"), { recursive: true });
  const notices = join(repo, ".git", "bisellium", "notice");
  const clerkRefusal = /^refused: a dispatched clerk writes only under studio\/acta\/.*: studio\/opera\/W-1\.md is not one; the bisellium verbs write studio\/opera\/ and studio\/ci\/, a builder the source and tests$/;
  for (const id of ["c1", ""])
    for (const tool of ["Write", "Edit", "NotebookEdit"])
      for (const [target, code] of [["docs/x.md", 0], ["studio/opera/W-1.md", 2]] as const) {
        mkdirSync(notices, { recursive: true });
        writeFileSync(join(notices, "901"), "PR #901 needs your review: first (patron-owned: a)\n");
        const r = await guard(write(join(repo, target), { agent_id: id, agent_type: "clerk" }, tool, repo));
        const label = `a clerk (agent_id ${JSON.stringify(id)}) with a notice pending: ${tool} ${target}`;
        assert.equal(r.code, code, label);
        if (code === 0) assert.equal(r.err, "", `${label} is not refused`);
        else assert.match(r.err, clerkRefusal, `${label} gets the clerk path refusal, not the W-418 notice`);
        assert.ok(existsSync(join(notices, "901")), `${label} does not take the notice`);
      }
  mkdirSync(notices, { recursive: true });
  writeFileSync(join(notices, "901"), "PR #901 needs your review: first (patron-owned: a)\n");
  const taken = await guard(write(join(repo, "docs/x.md"), { agent_id: "", agent_type: "builder" }, "Write", repo));
  assert.equal(taken.code, 2, "an empty agent_id that claims no clerk takes a pending notice, as the main thread: builder");
  assert.equal(taken.err, "refused: a PR waits on the Patron's review (W-418): send the Patron each notice below with PushNotification, then rerun this call: 1) PR #901 needs your review: first (patron-owned: a)", "an empty agent_id that claims no clerk takes a pending notice, as the main thread: builder (the W-418 refusal)");
  assert.ok(!existsSync(join(notices, "901")), "an empty agent_id that claims no clerk takes a pending notice, as the main thread: builder (the notice is removed)");
  writeFileSync(join(notices, "901"), "PR #901 needs your review: first (patron-owned: a)\n");
  assert.deepEqual(await guard(write(join(repo, "docs/x.md"), BUILDER, "Write", repo)), { code: 0, err: "" }, "another subagent with a notice pending does not take it: builder");
  assert.ok(existsSync(join(notices, "901")), "another subagent with a notice pending does not take it: builder (the notice stays)");
});

test("W-542-b2 behaviour 2: the clerk agent has Edit and no Bash, says when to use Edit and Write, names the guard's roots and the CLI's records, and runs no CLI call", () => {
  const text = readFileSync(join(REPO, ".claude", "agents", "clerk.md"), "utf8");
  const tools = (/^tools: (.*)$/m.exec(text)?.[1] ?? "").split(/,\s*/);
  assert.ok(tools.includes("Edit"), "the clerk has Edit");
  assert.deepEqual([...tools].sort(), ["Edit", "Glob", "Grep", "Read", "Write"], "the clerk's tools are Read, Write, Edit, Glob and Grep: no Bash");
  assert.match(text, /Use Edit for a change to part of an existing file: Read the file first, and\nwhen an anchor is not unique, widen it until it is, never guess\. Use Write\nonly for a new file or a full rewrite\./, "Edit for a partial change, Write for a new file or a rewrite");
  for (const r of CLERK_ROOTS) assert.ok(text.includes(`\`${r}\``), `the clerk is told its root ${r}`);
  assert.match(text, /not the dossier, `docs\/design\/dossier\/`/, "the clerk is told the dossier is not its");
  assert.match(text, /Opera and ci\nrecords \(`studio\/opera\/`, `studio\/ci\/`\) are the CLI's/, "opera and ci records are the CLI's");
  assert.doesNotMatch(text, /^run: /m, "the clerk is not told to run a command");
  assert.match(text, /You have no Bash, so you run\nno CLI call/, "the clerk is told it runs no CLI call");
});

const stop = (transcript: string, tasks: unknown[], extra: Record<string, unknown> = {}) => ({
  hook_event_name: "SubagentStop",
  agent_id: "b1",
  agent_type: "builder",
  agent_transcript_path: transcript,
  stop_hook_active: false,
  background_tasks: tasks,
  ...extra,
});

test("W-310-b4 behaviour 4: at SubagentStop the guard sends back an agent whose own background work still runs", async () => {
  const t = tmp();
  const transcript = join(t, "agent ü.jsonl");
  writeFileSync(
    transcript,
    '{"type":"tool_result","content":"Command running in background with ID: bash_ab12cd"}\n{"x":"mon_77ee"}\n{"type":"assistant","message":{"content":[{"type":"tool_use","id":"toolu_h","name":"SubagentHandback","input":{}}]}}\n',
  );
  const shell = { id: "bash_ab12cd", type: "shell", status: "running", description: "wait", command: "sleep 600" };
  const r = await guard(stop(transcript, [shell]));
  assert.equal(r.code, 2, "its own shell still runs: sent back");
  assert.match(r.err, /bash_ab12cd/);
  assert.match(r.err, /TaskStop/);
  assert.equal((await guard(stop(transcript, [{ id: "mon_77ee", type: "monitor", status: "running", description: "m" }]))).code, 2, "its own monitor");
  assert.equal((await guard(stop(transcript, [{ id: "bash_zz99", type: "shell", status: "running", description: "x" }]))).code, 0, "another thread's shell");
  assert.equal((await guard(stop(transcript, [{ id: "bash_ab12cd", type: "subagent", status: "running", description: "x" }]))).code, 0, "a subagent task is not judged");
  assert.equal((await guard(stop(transcript, [shell], { stop_hook_active: true }))).code, 0, "sent back once only");
  assert.equal((await guard(stop(transcript, []))).code, 0, "nothing in flight");
  assert.equal((await guard(stop(join(t, "missing.jsonl"), [shell]))).code, 0, "fail-open: no transcript");
});

const SETTINGS_PATH = join(REPO, ".claude", "settings.json");
const realSettings = (): Record<string, unknown> => JSON.parse(readFileSync(SETTINGS_PATH, "utf8")) as Record<string, unknown>;
/** A studio and a repo whose .claude/settings.json is `settings` (absent when undefined); the hook.guard findings. */
function hookGuard(settings: string | undefined): { where: string; message: string; level: string }[] {
  const t = tmp();
  const studio = join(t, "studio");
  assert.ok(initStudio(studio, { now: NOW }).root);
  if (settings !== undefined) {
    mkdirSync(join(t, ".claude"));
    writeFileSync(join(t, ".claude", "settings.json"), settings);
  }
  return checkStudio(studio, NOW, { repo: t }).findings.filter((f) => f.rule === "hook.guard");
}

test("W-310-b5 behaviour 5: the repo wires the guard, check blocks hook.guard when it is not wired, and the agents carry the stated-limit line and TaskStop", () => {
  const unwired = realSettings();
  const hooks = unwired["hooks"] as Record<string, unknown>;
  delete hooks["SubagentStop"];
  const f = hookGuard(JSON.stringify(unwired));
  assert.equal(f.length, 1, "no SubagentStop group: one block");
  assert.equal(f[0]?.level, "block");
  assert.equal(f[0]?.where, ".claude/settings.json");
  assert.match(f[0]?.message ?? "", /SubagentStop/);
  assert.equal(hookGuard(JSON.stringify({ hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "bisellium hook-event guard --studio studio", timeout: 2 }] }] } })).length, 9, "Bash only: Write, Edit, NotebookEdit, AskUserQuestion, Agent, Task, SubagentStop, Stop and UserPromptSubmit");
  assert.equal(hookGuard("{ not json").length, 1, "an unparseable settings file blocks");
  const narrowed = realSettings();
  (narrowed["hooks"] as Record<string, { matcher: string }[]>)["SubagentStop"]![0]!.matcher = "builder";
  assert.match(hookGuard(JSON.stringify(narrowed))[0]?.message ?? "", /SubagentStop \*/, "a narrowed SubagentStop matcher blocks");
  const typed = realSettings();
  (typed["hooks"] as Record<string, { hooks: { type: string }[] }[]>)["SubagentStop"]![0]!.hooks[0]!.type = "prompt";
  assert.equal(hookGuard(JSON.stringify(typed)).length, 1, "a non-command hook type blocks");
  const slow = realSettings();
  (slow["hooks"] as Record<string, { hooks: { timeout: number }[] }[]>)["PreToolUse"]![0]!.hooks[0]!.timeout = 5;
  assert.equal(hookGuard(JSON.stringify(slow)).length, 7, "a timeout other than 2 blocks each tool");
  assert.deepEqual(hookGuard(undefined), [], "no settings file: not judged");
  assert.deepEqual(hookGuard(readFileSync(SETTINGS_PATH, "utf8")), [], "the repo's own settings wire the guard");
  const real = realSettings()["hooks"] as Record<string, { matcher: string; hooks: { command: string }[] }[]>;
  assert.deepEqual(Object.keys(real).sort(), ["PostToolUse", "PreToolUse", "SessionStart", "Stop", "SubagentStop", "UserPromptSubmit"], "W-242's settings side: no PreCompact; Stop runs only W-444's guard; UserPromptSubmit only W-508's; PostToolUse runs only W-369's sync");
  assert.deepEqual(real["SessionStart"]?.flatMap((g) => g.hooks.map((h) => h.command)), ["bisellium context --studio studio", "bisellium hook-event sync --studio studio"]);
  const agent = (name: string): string => readFileSync(join(REPO, ".claude", "agents", `${name}.md`), "utf8");
  assert.match(agent("architect"), /Unchanged code gets a stated limit, not a guarantee/);
  for (const name of ["builder", "architect", "ladder-runner"]) assert.match(agent(name), /^tools: .*\bTaskStop\b/m, `${name} can stop its own background work`);
});

/** `hooks check --repo` with PATH holding only `bin`: exit code and stdout. */
async function probe(repo: string, bin: string): Promise<{ code: number; out: string }> {
  const path = process.env["PATH"];
  process.env["PATH"] = `${bin}:${dirname(process.execPath)}`;
  try {
    const r = await capture(() => runHooks(["check", "--harness", "claude-code", "--studio", join(REPO, "examples", "sample-studio"), "--repo", repo]));
    return { code: r.value.exitCode, out: r.out };
  } finally {
    process.env["PATH"] = path;
  }
}
function repoWith(settings: string): string {
  const r = join(tmp(), "agent clone");
  mkdirSync(join(r, ".claude"), { recursive: true });
  writeFileSync(join(r, ".claude", "settings.json"), settings);
  return r;
}
function binWith(target: string | undefined, script?: string): string {
  const b = join(tmp(), "bin");
  mkdirSync(b);
  if (script !== undefined) {
    writeFileSync(join(b, "bisellium"), script);
    chmodSync(join(b, "bisellium"), 0o755);
  } else if (target !== undefined) symlinkSync(target, join(b, "bisellium"));
  return b;
}

test("W-310-b6 behaviour 6: hooks check --repo reports the guard wired, installed outside the repo and live", async () => {
  const settings = readFileSync(SETTINGS_PATH, "utf8");
  const cli = join(REPO, "packages", "cli", "bin", "bisellium.mjs");
  const ok = await probe(repoWith(settings), binWith(cli));
  assert.equal(ok.code, 0, ok.out);
  assert.match(ok.out, /^guard: wired$/m);
  assert.match(ok.out, /^guard: installed at .*bisellium\.mjs$/m);
  assert.match(ok.out, /^guard: live/m);
  const unwired = await probe(repoWith('{"hooks":{}}'), binWith(cli));
  assert.equal(unwired.code, 1);
  assert.match(unwired.out, /^guard: not wired: PreToolUse Bash/m);
  const dead = await probe(repoWith(settings), binWith(undefined, "#!/bin/sh\ncat >/dev/null\nexit 0\n"));
  assert.equal(dead.code, 1);
  assert.match(dead.out, /^guard: dead/m);
  const none = await probe(repoWith(settings), binWith(undefined));
  assert.equal(none.code, 1);
  assert.match(none.out, /^guard: not installed/m);
  assert.match(none.out, /^guard: dead \(not run/m, "no bisellium: the live line is still printed");
  assert.equal(none.out.match(/^guard: /gm)?.length, 3, "no bisellium: wired, installed and live lines");
  const inside = repoWith(settings);
  mkdirSync(join(inside, "bin"));
  writeFileSync(join(inside, "bin", "bisellium"), "#!/bin/sh\nexit 2\n");
  chmodSync(join(inside, "bin", "bisellium"), 0o755);
  const r = await probe(inside, join(inside, "bin"));
  assert.equal(r.code, 1);
  assert.match(r.out, /^guard: installed inside .*hooks run unsandboxed/m);
  assert.match(r.out, /^guard: dead \(not run/m, "inside the repo: the live line is still printed");
  assert.equal(r.out.match(/^guard: /gm)?.length, 3, "inside the repo: wired, installed and live lines");
  const plain = await capture(() => runHooks(["check", "--harness", "claude-code", "--studio", join(REPO, "examples", "sample-studio")]));
  assert.equal(plain.value.exitCode, 0, "without --repo: today's report only");
  assert.doesNotMatch(plain.out, /^guard:/m);
});

// W-362 (studio/briefs/W-362.md): the forms W-310 left as limits, env's split string and a shell option's operand
test("W-362-b1 behaviour 1: the guard reads env -S's split string and the operand of a shell option before a script file", async () => {
  const split = [
    "env -S 'bisellium merge W-900 --studio studio --repo .'",
    'env -S"bisellium merge W-900"',
    "env --split-string='npm run -s bisellium -- done W-900 --studio studio'",
    "env --split-string 'bisellium branch W-900'",
    "env --split 'bisellium merge W-900'",
    "env --spl='bisellium done W-900'",
    "env --un NAME -S 'bisellium merge W-900'",
    "env -iS 'bisellium merge W-900'",
    "env -S 'FOO=1 bisellium ready W-900'",
    "env -S '-i -u HOME bisellium merge W-900'",
    "env -u X -S 'bash -c \"bisellium merge W-900\"'",
    "/usr/bin/env -S 'timeout 600 bisellium merge W-900'",
    "bash -c \"env -S 'bisellium merge W-900'\"",
    "env -S 'env -S \"bisellium merge W-900\"'",
    "env -S 'npm run -s bisellium -- next W-900 --perform --expect review --studio studio --repo .'",
    "env -S '\"/home/ü/my bin/bisellium\" merge W-900'",
    String.raw`env -S "\"/home/u/it's/bisellium\" merge W-900"`,
  ];
  for (const c of split) {
    const r = await guard(bash(c));
    assert.equal(r.code, 2, `env's split string is read: ${c}`);
    assert.match(r.err, /ladder record write, run only by a dispatched ladder-runner/, c);
  }
  for (const c of ["env -S 'echo bisellium merge W-900'", "env -S 'bisellium next W-900 --budget 400000'", "env -S", "env -S ''", "env -S 'grep -rn \"bisellium merge\" docs'"])
    assert.equal((await guard(bash(c))).code, 0, `a split string holding no ladder write runs: ${c}`);
  for (const c of split) assert.equal((await guard(bash(c, RUNNER))).code, 0, `a subagent runs it: ${c}`);
  assert.equal((await guard(bash("env -S 'bash -c \"while true; do sleep 1; done\"'", {}, true))).code, 2, "a background loop inside a split string");
  assert.equal((await guard(bash("env -S 'timeout 60 bash -c \"while true; do sleep 1; done\"'", {}, true))).code, 0, "a bounded loop inside a split string");
  // a shell option's operand before the script file: -O/+O, and a letter cluster holding o or O
  const opts = ["-O extglob", "+O extglob", "-eO extglob", "-eo pipefail", "-O extglob -O globstar", "-o pipefail -O extglob"];
  for (const o of opts)
    for (const sh of ["bash", "sh"]) {
      const r = await guard(bash(`${sh} ${o} scripts/record-review.sh W-310 1 passed`, { cwd: REPO }));
      assert.equal(r.code, 2, `the script after ${sh} ${o} is read`);
      assert.match(r.err, /\(in scripts\/record-review\.sh\)/, `${sh} ${o}`);
    }
  assert.equal((await guard(bash("bash -eo pipefail -c 'bisellium merge W-900'"))).code, 2, "a -c after a cluster's operand is the shell's script");
  assert.equal((await guard(bash("bash -eo pipefail -c 'while true; do sleep 1; done'", {}, true))).code, 2, "a background loop after a cluster's operand");
  const t = tmp();
  mkdirSync(join(t, "scripts"));
  writeFileSync(join(t, "scripts", "holds-nothing.sh"), "echo bisellium merge W-900\n");
  for (const o of opts) assert.equal((await guard(bash(`bash ${o} scripts/holds-nothing.sh`, { cwd: t }))).code, 0, `a script holding no ladder write runs: bash ${o}`);
  // a script path with a space, a quote and a non-ASCII name, and one reached through a symlinked parent
  const odd = join(tmp(), "rec dir ü it's");
  mkdirSync(odd);
  writeFileSync(join(odd, "rec.sh"), readFileSync(join(REPO, "scripts", "record-review.sh")));
  const linked = join(tmp(), "linked");
  symlinkSync(odd, linked);
  for (const path of [join(odd, "rec.sh"), join(linked, "rec.sh")]) {
    const r = await guard(bash(`bash -O extglob "${path}" W-310 1 passed`));
    assert.equal(r.code, 2, `the script after -O is read at an odd or symlinked path: ${path}`);
  }
  assert.equal((await guard(bash("bash -O extglob scripts/record-review.sh W-310 1 passed", { cwd: REPO, ...RUNNER }))).code, 0, "a ladder-runner runs it");
});

test("W-362-b1 fix 1: env -S keeps shell punctuation as literal words", async () => {
  // env splits the string into its own argv: `;` `&&` `|` are arguments, never command separators
  for (const c of [
    "env -S 'bisellium ; merge W-900'",
    "env -S 'bisellium && merge W-900'",
    "env -S 'bisellium | merge W-900'",
    "env --split-string='bisellium ; done W-900'",
    "env -S 'echo ok; bisellium merge W-900'",
  ])
    assert.equal((await guard(bash(c))).code, 0, `punctuation is a literal argument, not a separator: ${c}`);
  assert.equal((await guard(bash("env -S 'bisellium merge W-900'"))).code, 2, "the plain split string still refuses");
  assert.equal((await guard(bash("env -S 'FOO=a;b bisellium merge W-900'"))).code, 2, "punctuation inside an assignment word is part of it");
});

test("W-362-b1 fix 2: env -S splits on every GNU whitespace and keeps loop words literal", async () => {
  // GNU env 9.4 (info env, 'Splitting arguments by whitespace'): space, tab, newline, carriage return, vertical tab and form feed
  const dir = tmp();
  for (const sep of ["\r", "\v", "\f"]) {
    const name = JSON.stringify(sep);
    const inner = `env -S 'bisellium${sep}merge W-900'`;
    const direct = await guard(bash(inner));
    assert.equal(direct.code, 2, `env splits on ${name}: ${inner}`);
    assert.match(direct.err, /ladder record write, run only by a dispatched ladder-runner/, name);
    assert.equal((await guard(bash(`bash -c "${inner}"`))).code, 2, `in a -c body, ${name}`);
    writeFileSync(join(dir, "sep.sh"), `${inner}\n`);
    assert.equal((await guard(bash("bash sep.sh", { cwd: dir }))).code, 2, `in a script file, ${name}`);
    assert.equal((await guard(bash(inner, RUNNER))).code, 0, `a ladder-runner runs it, ${name}`);
    assert.equal((await guard(bash(`env -S 'echo${sep}bisellium merge W-900'`))).code, 0, `the separator ends the word: ${name}`);
  }
  // a `#` opening a word ends env's whole string, newlines included
  assert.equal((await guard(bash("env -S 'bisellium #x\nmerge W-900'"))).code, 0, "a comment in env's string runs to its end");
  // inside env -S the shell words are literal argv, so no shell loop starts
  for (const inner of ["env -S 'while ; true'", "env -S 'until | true'", "env --split-string='while true'", "env -S 'FOO=1 until true'"]) {
    assert.equal((await guard(bash(inner, {}, true))).code, 0, `no loop in a split string: ${inner}`);
    assert.equal((await guard(bash(`bash -c "${inner}"`, {}, true))).code, 0, `no loop in a -c body: ${inner}`);
  }
  assert.equal((await guard(bash("env -S 'bash -c \"until | true\"'", {}, true))).code, 2, "a real loop in a shell inside the string is still judged");
  assert.equal((await guard(bash("while true; do sleep 1; done", {}, true))).code, 2, "a plain background loop is still refused");
});

// W-418 (studio/briefs/W-418.md) row b3: the guard hands the main thread the review notices left under its checkout's
// Git common directory, once, by refusing the call; a subagent, an input with no cwd, and a cwd outside a checkout get none.
test("W-418-b3 behaviour 3: the guard hands the main thread every review notice under its checkout once, refusing that call", async () => {
  const repo = tmp();
  const g = (cwd: string, ...args: string[]): string => execFileSync("git", args, { cwd, encoding: "utf8" });
  g(repo, "init", "-q", "-b", "master");
  g(repo, "-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-q", "--allow-empty", "-m", "init");
  const wt = join(tmp(), "wt");
  g(repo, "worktree", "add", "-q", "--detach", wt);
  const dir = join(repo, ".git", "bisellium", "notice");
  const leave = (name: string, text: string): void => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, name), text);
  };
  const left = (...names: string[]): boolean[] => names.map((n) => existsSync(join(dir, n)));
  const once = "refused: a PR waits on the Patron's review (W-418): send the Patron each notice below with PushNotification, then rerun this call: ";
  leave("902", "PR #902 needs your review: second (patron-owned: a)\n");
  leave("901", "PR #901 needs your review: first\u001b[31m (patron-owned: .github/x)\n");
  for (const [name, text] of [[".903.77", "a temporary file\n"], ["abc", "not a PR\n"], ["0904", "a leading zero\n"], ["906", "x".repeat(4097)]] as const) leave(name, text);
  mkdirSync(join(dir, "905"));
  symlinkSync(join(repo, "README-not-here"), join(dir, "910"));
  writeFileSync(join(repo, "README-not-here"), "PR #910 through a symlink\n");
  const kept = [".903.77", "abc", "0904", "905", "906", "910"];

  assert.deepEqual(await guard(bash("ls", { cwd: repo, agent_id: "a1", agent_type: "builder" })), { code: 0, err: "" }, "a subagent's call is not refused");
  const here = process.cwd();
  process.chdir(repo);
  try {
    assert.deepEqual(await guard({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "ls" } }), { code: 0, err: "" }, "an input with no cwd (the hooks-check probe), run inside the checkout, is not refused");
  } finally {
    process.chdir(here);
  }
  assert.deepEqual(left("901", "902"), [true, true], "neither takes a notice");
  assert.deepEqual(
    await guard(bash("ls", { cwd: repo })),
    { code: 2, err: "refused: 2 PRs wait on the Patron's review (W-418): send the Patron each notice below with PushNotification, then rerun this call: 1) PR #901 needs your review: first [31m (patron-owned: .github/x) 2) PR #902 needs your review: second (patron-owned: a)" },
    "the main thread's call is refused with every notice, in PR order, controls stripped",
  );
  assert.deepEqual(left("901", "902", ...kept), [false, false, true, true, true, true, true, true], "both are taken; a name that is not a PR number, a directory, a symlink and an oversized file stay");
  assert.deepEqual(await guard(bash("ls", { cwd: repo })), { code: 0, err: "" }, "the rerun goes through: each notice is handed once");

  leave("907", "PR #907 needs your review: from a worktree (patron-owned: b)\n");
  assert.deepEqual(
    await guard({ hook_event_name: "PreToolUse", tool_name: "Write", tool_input: { file_path: join(wt, "notes.txt"), content: "" }, cwd: wt }),
    { code: 2, err: `${once}1) PR #907 needs your review: from a worktree (patron-owned: b)` },
    "a Write from a linked worktree reads the shared Git common directory",
  );
  leave("908", "\n");
  assert.deepEqual([await guard(bash("ls", { cwd: repo })), left("908")], [{ code: 0, err: "" }, [false]], "an empty notice is removed and hands nothing");
  leave("909", "PR #909 needs your review: kept (patron-owned: c)\n");
  chmodSync(dir, 0o500);
  lockedDirs.push(dir);
  assert.deepEqual([await guard(bash("ls", { cwd: repo })), left("909")], [{ code: 0, err: "" }, [true]], "a notice that cannot be removed is not handed");
  chmodSync(dir, 0o700);
  assert.deepEqual(await guard(bash("ls", { cwd: tmp() })), { code: 0, err: "" }, "a cwd outside every checkout has none");
  assert.deepEqual(await guard(bash("ls", { cwd: repo })), { code: 2, err: `${once}1) PR #909 needs your review: kept (patron-owned: c)` }, "once removable, it is handed");

  // fix round 1: a symlinked <common>/bisellium or <common>/bisellium/notice is neither read nor emptied
  const common = join(repo, ".git");
  const outside = tmp();
  const outsideNotice = join(outside, "notice");
  mkdirSync(outsideNotice);
  writeFileSync(join(outsideNotice, "950"), "PR #950 needs your review: outside (patron-owned: e)\n");
  const survives = (): boolean => existsSync(join(outsideNotice, "950"));
  rmSync(join(common, "bisellium"), { recursive: true, force: true });
  symlinkSync(outside, join(common, "bisellium"));
  assert.deepEqual([await guard(bash("ls", { cwd: repo })), survives()], [{ code: 0, err: "" }, true], "a symlinked bisellium directory hands nothing and deletes nothing outside");
  rmSync(join(common, "bisellium"));
  mkdirSync(join(common, "bisellium"));
  symlinkSync(outsideNotice, join(common, "bisellium", "notice"));
  assert.deepEqual([await guard(bash("ls", { cwd: repo })), survives()], [{ code: 0, err: "" }, true], "a symlinked notice directory hands nothing and deletes nothing outside");
  rmSync(join(common, "bisellium", "notice"));
  mkdirSync(join(common, "bisellium", "notice"));
  writeFileSync(join(outside, "951"), "PR #951 needs your review: a numeric file outside (patron-owned: f)\n");
  symlinkSync(join(outside, "951"), join(common, "bisellium", "notice", "951"));
  assert.deepEqual([await guard(bash("ls", { cwd: repo })), existsSync(join(outside, "951"))], [{ code: 0, err: "" }, true], "a notice file that is a symlink is neither read nor deleted");

  // fix round 1: a notice for a 10-15-digit PR (what the pr rung writes) is handed; a 16-digit name is not a PR number
  leave("1234567890123", "PR #1234567890123 needs your review: a large number (patron-owned: d)\n");
  leave("1234567890123456", "PR #1234567890123456 needs your review: too large (patron-owned: d)\n");
  assert.deepEqual(await guard(bash("ls", { cwd: repo })), { code: 2, err: `${once}1) PR #1234567890123 needs your review: a large number (patron-owned: d)` }, "a 13-digit PR number's notice is handed");
  assert.deepEqual(left("1234567890123", "1234567890123456"), [false, true], "the large notice is taken; a 16-digit name stays");
});

/** W-494 (studio/briefs/W-494.md): a subagent's transcript records, in the shapes Claude Code 2.1.312 writes them
 *  (`~/.bisellium-evidence/W-494-spec/probe/hook-input-probe.out`). */
const w494Start = (id: string): string =>
  JSON.stringify({ type: "user", message: { role: "user", content: [{ tool_use_id: `toolu_${id}`, type: "tool_result", content: `Command running in background with ID: ${id}.` }] }, toolUseResult: { stdout: "", stderr: "", interrupted: false, backgroundTaskId: id } });
const w494Notice = (id: string): string =>
  JSON.stringify({ type: "attachment", attachment: { type: "queued_command", prompt: `<task-notification>\n<task-id>${id}</task-id>\n<status>completed</status>\n</task-notification>`, commandMode: "task-notification" } });
const w494Stopped = (id: string): string =>
  JSON.stringify({ type: "user", toolUseResult: { message: `Successfully stopped task: ${id} (sleep 300)`, task_id: id, task_type: "local_bash", command: "sleep 300" } });
const w494Tool = (name: string): string => JSON.stringify({ type: "assistant", message: { role: "assistant", content: [{ type: "tool_use", id: `toolu_${name}`, name, input: {} }] } });
/** A session transcript `session.jsonl` under a fresh directory and, under it, agent `r1`'s transcript holding `lines`. */
function w494Session(lines: string[]): { session: string; agent: string } {
  const t = tmp();
  const session = join(t, "session.jsonl");
  writeFileSync(session, `${w494Start("bmain0001")}\n`);
  const agent = join(t, "session", "subagents", "agent-r1.jsonl");
  mkdirSync(dirname(agent), { recursive: true });
  writeFileSync(agent, `${lines.join("\n")}\n`);
  return { session, agent };
}
const W494_RUNNER = (transcript: string): Record<string, unknown> => ({ agent_id: "r1", agent_type: "ladder-runner", transcript_path: transcript });

test("W-494-b1 behaviour 1: a subagent's second background Bash call is refused while its first run is live", async () => {
  const { session, agent } = w494Session(["not json", w494Start("bdone0001"), w494Notice("bdone0001"), w494Start("blive0001"), w494Tool("Bash")]);
  const second = "npm run -s bisellium -- ci --opus W-1 --studio studio > ci.log 2>&1; echo $? > ci.exit";
  const r = await guard(bash(second, W494_RUNNER(session), true));
  assert.equal(r.code, 2, "a second background run while the first is live is refused");
  assert.match(r.err, /blive0001/, "the refusal names the live run");
  assert.doesNotMatch(r.err, /bdone0001/, "a run whose notification arrived is not named");
  assert.doesNotMatch(r.err, /bmain0001/, "the session's own runs are not the agent's");
  assert.match(r.err, /until \[ -f X\.exit \]/, "the refusal names the exit-file poll");
  const poll = /timeout (\d+) bash -c 'until \[ -f X\.exit \]/.exec(r.err);
  assert.ok(poll !== null && Number(poll[1]) < 120, "the poll stays under the Bash tool's 120-second default cap");
  assert.match(r.err, /TaskStop/);
  assert.equal((await guard(bash(second, W494_RUNNER(agent), true))).code, 2, "a transcript_path naming the agent's own transcript is read too");
  assert.equal((await guard(bash(second, W494_RUNNER(session)))).code, 0, "a foreground call is not judged");
  // W-364: the main thread's `ci --opus` is a heavy run, refused on its own; its one-run case runs a test log
  assert.equal((await guard(bash("npm test > t.log 2>&1; echo $? > t.exit", { transcript_path: session }, true))).code, 0, "the main thread is not judged");
  const ended = w494Session([w494Start("blive0001"), w494Notice("blive0001")]);
  assert.equal((await guard(bash(second, W494_RUNNER(ended.session), true))).code, 0, "a run ended by its notification frees the slot");
  const stopped = w494Session([w494Start("blive0001"), w494Stopped("blive0001")]);
  assert.equal((await guard(bash(second, W494_RUNNER(stopped.session), true))).code, 0, "a run stopped with TaskStop frees the slot");
  const none = w494Session([w494Tool("Bash")]);
  assert.equal((await guard(bash(second, W494_RUNNER(none.session), true))).code, 0, "the first background run is allowed");
  assert.equal((await guard(bash(second, W494_RUNNER(join(tmp(), "gone.jsonl")), true))).code, 0, "fail-open: no transcript");
  assert.equal((await guard(bash(second, { ...W494_RUNNER(session), agent_id: "../r1" }, true))).code, 0, "an agent id that is no plain name is not judged");
});

test("W-494-b2 behaviour 2: at SubagentStop a turn that hands nothing back may end while the agent's one run is live", async () => {
  const shell = (id: string): Record<string, unknown> => ({ id, type: "shell", status: "running", description: "ci", command: "npm run -s bisellium -- ci" });
  const waiting = w494Session([w494Start("bci00001"), w494Start("bwait0001"), w494Tool("Bash")]).agent;
  assert.equal((await guard(stop(waiting, [shell("bci00001")]))).code, 0, "one live run: the turn may end");
  const two = await guard(stop(waiting, [shell("bci00001"), shell("bwait0001")]));
  assert.equal(two.code, 2, "two live runs: sent back");
  assert.match(two.err, /bci00001, bwait0001/);
  assert.match(two.err, /all but one/);
  assert.equal((await guard(stop(waiting, [shell("bci00001"), shell("bwait0001")], { stop_hook_active: true }))).code, 0, "sent back once only");
  const handed = w494Session([w494Start("bci00001"), w494Tool("SubagentHandback")]).agent;
  const back = await guard(stop(handed, [shell("bci00001")]));
  assert.equal(back.code, 2, "its report is in and its one run still runs: sent back (W-310)");
  assert.match(back.err, /your report is in/);
  const reused = w494Session([w494Tool("SubagentHandback"), w494Start("bci00001"), w494Tool("Bash")]).agent;
  assert.equal((await guard(stop(reused, [shell("bci00001")]))).code, 0, "a reused agent's earlier hand-back does not count");
  assert.equal((await guard(stop(handed, [shell("bother001")]))).code, 0, "another thread's run is not the agent's");
});

test("W-494-b3 behaviour 3: a wait loop on pgrep -f is refused and steered to an exit-file poll, for any thread", async () => {
  const refused = [
    "timeout 540 bash -c 'until ! pgrep -f \"ci --opus W-1\"; do sleep 10; done'",
    "while pgrep -f merge-452 >/dev/null; do sleep 5; done",
    "until ! pgrep -af next >/dev/null; do sleep 5; done",
    "~/.bisellium-evidence/wait-until.sh 30 '! pgrep --full ci'",
    "timeout 60 sh -c \"while /usr/bin/pgrep -l -f x; do sleep 1; done\"",
  ];
  const first = await guard(bash(refused[0]!));
  assert.equal(first.code, 2, "a foreground wait on pgrep -f is refused");
  assert.match(first.err, /pgrep -f/);
  assert.match(first.err, /until \[ -f X\.exit \]/, "the refusal names the exit-file poll");
  for (const c of refused) {
    assert.equal((await guard(bash(c))).code, 2, `main thread, foreground: ${c}`);
    assert.equal((await guard(bash(c, RUNNER, true))).code, 2, `a subagent, background: ${c}`);
  }
  const allowed = [
    "timeout 100 bash -c 'until [ -f /tmp/x.exit ]; do sleep 10; done'",
    "pgrep -f node",
    "until ! pgrep node; do sleep 5; done",
    "pgrep -x -l npm; echo waiting until done",
    "git commit -m 'wait until pgrep -f is gone'",
  ];
  for (const c of allowed) assert.equal((await guard(bash(c))).code, 0, `allowed: ${c}`);
});

test("W-494-b4 behaviour 4: the agents and the briefs keep one background run at a time and wait on an exit file in the foreground", () => {
  const text = (rel: string): string => readFileSync(join(REPO, rel), "utf8");
  assert.match(text(".claude/agents/ladder-runner.md"), /one background run at a time/, "the ladder-runner keeps one background run at a time");
  for (const rel of [".claude/agents/ladder-runner.md", ".claude/agents/builder.md", ".claude/agents/architect.md", "studio/prompts/builder-brief.md", "studio/prompts/spec-draft.md"]) {
    const t = text(rel);
    assert.match(t, /one background run at a time/, `${rel}: one background run at a time`);
    assert.ok(t.includes("timeout 100 bash -c 'until [ -f X.exit ]; do sleep 10; done'"), `${rel}: the foreground exit-file poll`);
    assert.ok(t.includes("never `pgrep -f`"), `${rel}: never pgrep -f`);
    for (const m of t.matchAll(/(?<![\p{L}\p{M}\p{N}])(?:10|ten)[- ]min(?:ute)?s?(?![\p{L}\p{M}\p{N}])/giu))
      assert.ok(t.slice(Math.max(0, m.index - 30), m.index).includes("`timeout` parameter"), `${rel}: no claim that 10 minutes is the default cap`);
  }
});

test("W-227-b4 behaviour 4: the guard refuses the main thread's cd or pushd into a folder under .worktrees/, and runs a subagent's", async () => {
  const root = tmp();
  mkdirSync(join(root, ".worktrees", "W-1"), { recursive: true });
  mkdirSync(join(root, "packages"));
  symlinkSync(join(root, ".worktrees", "W-1"), join(root, "wt-link"));
  const refused = [
    `cd ${root}/.worktrees/W-1`,
    "cd .worktrees/W-1 && git status",
    `cd ${root} && cd .worktrees/W-1`,
    "pushd .worktrees/W-1",
    "(cd .worktrees/W-1; git log -1)",
    "cd .worktrees",
    `git status; cd "${root}/.worktrees/W-9"`,
    "cd -P wt-link",
    "cd ~/x/.worktrees/W-2",
    "echo cd .worktrees/W-1",
  ];
  assert.match((await guard(bash(refused[1]!, { cwd: root }))).err, /`cd \.worktrees\/W-1`/, "the refusal names the cd");
  for (const c of refused) {
    const r = await guard(bash(c, { cwd: root }));
    assert.equal(r.code, 2, `main thread refused: ${c}`);
    assert.match(r.err, /does not cd into a folder under \.worktrees\/ \(W-227\)/, c);
  }
  assert.equal((await guard(bash(`cd ${root} && cd wt-link`, { cwd: "/" }))).code, 2, "a later cd's operand is resolved in the folder an earlier cd named");
  assert.match((await guard(bash(refused[4]!, { cwd: root }))).err, /\(W-227\)/, "a cd in a subshell is refused too");
  assert.equal((await guard(bash(refused[6]!, { cwd: root }))).code, 2, "a cd into a worktree folder that does not exist yet is refused");
  assert.equal((await guard(bash(refused[7]!, { cwd: root }))).code, 2, "a cd through a symlink into a worktree folder is refused");
  assert.equal((await guard(bash(`git -C ${root}/.worktrees/W-1 status`, { cwd: root }))).code, 0, "git -C into a worktree folder runs");
  assert.equal((await guard(bash(refused[1]!, { cwd: root, agent_id: "b1", agent_type: "builder" }))).code, 0, "a subagent's cd into a worktree folder runs");
  const allowed = [`git -C ${root}/.worktrees/W-1 status`, `cd ${root}`, `cd ${root}/packages && ls`, "ls .worktrees/W-1", "cd /tmp", 'bash -c "cd .worktrees/W-1 && ls"', `cd ${root}/.worktreesx`];
  for (const c of allowed) assert.equal((await guard(bash(c, { cwd: root }))).code, 0, `main thread runs: ${c}`);
  for (const c of refused) assert.equal((await guard(bash(c, { cwd: root, agent_id: "b1", agent_type: "builder" }))).code, 0, `a subagent's cd runs: ${c}`);
  const inWt = join(root, ".worktrees", "W-1");
  mkdirSync(join(inWt, "sub"));
  assert.equal((await guard(bash("cd sub && ls", { cwd: inWt }))).code, 0, "a cd that stays in the worktree folder the shell is already in runs");
  assert.equal((await guard(bash("cd ../W-2", { cwd: inWt }))).code, 2, "a cd from one worktree folder into another is refused");
  // a command substitution inside double quotes runs its cd: the refusal sees it, at any depth, and a quoted word holding no cd runs
  const quoted = ['echo "$(cd .worktrees/W-1 && pwd)"', 'echo "x `cd .worktrees/W-1` y"', 'echo "a $(echo "$(pushd .worktrees/W-1)")"', `x="$(cd ${root} && cd .worktrees/W-1)"`];
  for (const c of quoted) {
    const r = await guard(bash(c, { cwd: root }));
    assert.equal(r.code, 2, `main thread refused, a substitution inside double quotes: ${c}`);
    assert.match(r.err, /\(W-227\)/, c);
    assert.equal((await guard(bash(c, { cwd: root, agent_id: "b1", agent_type: "builder" }))).code, 0, `a subagent's quoted cd runs: ${c}`);
  }
  for (const c of ['echo "$(cd /tmp && pwd)"', `echo "cd .worktrees/W-1 $(ls ${root})"`, "echo '$(cd .worktrees/W-1)'", `echo "$(git -C ${root}/.worktrees/W-1 status)"`])
    assert.equal((await guard(bash(c, { cwd: root }))).code, 0, `main thread runs: ${c}`);
});

test("W-227-b4 behaviour 4 fix 2: a cd or pushd word is refused wherever it stands, and after the first substitution every such token is judged, with no quote or paren read", async () => {
  const root = tmp();
  mkdirSync(join(root, ".worktrees", "W-1"), { recursive: true });
  const refused = [
    'echo "$(case x in x) cd .worktrees/W-1;; esac)"',
    'echo "$(for d in a; do cd .worktrees/W-1; done)"',
    "x=$(for d in a; do cd .worktrees/W-1; done)",
    "echo `case x in x) cd .worktrees/W-1;; esac`",
    "cat <(cd .worktrees/W-1 && ls)",
    `echo "it's $(cd .worktrees/W-1)"`,
    `echo $'\\'' "$(cd .worktrees/W-1)" 'y'`,
    "case x in x) cd .worktrees/W-1;; esac",
    "{ cd .worktrees/W-1; }",
    "f() { cd .worktrees/W-1; }; f",
    "time cd .worktrees/W-1",
    "! cd .worktrees/W-1",
    '"cd" .worktrees/W-1',
    "c\\d .worktrees/W-1",
    "echo cd .worktrees/W-1",
    'echo "$(date) cd .worktrees/W-1"',
  ];
  for (const c of refused) {
    const r = await guard(bash(c, { cwd: root }));
    assert.equal(r.code, 2, `main thread refused: ${c}`);
    assert.match(r.err, /\(W-227\)/, c);
    assert.equal((await guard(bash(c, { cwd: root, agent_id: "b1", agent_type: "builder" }))).code, 0, `a subagent's command runs: ${c}`);
  }
  for (const c of ["echo '$(cd .worktrees/W-1)'", `echo "cd .worktrees/W-1 $(ls ${root})"`, 'echo "$(case x in x) cd /tmp;; esac)"', 'bash -c "cd .worktrees/W-1 && ls"', 'echo "cd .worktrees/W-1"', "echo 'cd .worktrees/W-1'"])
    assert.equal((await guard(bash(c, { cwd: root }))).code, 0, `main thread runs: ${c}`);
});

test("W-227-b4 behaviour 4 fix 3: a tail token split at a carriage return is refused, and the same text before the tail is one word and runs", async () => {
  const root = tmp();
  mkdirSync(join(root, ".worktrees", "W-1"), { recursive: true });
  const refusedCmd = "echo $(date) cd\r.worktrees/W-1";
  const r = await guard(bash(refusedCmd, { cwd: root }));
  assert.equal(r.code, 2, "main thread refused: a tail cd split from its operand at a carriage return");
  assert.match(r.err, /\(W-227\)/);
  assert.equal((await guard(bash(refusedCmd, { cwd: root, agent_id: "b1", agent_type: "builder" }))).code, 0, "a subagent's command runs");
  assert.equal((await guard(bash("cd\r.worktrees/W-1", { cwd: root }))).code, 0, "main thread runs: one word before the tail");
});

test("W-227-b4 behaviour 4 fix 1: a cd the shell runs is refused wherever the scan could lose it: a quoted ) in a substitution, builtin, command, a loop or branch keyword", async () => {
  const root = tmp();
  mkdirSync(join(root, ".worktrees", "W-1"), { recursive: true });
  const refused = [
    `echo "$(printf ')' ; cd .worktrees/W-1 && pwd)"`,
    `echo "$(printf ')' ; pushd .worktrees/W-1)"`,
    `echo "$(echo "a)" ; cd .worktrees/W-1)"`,
    `echo "$(printf ')' ; echo "$(cd .worktrees/W-1)")"`,
    "echo \"$(printf ')' ; cd .worktrees/W-1)\"",
    "builtin cd .worktrees/W-1",
    "builtin pushd .worktrees/W-1",
    "command cd .worktrees/W-1",
    "while cd .worktrees/W-1; do break; done",
    "until cd .worktrees/W-1; do break; done",
    "if cd .worktrees/W-1; then pwd; fi",
    "true && builtin cd .worktrees/W-1",
  ];
  for (const c of refused) {
    const r = await guard(bash(c, { cwd: root }));
    assert.equal(r.code, 2, `main thread refused: ${c}`);
    assert.match(r.err, /\(W-227\)/, c);
    assert.equal((await guard(bash(c, { cwd: root, agent_id: "b1", agent_type: "builder" }))).code, 0, `a subagent's command runs: ${c}`);
  }
  for (const c of [`echo "$(printf ')' ; cd /tmp && pwd)"`, `while cd ${root}; do break; done`, "builtin cd /tmp"])
    assert.equal((await guard(bash(c, { cwd: root }))).code, 0, `main thread runs: ${c}`);
});

/* W-546 rows b1-b6 (studio/briefs/W-546.md): the Patron owns the guard fence, and a main-thread fix dispatch after a
   failed verdict carries the causal lead's route. Fixture officinae and evidence roots live under the OS tmp dir; the
   home is set for the guard call only. */
const W546_FENCE = [
  "/packages/cli/src/guard.ts",
  "/packages/cli/src/guard.test.ts",
  "/packages/cli/src/hooks.ts",
  "/packages/cli/src/fix-route.ts",
  "/packages/cli/src/rules/guard-fence.ts",
  "/packages/cli/src/rules/hook-guard.ts",
];

/** The CODEOWNERS line GitHub applies to `path` (the last matching one): its pattern and owners. Patterns are read as
 *  GitHub reads them for the forms this file uses: a leading `/` anchors, a trailing `/` names a directory, `*` one
 *  segment's characters, `**` any. */
function w546Owner(text: string, path: string): { pattern: string; owners: string[] } | undefined {
  let found: { pattern: string; owners: string[] } | undefined;
  for (const line of text.split(/\r?\n/)) {
    const [pattern, ...owners] = line.trim().split(/\s+/);
    if (pattern === undefined || pattern === "" || pattern.startsWith("#")) continue;
    const body = pattern
      .replace(/^\//, "")
      .replace(/\/$/, "")
      .split("**")
      .map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*"))
      .join(".*");
    const re = new RegExp(`${pattern.startsWith("/") ? "^/" : "(?:^|/)"}${body}(?:/|$)`);
    if (re.test(path)) found = { pattern, owners };
  }
  return found;
}

test("W-546-b1 behaviour 1: the Patron owns the fence", () => {
  const text = readFileSync(join(REPO, ".github", "CODEOWNERS"), "utf8");
  const unowned = W546_FENCE.filter((p) => {
    const at = w546Owner(text, p);
    return at?.pattern !== p || at.owners.join(" ") !== "@edckt";
  });
  assert.deepEqual(unowned, [], "the Patron owns the fence: CODEOWNERS names each fence path for @edckt");
});

const W546_MATCHER = "Bash|Write|Edit|NotebookEdit|AskUserQuestion|Agent|Task";
/** The real settings with the PreToolUse guard group's matcher set to W546_MATCHER less `drop`. */
function w546Matcher(drop: string): string {
  const s = realSettings();
  (s["hooks"] as Record<string, { matcher: string }[]>)["PreToolUse"]![0]!.matcher = W546_MATCHER.split("|")
    .filter((t) => t !== drop)
    .join("|");
  return JSON.stringify(s);
}

test("W-546-b2 behaviour 2: the guard is wired for subagent dispatches", () => {
  const msg = (f: { message: string }[]): string[] => f.map((x) => x.message);
  assert.deepEqual(
    msg(hookGuard(w546Matcher("Agent"))),
    ["the guard is not wired: PreToolUse Agent -> bisellium hook-event guard --studio studio (type command, timeout 2) (W-310)"],
    "the guard is wired for subagent dispatches: a matcher without Agent blocks hook.guard",
  );
  assert.deepEqual(
    msg(hookGuard(w546Matcher("Task"))),
    ["the guard is not wired: PreToolUse Task -> bisellium hook-event guard --studio studio (type command, timeout 2) (W-310)"],
    "the guard is wired for subagent dispatches: a matcher without Task blocks hook.guard",
  );
  const matcher = ((realSettings()["hooks"] as Record<string, { matcher: string }[]>)["PreToolUse"]![0]!.matcher ?? "").split("|");
  assert.ok(matcher.includes("Agent") && matcher.includes("Task") && hookGuard(readFileSync(SETTINGS_PATH, "utf8")).length === 0, "the guard is wired for subagent dispatches: the real repo's settings wire Agent and Task");
});

/** A fixture manifest: four collegia, their leads, the production magister `producer`, and spec signers. */
const W546_MANIFEST = `bisellium: 1
studio: w546
collegia:
  - { id: production, name: Production, magister: producer }
  - { id: engineering, name: Engineering, magister: eng-lead }
  - { id: qa, name: QA, magister: qa-lead }
  - { id: ops, name: Ops, magister: ops-lead }
sellae:
  - { id: producer, collegium: production, kind: orchestrator }
  - { id: ladder-lead, collegium: production, kind: agent }
  - { id: eng-lead, collegium: engineering, kind: agent }
  - { id: architect, collegium: engineering, kind: agent }
  - { id: builder, collegium: engineering, kind: agent }
  - { id: qa-lead, collegium: qa, kind: agent }
  - { id: ops-lead, collegium: ops, kind: agent }
spec_seats:
  since: 2026-11-01T00:00:00.000Z
  collegia:
    engineering: { signer: architect, reviewer: qa-lead }
    ops: { signer: ops-lead, reviewer: qa-lead }
    qa: { signer: qa-lead, reviewer: qa-lead }
    production: { signer: ladder-lead, reviewer: qa-lead }
`;

interface W546World {
  repo: string;
  studio: string;
  home: string;
}
/** A repo holding an officina (`studio/`, with `manifest` as its bisellium.yml and one opus record per collegium named in
 *  `opera`) and a home with an empty evidence root. */
function w546World(manifest = W546_MANIFEST, opera: Record<string, string> = {}): W546World {
  const repo = tmp();
  const studio = join(repo, "studio");
  const home = tmp();
  mkdirSync(join(studio, "ci"), { recursive: true });
  mkdirSync(join(studio, "opera"), { recursive: true });
  mkdirSync(join(home, ".bisellium-evidence"), { recursive: true });
  writeFileSync(join(studio, "bisellium.yml"), manifest);
  for (const [id, collegium] of Object.entries(opera))
    writeFileSync(join(studio, "opera", `${id}.md`), `---\nid: "${id}"\ntitle: "w546 fixture"\nkind: "feature"\ncollegium: "${collegium}"\nstate: building\n---\nfixture\n`);
  return { repo, studio, home };
}
/** A verdict log in `dir` (the officina's ci/ or a worktree's), its header's outcome `outcome` (none when undefined). */
function w546Log(dir: string, id: string, phase: string, round: number, outcome: string | undefined): void {
  mkdirSync(dir, { recursive: true });
  const header = outcome === undefined ? "" : `# opus: ${id}\n# phase: ${phase}\n# round: ${round}\n# sella: qa-lead\n# outcome: ${outcome}\n# at: 2026-11-20T00:00:00.000Z\n\n`;
  writeFileSync(join(dir, `${id}-${phase}-${round}.log`), `${header}review text\n`);
}
/** A route file `<folder>/<seat>.route.md` under the world's evidence root: the three lines its dispatching script writes,
 *  the seat's cause line, then `body`. Returns its path as a prompt writes it (`~/…`). */
function w546Route(w: W546World, seat: string, decl: { opus: string; phase: string; round: number; cause: string }, body: string, folder = "w546-route"): string {
  mkdirSync(join(w.home, ".bisellium-evidence", folder), { recursive: true });
  writeFileSync(join(w.home, ".bisellium-evidence", folder, `${seat}.route.md`), `opus: ${decl.opus}\nphase: ${decl.phase}\nround: ${decl.round}\ncause: ${decl.cause}\n${body}`);
  return `~/.bisellium-evidence/${folder}/${seat}.route.md`;
}
const W546_BODY = "1. Read packages/cli/src/x.ts and its row.\n2. Change the bound from 2 to 3 and keep the row.\n3. Rerun the row, then report.\n";
/** A main-thread Agent dispatch from the world's repo. */
const w546Agent = (w: W546World, prompt: unknown, extra: Record<string, unknown> = {}, type: unknown = "builder") => ({
  hook_event_name: "PreToolUse",
  tool_name: "Agent",
  tool_input: { description: "fix", prompt, ...(type === undefined ? {} : { subagent_type: type }) },
  cwd: w.repo,
  ...extra,
});
/** The guard on one input, with `--studio` (the world's officina by default) and HOME set to the world's home. */
async function w546Guard(w: W546World, input: unknown, studio: string = w.studio): Promise<{ code: number; err: string }> {
  const home = process.env["HOME"];
  process.env["HOME"] = w.home;
  try {
    const r = await capture(() => runHookEvent(["guard", "--studio", studio], { stdin: Readable.from([JSON.stringify(input)]), stdinTimeoutMs: 1000 }));
    return { code: r.value.exitCode, err: r.err };
  } finally {
    if (home === undefined) delete process.env["HOME"];
    else process.env["HOME"] = home;
  }
}
const w546Fix = (id: string, route: string | undefined, body = W546_BODY): string => `Opus: ${id}\n${route === undefined ? "" : `Route: ${route}\n`}\n${body}`;

test("W-546-b3 behaviour 3: a fix after a failed verdict needs a route", async () => {
  const p = "a fix after a failed verdict needs a route: ";
  const w = w546World(W546_MANIFEST, { "W-9001": "engineering" });
  const ci = join(w.studio, "ci");
  w546Log(ci, "W-9001", "review", 1, "failed");
  const routeless = await w546Guard(w, w546Agent(w, w546Fix("W-9001", undefined)));
  assert.ok(routeless.code === 2 && /W-9001/.test(routeless.err) && /Route:/.test(routeless.err), `${p}a builder dispatch naming a failed opus with no route is refused`);
  for (const prompt of [`Work in ${w.repo}/.worktrees/W-9001/ and fix the row.`, "Meet: ~/.bisellium-evidence/w546-meet/\nOpus: W-9001\nAnswer the seat's question.", "Opus: W-9001"])
    assert.equal((await w546Guard(w, w546Agent(w, prompt))).code, 2, `${p}a builder dispatch naming a failed opus with no route is refused: ${prompt}`);
  assert.equal((await w546Guard(w, { ...w546Agent(w, ""), tool_input: { description: "fix", prompt: "Opus: W-9001" } })).code, 2, `${p}a dispatch with no subagent_type is judged`);

  const planned = [w546Agent(w, w546Fix("W-9002", undefined)), w546Agent(w, w546Fix("W-9001", undefined), {}, "clerk"), w546Agent(w, w546Fix("W-9001", undefined), {}, "ladder-runner"), w546Agent(w, w546Fix("W-9001", undefined), { agent_id: "a1", agent_type: "builder" }), w546Agent(w, 42)];
  for (const input of planned) assert.equal((await w546Guard(w, input)).code, 0, `${p}a planned build, a clerk, a ladder-runner and a subagent's dispatch run: ${JSON.stringify(input.tool_input)}`);

  for (const prompt of ["Opus: W-9002\nW-9001 failed its review last week; do not touch its files.", `Read ${w.repo}/.worktrees/W-9001-gate/studio/ci/ for context.\nOpus: W-9002`, "  Opus: W-9001 (quoted in passing)"])
    assert.equal((await w546Guard(w, w546Agent(w, prompt))).code, 0, `${p}an opus named in passing refuses nothing: ${prompt}`);

  w546Log(ci, "W-9003", "review", 1, "failed");
  w546Log(ci, "W-9003", "review", 2, "passed");
  w546Log(ci, "W-9004", "review", 1, "failed");
  w546Log(ci, "W-9004", "handoff", 1, "passed");
  w546Log(ci, "W-9014", "handoff", 1, "failed");
  assert.ok(
    (await w546Guard(w, w546Agent(w, "Opus: W-9003"))).code === 0 && (await w546Guard(w, w546Agent(w, "Opus: W-9004"))).code === 2 && (await w546Guard(w, w546Agent(w, "Opus: W-9014"))).code === 2,
    `${p}a later passing round clears the failure, a passing round of another phase does not`,
  );

  w546Log(ci, "W-9005", "review", 1, "revise needs two rows");
  w546Log(ci, "W-9006", "spec", 1, "failed");
  assert.ok((await w546Guard(w, w546Agent(w, "Opus: W-9005"))).code === 2 && (await w546Guard(w, w546Agent(w, "Opus: W-9006"))).code === 0, `${p}a revise outcome counts as failed, a failed spec round refuses nothing`);

  const wt = (id: string): string => join(w.repo, ".worktrees", id, "studio", "ci");
  w546Log(ci, "W-9007", "review", 1, "passed");
  w546Log(wt("W-9007"), "W-9007", "review", 1, "failed");
  w546Log(ci, "W-9008", "review", 1, "passed");
  w546Log(wt("W-9008"), "W-9008", "review", 2, "failed");
  w546Log(ci, "W-9017", "review", 1, "failed");
  w546Log(wt("W-9017"), "W-9017", "review", 1, "passed");
  w546Log(join(w.repo, ".worktrees", "W-9018-gate", "studio", "ci"), "W-9018", "review", 1, "failed");
  assert.ok(
    (await w546Guard(w, w546Agent(w, "Opus: W-9007"))).code === 2 &&
      (await w546Guard(w, w546Agent(w, "Opus: W-9008"))).code === 2 &&
      (await w546Guard(w, w546Agent(w, "Opus: W-9017"))).code === 0 &&
      (await w546Guard(w, w546Agent(w, "Opus: W-9018"))).code === 0,
    `${p}a failed log in the opus's worktree is read, and its round wins over the main checkout's copy`,
  );

  mkdirSync(join(ci, "W-9009-review-1.log"));
  w546Log(ci, "W-9010", "review", 1, undefined);
  w546Log(ci, "W-9011", "review", 1, "FAIL");
  for (const id of ["W-9009", "W-9010", "W-9011"]) assert.equal((await w546Guard(w, w546Agent(w, `Opus: ${id}`))).code, 0, `${p}an unreadable log or one with no header reads as not failed: ${id}`);

  const decl = { opus: "W-9001", phase: "review", round: 1, cause: "code" };
  const good = w546Route(w, "eng-lead", decl, W546_BODY);
  const outside = join(tmp(), "eng-lead.route.md");
  writeFileSync(outside, `opus: W-9001\nphase: review\nround: 1\ncause: code\n${W546_BODY}`);
  const misnamed = w546Route(w, "eng-lead", decl, W546_BODY, "w546-misnamed").replace(".route.md", ".md");
  writeFileSync(join(w.home, misnamed.slice(2)), `opus: W-9001\nphase: review\nround: 1\ncause: code\n${W546_BODY}`);
  mkdirSync(join(w.home, ".bisellium-evidence", "w546-link"));
  symlinkSync(join(w.home, good.slice(2)), join(w.home, ".bisellium-evidence", "w546-link", "eng-lead.route.md"));
  mkdirSync(join(w.home, ".bisellium-evidence", "w546-dir", "eng-lead.route.md"), { recursive: true });
  const big = w546Route(w, "eng-lead", decl, W546_BODY + "x".repeat(64 * 1024), "w546-big");
  const deep = w546Route(w, "eng-lead", decl, W546_BODY, "w546-deep/inner");
  const bad = [outside, misnamed, "~/.bisellium-evidence/w546-link/eng-lead.route.md", "~/.bisellium-evidence/w546-dir/eng-lead.route.md", big, deep, "~/.bisellium-evidence/w546-route/missing.route.md", "w546-route/eng-lead.route.md"];
  for (const r of bad) {
    const got = await w546Guard(w, w546Agent(w, w546Fix("W-9001", r)));
    assert.ok(got.code === 2 && got.err.includes(r), `${p}a route outside the root, not named .route.md, a symlink, a directory and an oversized route are refused: ${r}`);
  }
  assert.equal((await w546Guard(w, w546Agent(w, w546Fix("W-9001", good)))).code, 0, `${p}a route outside the root, not named .route.md, a symlink, a directory and an oversized route are refused: the well-formed route runs`);

  assert.equal((await w546Guard(w, { ...w546Agent(w, w546Fix("W-9001", undefined)), tool_name: "Task" })).code, 2, `${p}a Task dispatch is judged as an Agent one`);

  const rel = await w546Guard(w, w546Agent(w, w546Fix("W-9001", undefined)), "studio");
  assert.ok(rel.code === 2 && /W-9001/.test(rel.err), `${p}the hook path with --studio refuses`);

  const real = w546World(readFileSync(join(REPO, "studio", "bisellium.yml"), "utf8"), { "W-9012": "engineering" });
  w546Log(join(real.repo, ".worktrees", "W-9012", "studio", "ci"), "W-9012", "review", 1, "failed");
  const realRoute = w546Route(real, "eng-lead", { opus: "W-9012", phase: "review", round: 1, cause: "code" }, W546_BODY);
  assert.ok(
    (await w546Guard(real, w546Agent(real, w546Fix("W-9012", undefined)), "studio")).code === 2 && (await w546Guard(real, w546Agent(real, w546Fix("W-9012", realRoute)), "studio")).code === 0,
    `${p}the real studio's manifest refuses a routeless fix whose failed log sits only in the worktree`,
  );
});

test("W-546-b4 behaviour 4: the route is the causal lead's", async () => {
  const p = "the route is the causal lead's: ";
  const w = w546World(W546_MANIFEST, { "W-9001": "engineering", "W-9002": "qa" });
  const ci = join(w.studio, "ci");
  w546Log(ci, "W-9001", "review", 1, "failed");
  w546Log(ci, "W-9001", "review", 2, "failed");
  w546Log(ci, "W-9002", "handoff", 1, "failed");
  const at = (seat: string, cause: string, d: Partial<{ opus: string; phase: string; round: number }> = {}, folder = `w546-${seat}-${cause}`) =>
    w546Route(w, seat, { opus: "W-9001", phase: "review", round: 2, cause, ...d }, W546_BODY, folder);
  const code = async (id: string, route: string): Promise<number> => (await w546Guard(w, w546Agent(w, w546Fix(id, route)))).code;

  assert.equal(await code("W-9001", at("qa-lead", "code")), 2, `${p}a route by the wrong collegium's lead is refused`);
  assert.ok((await code("W-9001", at("ops-lead", "code"))) === 2 && (await code("W-9001", at("builder", "code"))) === 2, `${p}a route by the wrong collegium's lead is refused: ops-lead, and a non-decider of the right collegium`);
  assert.equal(await code("W-9001", at("producer", "code")), 2, `${p}a producer's route for a code cause is refused`);
  assert.ok((await code("W-9001", at("producer", "flow"))) === 2 && (await code("W-9001", at("ladder-lead", "flow"))) === 0, `${p}the producer's own flow route is refused, ladder-lead's runs`);
  assert.ok(
    (await code("W-9001", at("architect", "spec"))) === 0 && (await code("W-9001", at("architect", "code", {}, "w546-architect-code"))) === 2 && (await code("W-9001", at("eng-lead", "spec"))) === 2,
    `${p}a spec signer's route runs for a spec cause, not for a code cause`,
  );
  assert.equal(await code("W-9001", at("eng-lead", "code", { opus: "W-9002" }, "w546-other")), 2, `${p}a route for another opus is refused`);
  assert.ok(
    (await code("W-9001", at("eng-lead", "code", { round: 1 }, "w546-earlier"))) === 2 && (await code("W-9001", at("eng-lead", "code", { phase: "handoff" }, "w546-phase"))) === 2,
    `${p}a route for an earlier round or another phase is refused`,
  );
  assert.ok(
    (await code("W-9001", at("eng-lead", "vibes"))) === 2 && (await code("W-9001", at("fabri", "code"))) === 2,
    `${p}an unknown cause or an unknown seat is refused`,
  );
  assert.ok(
    (await code("W-9001", at("eng-lead", "code"))) === 0 &&
      (await code("W-9001", at("eng-lead", "test"))) === 0 &&
      (await code("W-9001", at("ops-lead", "ci"))) === 0 &&
      (await code("W-9002", at("qa-lead", "code", { opus: "W-9002", phase: "handoff", round: 1 }, "w546-qa"))) === 0,
    `${p}the right lead's route runs`,
  );

  const route = join(w.home, ".bisellium-evidence", "w546-new", "eng-lead.route.md");
  const writes = [
    { tool_name: "Write", tool_input: { file_path: route, content: "x" } },
    { tool_name: "Edit", tool_input: { file_path: join(w.home, ".bisellium-evidence", "w546-new", "..", "w546-new", "eng-lead.route.md"), old_string: "a", new_string: "b" } },
    { tool_name: "NotebookEdit", tool_input: { notebook_path: route, new_source: "x" } },
  ].map((x) => ({ hook_event_name: "PreToolUse", cwd: w.home, ...x }));
  const refused: number[] = [];
  for (const x of writes) refused.push((await w546Guard(w, x)).code);
  const sub = await w546Guard(w, { ...writes[0]!, agent_id: "a1", agent_type: "builder" });
  const notes = await w546Guard(w, { ...writes[0]!, tool_input: { file_path: join(w.home, ".bisellium-evidence", "w546-new", "notes.md"), content: "x" } });
  assert.ok(refused.every((c) => c === 2) && sub.code === 0 && notes.code === 0, `${p}a main-thread Write or Edit of a route path is refused, a subagent's runs`);

  const script = join(w.home, "dispatch.sh");
  writeFileSync(script, `#!/usr/bin/env bash\nprintf 'cause: code\\n' > ${route}\n`);
  const varScript = join(w.home, "dispatch-var.sh");
  writeFileSync(varScript, `#!/usr/bin/env bash\nd=~/.bisellium-evidence/w546-new\nprintf 'cause: code\\n' > "$d/eng-lead.route.md"\n`);
  const sh = (command: string) => ({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command }, cwd: w.home });
  const shellRefused = [
    "printf 'cause: code\\n' > ~/.bisellium-evidence/w546-new/eng-lead.route.md",
    "echo x | tee -a ~/.bisellium-evidence/w546-new/eng-lead.route.md",
    `cp /tmp/r.md ${route}`,
    "sed -i s/a/b/ $HOME/.bisellium-evidence/w546-new/eng-lead.route.md",
    `bash ${script}`,
  ];
  const shellRun = [`bash ${varScript}`, "d=~/.bisellium-evidence/w546-new; echo x > \"$d/eng-lead.route.md\"", `cat ${route}`];
  const sr: number[] = [];
  const sp: number[] = [];
  for (const c of shellRefused) sr.push((await w546Guard(w, sh(c))).code);
  for (const c of shellRun) sp.push((await w546Guard(w, sh(c))).code);
  assert.ok(sr.every((c) => c === 2) && sp.every((c) => c === 0), `${p}a main-thread shell write of a route path is refused, a script naming it by variable runs: ${JSON.stringify({ sr, sp })}`);

  const real = w546World(readFileSync(join(REPO, "studio", "bisellium.yml"), "utf8"), { "W-9012": "engineering", "W-9013": "ops" });
  w546Log(join(real.studio, "ci"), "W-9012", "review", 1, "failed");
  w546Log(join(real.studio, "ci"), "W-9013", "review", 1, "failed");
  const rc = async (id: string, seat: string, cause: string): Promise<number> =>
    (await w546Guard(real, w546Agent(real, w546Fix(id, w546Route(real, seat, { opus: id, phase: "review", round: 1, cause }, W546_BODY, `w546-${id}-${seat}-${cause}`))))).code;
  assert.deepEqual(
    [await rc("W-9012", "eng-lead", "code"), await rc("W-9012", "architect", "spec"), await rc("W-9012", "ops-lead", "runner"), await rc("W-9012", "ladder-lead", "flow"), await rc("W-9013", "ops-lead", "code"), await rc("W-9013", "ops-lead", "spec"), await rc("W-9012", "producer", "flow"), await rc("W-9012", "eng-lead", "spec")],
    [0, 0, 0, 0, 0, 0, 2, 2],
    `${p}the real manifest's deciders: eng-lead for code, the architect for spec, ops-lead for runner, ladder-lead for flow, ops-lead for an ops opus, never the producer`,
  );

  const malformed: Record<string, string> = {
    "a scalar sellae": W546_MANIFEST.replace(/sellae:\n(  - .*\n)+/, "sellae: 5\n"),
    "a list of scalars for sellae": W546_MANIFEST.replace(/sellae:\n(  - .*\n)+/, "sellae: [1, 2]\n"),
    "a scalar collegia": W546_MANIFEST.replace(/collegia:\n(  - .*\n)+/, "collegia: 5\n"),
    "a list of scalars for collegia": W546_MANIFEST.replace(/collegia:\n(  - .*\n)+/, "collegia: [1, 2]\n"),
  };
  const bad: Record<string, number> = {};
  for (const [name, manifest] of Object.entries(malformed)) {
    const m = w546World(manifest, { "W-9001": "engineering" });
    w546Log(join(m.studio, "ci"), "W-9001", "review", 1, "failed");
    const r = w546Route(m, "eng-lead", { opus: "W-9001", phase: "review", round: 1, cause: "code" }, W546_BODY, "w546-malformed");
    bad[name] = (await w546Guard(m, w546Agent(m, w546Fix("W-9001", r)))).code;
  }
  assert.ok(Object.values(bad).every((c) => c === 2), `${p}a malformed manifest refuses a routed fix: ${JSON.stringify(bad)}`);
});

test("W-546-b4 a valid decider row then a malformed sellae or collegia entry refuses a routed fix", async () => {
  const p = "a valid decider row then a malformed sibling refuses a routed fix: ";
  const bad: Record<string, string> = {
    "a wrong-typed sellae entry": W546_MANIFEST.replace("  - { id: ops-lead, collegium: ops, kind: agent }\n", "  - { id: ops-lead, collegium: ops, kind: agent }\n  - 5\n"),
    "a wrong-typed collegia entry": W546_MANIFEST.replace("  - { id: ops, name: Ops, magister: ops-lead }\n", "  - { id: ops, name: Ops, magister: ops-lead }\n  - 5\n"),
    "a malformed alias": `${W546_MANIFEST}sella_aliases: 5\n`,
  };
  const got: Record<string, number> = {};
  for (const [name, manifest] of Object.entries(bad)) {
    assert.notEqual(manifest, W546_MANIFEST, `${p}${name}: the fixture changed`);
    const m = w546World(manifest, { "W-9001": "engineering" });
    w546Log(join(m.studio, "ci"), "W-9001", "review", 1, "failed");
    const r = w546Route(m, "eng-lead", { opus: "W-9001", phase: "review", round: 1, cause: "code" }, W546_BODY, "w546-sibling");
    got[name] = (await w546Guard(m, w546Agent(m, w546Fix("W-9001", r)))).code;
  }
  assert.deepEqual(got, { "a wrong-typed sellae entry": 2, "a wrong-typed collegia entry": 2, "a malformed alias": 2 }, `${p}each is refused`);
});

test("W-546-b4 a valid decider row then a sibling with a bad decider field refuses a routed fix", async () => {
  const p = "a valid decider row then a sibling with a bad decider field refuses a routed fix: ";
  const sib = "  - { id: ops, name: Ops, magister: ops-lead }\n";
  const seat = "    ops: { signer: ops-lead, reviewer: qa-lead }\n";
  const bad: Record<string, string> = {
    "a later collegia entry with no magister": W546_MANIFEST.replace(sib, `${sib}  - { id: extra, name: Extra }\n`),
    "a later collegia entry with a non-string magister": W546_MANIFEST.replace(sib, `${sib}  - { id: extra, name: Extra, magister: 5 }\n`),
    "a later spec_seats signer that is absent": W546_MANIFEST.replace(seat, `${seat}    extra: { reviewer: qa-lead }\n`),
    "a later spec_seats signer that is not a string": W546_MANIFEST.replace(seat, `${seat}    extra: { signer: 5, reviewer: qa-lead }\n`),
  };
  const got: Record<string, number> = {};
  for (const [name, manifest] of Object.entries(bad)) {
    assert.notEqual(manifest, W546_MANIFEST, `${p}${name}: the fixture changed`);
    const m = w546World(manifest, { "W-9001": "engineering" });
    w546Log(join(m.studio, "ci"), "W-9001", "review", 1, "failed");
    const r = w546Route(m, "eng-lead", { opus: "W-9001", phase: "review", round: 1, cause: "code" }, W546_BODY, "w546-decider");
    got[name] = (await w546Guard(m, w546Agent(m, w546Fix("W-9001", r)))).code;
  }
  assert.deepEqual(Object.values(got), [2, 2, 2, 2], `${p}each is refused: ${JSON.stringify(got)}`);
});

test("W-546-b4 every manifest form outside the decider shape refuses a routed fix", async () => {
  const p = "every manifest form outside the decider shape refuses a routed fix: ";
  const swap = (from: string | RegExp, to: string): string => {
    const out = W546_MANIFEST.replace(from, to);
    if (out === W546_MANIFEST) throw new Error(`fixture unchanged: ${String(from)}`);
    return out;
  };
  const sellae = /sellae:\n(  - .*\n)+/;
  const collegia = /collegia:\n(  - .*\n)+/;
  const specSeats = /spec_seats:\n(  .*\n)+/;
  const specCollegia = /  collegia:\n(    .*\n)+/;
  const sellaRow = "  - { id: ops-lead, collegium: ops, kind: agent }\n";
  const collegiumRow = "  - { id: ops, name: Ops, magister: ops-lead }\n";
  const seatRow = "    ops: { signer: ops-lead, reviewer: qa-lead }\n";
  const forms: Record<string, string> = {
    "the manifest a list": "- 1\n",
    "the manifest empty": "",
    "sellae absent": swap(sellae, ""),
    "sellae null": swap(sellae, "sellae: ~\n"),
    "sellae a mapping": swap(sellae, "sellae: { eng-lead: { collegium: engineering } }\n"),
    "sellae a scalar": swap(sellae, "sellae: 5\n"),
    "a sellae sibling a list": swap(sellaRow, `${sellaRow}  - [eng-lead]\n`),
    "a sellae sibling null": swap(sellaRow, `${sellaRow}  - ~\n`),
    "a sellae sibling with no string id": swap(sellaRow, `${sellaRow}  - { id: 5 }\n`),
    "collegia absent": swap(collegia, ""),
    "collegia null": swap(collegia, "collegia: ~\n"),
    "collegia a mapping": swap(collegia, "collegia: { engineering: { magister: eng-lead } }\n"),
    "collegia a scalar": swap(collegia, "collegia: 5\n"),
    "a collegia sibling a list": swap(collegiumRow, `${collegiumRow}  - [ops]\n`),
    "a collegia sibling null": swap(collegiumRow, `${collegiumRow}  - ~\n`),
    "a collegia sibling with no string id": swap(collegiumRow, `${collegiumRow}  - { id: 5, magister: ops-lead }\n`),
    "a sibling magister absent": swap(collegiumRow, `${collegiumRow}  - { id: extra, name: Extra }\n`),
    "a sibling magister null": swap(collegiumRow, `${collegiumRow}  - { id: extra, name: Extra, magister: ~ }\n`),
    "a sibling magister a list": swap(collegiumRow, `${collegiumRow}  - { id: extra, name: Extra, magister: [ops-lead] }\n`),
    "a sibling magister a number": swap(collegiumRow, `${collegiumRow}  - { id: extra, name: Extra, magister: 5 }\n`),
    "spec_seats absent": swap(specSeats, ""),
    "spec_seats null": swap(specSeats, "spec_seats: ~\n"),
    "spec_seats a list": swap(specSeats, "spec_seats: []\n"),
    "spec_seats a scalar": swap(specSeats, "spec_seats: 5\n"),
    "spec_seats.collegia absent": swap(specCollegia, ""),
    "spec_seats.collegia null": swap(specCollegia, "  collegia: ~\n"),
    "spec_seats.collegia a list": swap(specCollegia, "  collegia: []\n"),
    "spec_seats.collegia a scalar": swap(specCollegia, "  collegia: 5\n"),
    "a spec_seats.collegia sibling null": swap(seatRow, `${seatRow}    extra: ~\n`),
    "a spec_seats.collegia sibling a list": swap(seatRow, `${seatRow}    extra: [ops-lead]\n`),
    "a spec_seats.collegia sibling a scalar": swap(seatRow, `${seatRow}    extra: 5\n`),
    "a sibling signer absent": swap(seatRow, `${seatRow}    extra: { reviewer: qa-lead }\n`),
    "a sibling signer null": swap(seatRow, `${seatRow}    extra: { signer: ~, reviewer: qa-lead }\n`),
    "a sibling signer a list": swap(seatRow, `${seatRow}    extra: { signer: [ops-lead], reviewer: qa-lead }\n`),
    "a sibling signer a number": swap(seatRow, `${seatRow}    extra: { signer: 5, reviewer: qa-lead }\n`),
  };
  const routed = async (manifest: string): Promise<number> => {
    const m = w546World(manifest, { "W-9001": "engineering" });
    w546Log(join(m.studio, "ci"), "W-9001", "review", 1, "failed");
    const r = w546Route(m, "eng-lead", { opus: "W-9001", phase: "review", round: 1, cause: "code" }, W546_BODY, "w546-shape");
    return (await w546Guard(m, w546Agent(m, w546Fix("W-9001", r)))).code;
  };
  const got: Record<string, number> = {};
  for (const [name, manifest] of Object.entries(forms)) got[name] = await routed(manifest);
  assert.deepEqual(got, Object.fromEntries(Object.keys(forms).map((name) => [name, 2])), `${p}each form is refused`);
  assert.equal(await routed(W546_MANIFEST), 0, `${p}the well-formed manifest's route runs`);
});


test("W-546-b5 behaviour 5: the prompt carries the route verbatim", async () => {
  const p = "the prompt carries the route verbatim: ";
  const w = w546World(W546_MANIFEST, { "W-9001": "engineering" });
  w546Log(join(w.studio, "ci"), "W-9001", "review", 1, "failed");
  const route = w546Route(w, "eng-lead", { opus: "W-9001", phase: "review", round: 1, cause: "code" }, W546_BODY);
  const paraphrased = W546_BODY.replace("Change the bound from 2 to 3", "Raise the bound to 3");
  const got = await w546Guard(w, w546Agent(w, w546Fix("W-9001", route, paraphrased)));
  assert.ok(got.code === 2 && got.err.includes("2. Change the bound from 2 to 3 and keep the row."), `${p}a paraphrased step is refused`);
  const dropped = W546_BODY.split("\n").filter((l) => !l.startsWith("3.")).join("\n");
  assert.equal((await w546Guard(w, w546Agent(w, w546Fix("W-9001", route, dropped)))).code, 2, `${p}a dropped step is refused`);
  const rewrapped = W546_BODY.replace(/\n/g, "  \n\t").replace("and its row.", "and\n   its row.");
  assert.ok(
    (await w546Guard(w, w546Agent(w, w546Fix("W-9001", route, rewrapped)))).code === 0 && (await w546Guard(w, w546Agent(w, w546Fix("W-9001", route, `${W546_BODY}\n4. Also run the lint.\n`)))).code === 0,
    `${p}the route's text, rewrapped, runs`,
  );
});

/** A repo holding fence module sources (`files`, path → text) and an officina; its guard.imports findings. */
function w546Imports(files: Record<string, string>): { where: string; message: string; level: string }[] {
  const t = tmp();
  const studio = join(t, "studio");
  assert.ok(initStudio(studio, { now: NOW }).root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(t, path)), { recursive: true });
    writeFileSync(join(t, path), text);
  }
  return checkStudio(studio, NOW, { repo: t }).findings.filter((f) => f.rule === "guard.imports");
}
const W546_GUARD = 'import { readFileSync } from "node:fs";\nimport { takeNotices } from "./review-notice.js";\nimport { takeReading, type Reading } from "./usage-reading.js";\nimport { fixDispatchRefusal } from "./fix-route.js";\n';
const W546_FIX = 'import { readdirSync } from "node:fs";\nimport { readManifest, resolveSeat } from "@bisellium/adapter-native";\nimport { readContainedRegularFile } from "@bisellium/commands/opus-model.js";\n';
const W546_G = "packages/cli/src/guard.ts";
const W546_F = "packages/cli/src/fix-route.ts";

test("W-546-b6 behaviour 6: an unlisted import in the fence blocks", () => {
  const p = "an unlisted import in the fence blocks: ";
  const where = (f: { where: string; message: string }[]): string[] => f.map((x) => `${x.where}: ${/ imports (.+?), not on its list/.exec(x.message)?.[1] ?? x.message}`);
  assert.deepEqual(where(w546Imports({ [W546_G]: `${W546_GUARD}import { loosen } from "./loosen.js";\n`, [W546_F]: W546_FIX })), [`${W546_G}: ./loosen.js`], `${p}a local helper not on the list blocks`);
  assert.deepEqual(
    where(w546Imports({ [W546_G]: `${W546_GUARD}import {\n  readFront,\n} from "@bisellium/adapter-native";\n`, [W546_F]: `${W546_FIX}import { appendEvents } from "@bisellium/core";\n` })),
    [`${W546_G}: @bisellium/adapter-native`, `${W546_F}: @bisellium/core`],
    `${p}a package import not on the list blocks`,
  );
  const forms = `${W546_GUARD}import "./side.js";\nexport { x } from "./reexport.js";\nexport * from "./star.js";\nconst a = await import("./dyn.js");\nconst b = await import("node:fs");\nconst c = await import(name);\nconst d = require("./req.js");\n`;
  assert.deepEqual(
    where(w546Imports({ [W546_G]: forms, [W546_F]: W546_FIX })),
    [`${W546_G}: ./side.js`, `${W546_G}: ./reexport.js`, `${W546_G}: ./star.js`, `${W546_G}: ./dyn.js`, `${W546_G}: import(<not a string literal>)`, `${W546_G}: require(`],
    `${p}side-effect, export-from, dynamic and require forms are read`,
  );
  assert.ok(
    w546Imports({ [W546_G]: W546_GUARD }).length === 1 && w546Imports({ "packages/cli/src/other.ts": "export {};\n" }).length === 0,
    `${p}an absent fence module blocks once, a repo with no guard.ts is not judged`,
  );
  const studio = join(tmp(), "studio");
  assert.ok(initStudio(studio, { now: NOW }).root);
  assert.deepEqual(checkStudio(studio, NOW, { repo: REPO }).findings.filter((f) => f.rule === "guard.imports"), [], `${p}the real repo's fence imports only its list`);
});
