/**
 * W-610 (review-order-meet-1112): the light gates a build review is ordered on, before the one full `ci --opus`. The list
 * is kept in one place, `bisellium.yml#light_gates` (each entry a shell command, run as written with the officina's
 * repo-relative path in `BISELLIUM_STUDIO`, D-196), and the opus's own test files (Files owned path slots, each bullet's first span (W-661), ending `.test.ts`, `.test.mts` or `.test.mjs`)
 * run one at a time after it (`node --test-reporter=tap`, with `--import tsx` for a TypeScript file). The light-gates perform runs them at the worktree's HEAD and writes one log,
 * `ci/<id>-light-<8 hex>.log`, opening with `certifies: tree:<hash>`, `command: sha256:<hex>` (the shared `commandLine`
 * binding of the exact command sequence) and `exit code: <n>`; `admitLightGates` recomputes the sequence from the main
 * checkout's manifest and the brief committed at HEAD and refuses a log of another sequence. Every git call, manifest
 * read and write refuses on failure (spec review r2).
 */
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { bindsCommands, commandLine, isDirtyOutside, sourceTreeHash } from "@bisellium/shim";
import { ownedPathSlots } from "./brief-admission.js";
import { ensureRealDirectory } from "./ids.js";
import { readContainedRegularFile } from "./opus-model.js";
import { trustedSource } from "./verdict.js";

const GIT_TIMEOUT_MS = 30_000;
/** One light-gate command's default ceiling (every manifest command and every test file `LIGHT_FILE_MS` does not list); a timeout is exit 124. */
export const LIGHT_GATE_TIMEOUT_MS = 600_000;
/** W-779 (D-299 A): the ceiling no per-file cap passes, 30 minutes (presign-gate's shared-row ceiling SHARED_MAX_MS is another, 75 minutes, D-295); a file past it is split or sped up, not capped higher. */
export const LIGHT_MAX_MS = 1_800_000;
/**
 * W-779 (D-299 A): the test files whose light-gate command runs under a longer cap, by exact repo-relative path (a Files
 * owned path slot). next-review.test.ts: 1.5 x 1185.8 s measured alone (kit 2056), rounded up; W-780 deletes the entry.
 * next-branch.test.ts (W-797, leads' meet 2467): 1.5 x 758 s measured alone at master 00100fa5 (kit 2466), rounded up to
 * 1200 s; presign-gate's shared rows read this table too (sharedTimeoutMs).
 * next-spec.test.ts (W-859, leads' meet 3463, D-328): 1.5 x 594 s measured alone at W-857's spec tip 0bc4558b (kit 3402),
 * rounded up to 900 s.
 */
export const LIGHT_FILE_MS: Readonly<Record<string, number>> = Object.freeze({ "packages/cli/src/next-review.test.ts": 1_800_000, "packages/cli/src/next-branch.test.ts": 1_200_000, "packages/cli/src/next-done.test.ts": 1_200_000, "packages/cli/src/next-spec.test.ts": 900_000 });
/** W-779: a test file's table cap, held to the ceiling; undefined for a file the table does not list (an own key only). W-797: presign-gate's sharedTimeoutMs reads it too. */
export const fileCapMs = (path: string): number | undefined => (Object.hasOwn(LIGHT_FILE_MS, path) ? Math.min(LIGHT_FILE_MS[path] ?? LIGHT_GATE_TIMEOUT_MS, LIGHT_MAX_MS) : undefined);
/** A brief's test file as its light-gate command; W-779 (D-299 A): a table file's cap is bound into the command as ` #timeout=<s>s`, a shell comment, so line 2's digest binds it and a default command is as before. */
const testCommand = (path: string): string => {
  const cap = fileCapMs(path);
  return `node --test-reporter=tap${path.endsWith(".mjs") ? "" : " --import tsx"} ${path}${cap === undefined ? "" : ` #timeout=${cap / 1000}s`}`;
};
const TEST_COMMAND = /^node --test-reporter=tap(?: --import tsx)? (\S+?)(?: #timeout=\d+s)?$/;
/** W-779 (review r1 finding 2): the cap binding's text; a light_gates entry holding it is refused (Input domain record 6). */
const CAP_BINDING = "#timeout=";
/** One light-gate command's cap and what its timeout names. */
export type LightCap = { ms: number; subject: string };
/**
 * W-779 (spec r2 finding 1): why `cap` is outside the LightCap domain, or undefined when it is in it: `ms` a positive
 * whole number of milliseconds at or under LIGHT_MAX_MS, `subject` non-empty text on one line (no CR or LF). The reason
 * is one line and never echoes the subject. runLightGates checks every cap before its first spawn; lightExit checks its own.
 */
export function validateLightCap(cap: unknown): string | undefined {
  if (typeof cap !== "object" || cap === null) return "the cap is not an object";
  const { ms, subject } = cap as Record<string, unknown>;
  if (typeof ms !== "number" || !Number.isInteger(ms) || ms <= 0 || ms > LIGHT_MAX_MS) return `ms ${typeof ms === "number" ? String(ms) : `is a ${typeof ms}`}, not a whole number of milliseconds from 1 to ${LIGHT_MAX_MS}`;
  if (typeof subject !== "string" || subject === "" || /[\r\n]/.test(subject)) return "the subject is not non-empty text on one line";
  return undefined;
}
/**
 * W-779 (D-299 A): the cap `command` runs under, read from the command alone, so the run and the admission compute one
 * plan: a table file's command exactly as `lightGateCommands` writes it takes the table's cap; any other command (a
 * manifest entry, an unlisted file, a table file without its bound cap or with another) the default. The subject is the
 * test file a test command names, else the command's first non-blank line, trimmed, so a manifest command's cap is valid.
 */
export function lightGateCap(command: string): LightCap {
  const file = TEST_COMMAND.exec(command)?.[1];
  const cap = file === undefined ? undefined : fileCapMs(file);
  return { ms: file !== undefined && cap !== undefined && command === testCommand(file) ? cap : LIGHT_GATE_TIMEOUT_MS, subject: file ?? command.split(/[\r\n]/).map((l) => l.trim()).find((l) => l !== "") ?? "" };
}
const TEST_FILE = /\.test\.(?:ts|mts|mjs)$/;
const SAFE_PATH = /^[A-Za-z0-9_][A-Za-z0-9_./-]*$/;

/** One officina-relative path joined to the officina's repo-relative path: a root officina (`""`) stays relative, never `/ci/...`. */
export const officinaRel = (studioRel: string, rel: string): string => (studioRel === "" ? rel : `${studioRel}/${rel}`);
/** A path as a literal git pathspec: no glob, no magic, whatever characters the officina's name holds. */
export const literal = (path: string): string => `:(literal)${path}`;
/** W-610 (D-196 item 1): the variable a light command reads the officina's repo-relative path from (`.` for a root
 *  officina). The path is never spliced into the command string, so the shell never parses it. */
export const LIGHT_STUDIO_ENV = "BISELLIUM_STUDIO";
const STUDIO_TOKEN = "{studio}";

export type LightAdmission = { ok: true } | { ok: false; error: string; failed?: string };

/** The light-gate commands for `briefText` (the committed brief) in an officina at `studioRel`, or why there are none. */
export function lightGateCommands(manifest: Record<string, unknown>, studioRel: string, briefText: string): string[] | { error: string } {
  const raw = manifest["light_gates"];
  if (!Array.isArray(raw) || raw.length === 0 || raw.some((c) => typeof c !== "string" || c.trim() === ""))
    return { error: "bisellium.yml#light_gates must be a non-empty list of commands" };
  const spliced = (raw as string[]).findIndex((c) => c.includes(STUDIO_TOKEN));
  if (spliced !== -1) return { error: `bisellium.yml#light_gates entry ${spliced + 1} holds ${STUDIO_TOKEN}; name the officina path as "$${LIGHT_STUDIO_ENV}" (D-196)` };
  // W-779 (review r1 finding 2): lightGateCap reads the cap from the command string alone, so a manifest entry may not
  // carry the binding (one identical to a table file's command would run under its cap); the index, never the entry
  const bound = (raw as string[]).findIndex((c) => c.includes(CAP_BINDING));
  if (bound !== -1) return { error: `bisellium.yml#light_gates entry ${bound + 1} holds ${CAP_BINDING}; a manifest command cannot bind a cap (W-779)` };
  void studioRel;
  // W-661: only each Files owned bullet's path slot (its first span) is read; a later span is a command or prose, never run
  const tests = ownedPathSlots(briefText).filter((p) => TEST_FILE.test(p));
  // a test path reaches a shell command line: only a repo-relative path of letters, digits, `_`, `.`, `/` and `-`, no `..`
  const unsafe = tests.filter((p) => !SAFE_PATH.test(p) || p.split("/").includes(".."));
  if (unsafe.length > 0) return { error: `the brief's Files owned names a test path the light gates do not run (${unsafe.join(", ")}): only [A-Za-z0-9_./-], repo-relative, no ..` };
  return [...(raw as string[]), ...tests.map(testCommand)];
}

type RepoOf = { repo: string; studioRel: string; exclusions: string[]; main: Record<string, unknown> };
const gitIn = (cwd: string, args: string[]): SpawnSyncReturns<string> => spawnSync("git", args, { cwd, encoding: "utf8", timeout: GIT_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024 });

/** The trusted source (`trustedSource`, verdict.ts: main's exclusions, any worktree drift refused), as the light gates read it. */
function repoOf(studioRoot: string): RepoOf | { error: string } {
  const r = trustedSource(studioRoot);
  return "error" in r ? r : { ...r, main: r.main as unknown as Record<string, unknown> };
}

/** The light-gate commands at the worktree's HEAD: the main checkout's `light_gates` (the trusted list, read once by `repoOf`) and the test files of the brief committed at HEAD; or why not. */
function commandsAt(r: RepoOf, opus: string): string[] | { error: string } {
  const briefPath = officinaRel(r.studioRel, `briefs/${opus}.md`);
  const brief = gitIn(r.repo, ["show", `HEAD:${briefPath}`]);
  if (brief.status !== 0) return { error: `${briefPath} cannot be read at HEAD, so its own test files are unknown` };
  return lightGateCommands(r.main, r.studioRel, brief.stdout);
}

/** The light-gate commands for the opus whose worktree officina is `studioRoot`, or why there are none (`next`'s order and its perform, and `admitLightGates`, read this one). */
export function currentLightCommands(studioRoot: string, opus: string): string[] | { error: string } {
  try {
    const r = repoOf(studioRoot);
    return "error" in r ? r : commandsAt(r, opus);
  } catch (error) {
    return { error: `the light-gate commands cannot be read: ${(error as Error).message}` };
  }
}

// <gate> is `light` or any manifest-valid probatio id: check.ts's ID_RE (`[A-Za-z0-9][A-Za-z0-9._-]*`) with no `..`
// (manifest.id.format); W-610-b9 pins this form against ID_RE itself (spec review r8 #2)
const GATE_LOG_NAME = /^W-\d+-([A-Za-z0-9][A-Za-z0-9._-]*)-[0-9a-f]{8,40}\.log$/;
/** W-610 (D-196 item 1): the one shape of a ci log path handed on, the officina-relative `ci/<name>` (it resolves under
 *  the worktree officina, as every builder input does); `name` is one gate-log file name, anything else throws. */
export function ciLogRel(name: string): string {
  if (GATE_LOG_NAME.exec(name)?.[1]?.includes("..") !== false) throw new Error(`${JSON.stringify(name)} is not one gate-log file name (W-<n>-<gate>-<8..40 hex>.log)`);
  return `ci/${name}`;
}

export const lightLogRel = (opus: string, tree: string): string => ciLogRel(`${opus}-light-${tree.slice(5, 13)}.log`);

/** The light gates passed at the worktree's current source tree, their log committed and unchanged; or why not. */
export function admitLightGates(studioRoot: string, opus: string): LightAdmission {
  try {
    const r = repoOf(studioRoot);
    if ("error" in r) return { ok: false, error: `${opus}: ${r.error}` };
    if (isDirtyOutside(r.repo, r.exclusions)) return { ok: false, error: `${opus}: current source tree is dirty` };
    const tree = `tree:${sourceTreeHash(r.repo, r.exclusions, "HEAD")}`;
    const rel = lightLogRel(opus, tree);
    const log = readContainedRegularFile(studioRoot, rel, "ci");
    if ("error" in log) return { ok: false, error: `${opus}: no light-gate log at the current source tree ${tree.slice(0, 17)} (${rel})` };
    const path = officinaRel(r.studioRel, rel);
    if (spawnSync("git", ["ls-files", "--error-unmatch", "--", literal(path)], { cwd: r.repo, encoding: "utf8", timeout: GIT_TIMEOUT_MS }).status !== 0)
      return { ok: false, error: `${opus}: the light-gate log is not committed (${path})` };
    const status = spawnSync("git", ["status", "--porcelain", "--", literal(path)], { cwd: r.repo, encoding: "utf8", timeout: GIT_TIMEOUT_MS });
    if (status.status !== 0 || status.stdout !== "") return { ok: false, error: `${opus}: the light-gate log is not committed (${path})` };
    const [first, second, third] = log.bytes.toString("utf8").split("\n");
    if (first !== `certifies: ${tree}`) return { ok: false, error: `${opus}: ${rel} does not open with certifies: ${tree}` };
    // the log binds the exact command sequence: a change to light_gates or to the brief's test files voids it (one cheap rerun)
    const cmds = commandsAt(r, opus);
    if ("error" in cmds) return { ok: false, error: `${opus}: ${cmds.error}` };
    if (!bindsCommands(second, cmds)) return { ok: false, error: `${opus}: ${rel} was not run for the current light-gate commands (line 2 is not ${commandLine(cmds)})` };
    if (third !== "exit code: 0") return { ok: false, error: `${opus}: the light gates failed at the current source tree (${rel}: ${third ?? "no exit line"})`, failed: rel };
    return { ok: true };
  } catch (error) {
    return { ok: false, error: `${opus}: the light-gate evidence cannot be read: ${(error as Error).message}` };
  }
}

/**
 * W-779 (D-299 A): one command's exit as its log block prints it. 124 and `timed out at <s> s: <subject>` only on
 * ETIMEDOUT; any other spawn error (ENOBUFS) keeps its own text and the command's status, never 124 or 0 (1 when the
 * status is null, 0 or 124; review r1 finding 1). A command's own exit with no error is its status: its own 124 is
 * `exit: 124`, no timeout text (a limit, brief revision 3).
 * A cap validateLightCap refuses is exit 1 with an `invalid cap:` line.
 */
export function lightExit(run: Pick<SpawnSyncReturns<string>, "error" | "status">, cap: LightCap): { code: number; line: string } {
  // W-779 (spec r2 finding 1): a cap outside its domain is never printed as a cap or a timeout
  const invalid = validateLightCap(cap);
  if (invalid !== undefined) return { code: 1, line: `exit: 1 (invalid cap: ${invalid})` };
  if ((run.error as NodeJS.ErrnoException | undefined)?.code === "ETIMEDOUT") return { code: 124, line: `exit: 124 (timed out at ${cap.ms / 1000} s: ${cap.subject})` };
  const code = run.status === null || (run.error !== undefined && (run.status === 0 || run.status === 124)) ? 1 : run.status;
  return { code, line: run.error === undefined ? `exit: ${code}` : `exit: ${code} (${run.error.message})` };
}

/** Runs `commands` in turn at the worktree's HEAD (the first non-zero exit stops the run) and writes the log; returns its path and exit, or why it refused (every git, tree or write failure). Each command runs under `capOf`'s cap (`lightGateCap`; a row passes a short one) and its block prints it; a cap validateLightCap refuses stops the run before its first spawn, nothing logged. */
export function runLightGates(studioRoot: string, opus: string, commands: string[], capOf: (command: string) => LightCap = lightGateCap): { rel: string; exitCode: number } | { error: string } {
  try {
    // W-779 (spec r2 finding 1): every command's cap is read and checked before the first spawn; one outside its domain refuses the run
    const caps = commands.map((c) => capOf(c));
    const bad = caps.findIndex((cap) => validateLightCap(cap) !== undefined);
    if (bad !== -1) return { error: `light-gate command ${bad + 1} has an invalid cap (${validateLightCap(caps[bad])}); nothing ran (W-779)` };
    const r = repoOf(studioRoot);
    if ("error" in r) return r;
    if (isDirtyOutside(r.repo, r.exclusions)) return { error: "the current source tree is dirty; commit it before the light gates" };
    const tree = `tree:${sourceTreeHash(r.repo, r.exclusions, "HEAD")}`;
    // W-699: the commit the run is at, line 4, so a rerun at this tree after a studio-only commit is a change git commits
    const head = gitIn(r.repo, ["rev-parse", "--verify", "HEAD"]);
    if (head.status !== 0 || !/^[0-9a-f]{40}$/.test(head.stdout.trim())) return { error: "the light gates cannot read the commit they run at (git rev-parse HEAD)" };
    const body: string[] = [];
    let exitCode = 0;
    // the officina path reaches each command as one variable's bytes, never as shell text (D-196 item 1)
    const env = { ...process.env, [LIGHT_STUDIO_ENV]: r.studioRel === "" ? "." : r.studioRel };
    for (const [i, c] of commands.entries()) {
      const cap = caps[i]!;
      const run = spawnSync("sh", ["-c", c], { cwd: r.repo, env, encoding: "utf8", timeout: cap.ms, maxBuffer: 64 * 1024 * 1024 });
      const { code, line } = lightExit(run, cap);
      body.push(`$ ${c}`, `cap: ${cap.ms / 1000} s`, line, run.stdout ?? "", run.stderr ?? "");
      if (code !== 0) {
        exitCode = code;
        break;
      }
    }
    const rel = lightLogRel(opus, tree);
    // ci/ in a real directory chain (ensureRealDirectory throws on a symlinked or non-directory level); the name is built from the validated opus id and the tree's hex
    writeFileSync(join(ensureRealDirectory(studioRoot, "ci"), basename(rel)), [`certifies: ${tree}`, commandLine(commands), `exit code: ${exitCode}`, `head: ${head.stdout.trim()}`, "", ...body, ""].join("\n"));
    return { rel, exitCode };
  } catch (error) {
    return { error: `the light gates cannot be run or logged: ${(error as Error).message}` };
  }
}

/** W-610 (fix 1): the full ci runs at `tree` in the officina at `studioRel`: the commits on HEAD that wrote a full gate log `ci/<id>-<gate>-<tree8>.log` (the light log excluded) and those logs as `ciLogRel` paths. Literal pathspecs and a plain name match, so a glob character in the officina's name or an opus sibling never counts. Fail closed (spec review r13 #1): unreadable history, or any such log the history wrote that is no longer tracked (a committed deletion, of a sole log or of one log of a multi-log run), is an error, never a count. */
export function fullGateRuns(repoDir: string, studioRel: string, opus: string, tree: string): { runs: number; logs: string[] } | { error: string } {
  const dir = officinaRel(studioRel, "ci");
  const tail = `-${tree.slice(5, 13)}.log`;
  const isFull = (name: string): boolean => name.startsWith(`${opus}-`) && name.endsWith(tail) && name !== `${opus}-light${tail}`;
  const names = (paths: string[]): string[] => paths.filter((p) => p.startsWith(`${dir}/`) && !p.slice(dir.length + 1).includes("/") && isFull(p.slice(dir.length + 1)));
  const log = gitIn(repoDir, ["log", "--format=%x00%H", "--name-only", "-z", "HEAD", "--", literal(dir)]);
  // the committed tree at HEAD, never the index or the working tree: a restoration counts only once a commit makes it (ls-tree takes a plain directory prefix, no pathspec magic)
  const tracked = gitIn(repoDir, ["ls-tree", "-r", "-z", "--name-only", "--full-name", "HEAD", "--", `${dir}/`]);
  if (log.status !== 0 || tracked.status !== 0) return { error: `the full ci runs at ${tree.slice(0, 17)} cannot be read: the git history or the committed files of ${dir} (exit ${log.status ?? "none"}, ${tracked.status ?? "none"})` };
  const kept = new Set(names(tracked.stdout.split("\0").filter(Boolean)));
  const seen = new Set<string>();
  // -z with --name-only: records are NUL separated; a record opening with the marker is a commit, the rest are its paths
  let runs = 0;
  let counted = false;
  for (const field of log.stdout.split("\0")) {
    const clean = field.replace(/^\n+/, "");
    if (clean === "") continue;
    if (/^[0-9a-f]{40}$/.test(clean)) {
      counted = false;
    } else if (names([clean]).length > 0) {
      seen.add(clean);
      if (!counted) {
        counted = true;
        runs += 1;
      }
    }
  }
  // every qualifying log a run wrote stays tracked: a committed deletion would uncount a run or drop a failed log's input
  const deleted = [...seen].filter((p) => !kept.has(p)).sort();
  if (deleted.length > 0) return { error: `${deleted.join(", ")} ${deleted.length === 1 ? "was" : "were"} deleted in a commit; a full ci run's gate logs at ${tree.slice(0, 17)} stay tracked (restore ${deleted.length === 1 ? "it" : "them"} from the branch history in a commit)` };
  return { runs, logs: [...kept].map((p) => ciLogRel(p.slice(dir.length + 1))) };
}
