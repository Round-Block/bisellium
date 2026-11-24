/**
 * packages/cli/src/integrate.ts — W-124: the `pr`, `merge` and `cleanup` rungs
 * of `bisellium next`, which replaced the retired PR scripts.
 *
 * `gh` and `git` are spawned by bare name through PATH with argument arrays,
 * never a shell. Every `gh` read asks for a fixed `--json` field list (never a
 * `-q` or a text grep), is pinned `-R <slug>` where gh accepts it, is bounded to
 * 1 MiB, and fails CLOSED: a non-zero exit, empty output, non-JSON, a missing
 * field or an unknown enum value is a refusal with nothing mutated. A PR counts
 * only if its (number, headRefName, headRefOid, baseRefName, repo) identity
 * checks out, and `gh pr merge` is pinned to the identified head with
 * `--match-head-commit`. `BLOCKED` is never merged directly.
 */
import { spawnSync } from "node:child_process";
import { accessSync, closeSync, constants, fstatSync, lstatSync, mkdtempSync, openSync, readdirSync, realpathSync, rmSync, rmdirSync, unlinkSync, writeFileSync, type Stats } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { instant } from "@bisellium/schema";
import { sourceTreeHash } from "@bisellium/shim";
import { TRUNK_REF, trunkContainsMerge, wellFormedOid } from "@bisellium/commands/trunk.js";
import { ensureRealDirectory, existingRealDirectory, requireRealDirectory } from "@bisellium/commands/ids.js";
import { reviewNotice } from "./review-notice.js";
import { readContainedRegularFile } from "@bisellium/commands/opus-model.js";

/** The fewest passing checks a merge needs; only checks in bucket `pass` count. */
export const MIN_CHECKS = 5;
const GH_MAX_BYTES = 1_048_576;
const SLUG_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const OID_RE = /^[0-9a-f]{40}$/;
const PR_STATES = new Set(["OPEN", "MERGED", "CLOSED"]);
const MERGE_STATES = new Set(["BEHIND", "BLOCKED", "CLEAN", "DIRTY", "DRAFT", "HAS_HOOKS", "UNKNOWN", "UNSTABLE"]);
const BUCKETS = new Set(["pass", "fail", "pending", "skipping", "cancel"]);
const PR_LIST_FIELDS = "number,state,mergeStateStatus,headRefName,headRefOid,baseRefName,isCrossRepository,headRepositoryOwner,headRepository,mergeCommit";
const PR_VIEW_FIELDS = "number,state,mergeStateStatus,headRefName,headRefOid,baseRefName,mergeCommit";

// ---------------------------------------------------------------------------
// spawning
// ---------------------------------------------------------------------------

export interface Run {
  status: number | null;
  stdout: string;
  stderr: string;
  error?: Error;
}

export function sh(cmd: "git" | "gh", args: string[], cwd: string, maxBuffer = 16 * 1024 * 1024, input?: string): Run {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8", timeout: 120_000, maxBuffer, ...(input === undefined ? {} : { input }) });
  return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "", ...(r.error === undefined ? {} : { error: r.error }) };
}
export const git = (cwd: string, args: string[]): Run => sh("git", args, cwd);
/**
 * Everything the verb prints about a PR, a check, a gh reply or a path is data from outside: control
 * characters (C0 and C1, newline included) become a space and each element is clipped, so none of it
 * can start a `state=` line or drive a terminal.
 */
export const clean = (text: string, max = 200): string => text.replace(/[\u0000-\u001f\u007f-\u009f]+/g, " ").slice(0, max);
const firstLine = (text: string): string => clean(text.trim().split("\n")[0] ?? "");
const why = (r: Run): string => (r.error !== undefined ? clean(r.error.message) : firstLine(r.stderr)) || `exit ${r.status}`;

/** Repo-relative prefixes the Patron owns: the CLI never moves them in the main checkout, and a dirty one prints the Patron's command. */
export const PATRON_PATHS: readonly string[] = [".claude/", ".github/"];
const isPatronPath = (path: string): boolean => PATRON_PATHS.some((prefix) => path.startsWith(prefix));
/** A path outside `[A-Za-z0-9/._-]` is single-quoted so a printed command can be pasted. */
export const quoted = (path: string): string => (/^[A-Za-z0-9/._-]+$/.test(path) ? path : `'${path.replace(/'/g, "'\\''")}'`);

/** One tracked change: `from` is the original path of a rename or copy (both sides count), `staged` that the index holds it. */
export interface Change {
  code: string;
  path: string;
  from?: string;
  staged: boolean;
}

/** Tracked changes of a checkout (staged or not), or the reason git could not say. */
export function trackedChanges(cwd: string): Change[] | string {
  const r = git(cwd, ["status", "--porcelain", "-z", "--untracked-files=no", "--ignore-submodules=none"]);
  if (r.status !== 0 || r.error !== undefined) return `git status failed: ${why(r)}`;
  const changes: Change[] = [];
  const parts = r.stdout.split("\0");
  for (let i = 0; i < parts.length; i++) {
    const entry = parts[i]!;
    if (entry.length < 4) continue;
    const change: Change = { code: entry.slice(0, 2).trim(), path: entry.slice(3), staged: entry[0] !== " " };
    if (entry[0] === "R" || entry[0] === "C" || entry[1] === "R" || entry[1] === "C") change.from = parts[++i]; // the original path follows
    changes.push(change);
  }
  return changes;
}
/** Every path a change touches: a rename or copy has two. */
export const touched = (c: Change): string[] => (c.from === undefined ? [c.path] : [c.path, c.from]);

/** W-530: `path` when it carries an unstaged edit and nothing else (the daily retro's entry, not yet landed), so a perform may leave it where it is; a staged change, an add, a delete or a rename reads as undefined. */
export function unstagedEdit(cwd: string, path: string): string | undefined {
  const changes = trackedChanges(cwd);
  return typeof changes !== "string" && changes.some((c) => c.path === path && c.code === "M" && !c.staged) ? path : undefined;
}

/** The one dirty-tree refusal: tracked changes outside `allow`, as the hold's reason and the lines after it. */
export function dirtyReport(cwd: string, allow: (path: string) => boolean = () => false): { reason: string; after: string[] } | undefined {
  const changes = trackedChanges(cwd);
  if (typeof changes === "string") return { reason: changes, after: [] };
  const bad = changes.filter((c) => !touched(c).every(allow));
  if (bad.length === 0) return undefined;
  // a path HEAD has is restored (a rename's or copy's original, a plain edit); a path HEAD lacks (an add, a rename's
  // or copy's destination) is taken out of the index. Either side of a rename or copy may be the Patron's.
  const restore = bad.filter((c) => (c.from !== undefined ? isPatronPath(c.from) : c.code !== "A" && isPatronPath(c.path)));
  const restorePaths = [...new Set(restore.map((c) => c.from ?? c.path))];
  const removePaths = [...new Set(bad.filter((c) => (c.from !== undefined || c.code === "A") && isPatronPath(c.path)).map((c) => c.path))];
  return {
    reason: "the working tree has tracked changes",
    after: [
      ...bad.slice(0, 10).map((c) => `dirty: ${clean(`${c.code} ${c.from === undefined ? "" : `${c.from} -> `}${c.path}`)}`),
      ...(restorePaths.length > 0 ? [`patron: git -C ${quoted(cwd)} checkout ${restore.some((c) => c.staged) ? "HEAD " : ""}-- ${restorePaths.map(quoted).join(" ")}`] : []),
      ...(removePaths.length > 0 ? [`patron: git -C ${quoted(cwd)} rm --cached -q -- ${removePaths.map(quoted).join(" ")}`] : []),
    ],
  };
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

function ghJson(cwd: string, args: string[]): { ok: true; value: unknown } | { ok: false; reason: string } {
  const r = sh("gh", args, cwd, GH_MAX_BYTES);
  const label = `gh ${args.slice(0, 2).join(" ")}`;
  if (r.error !== undefined) return { ok: false, reason: `${label} failed: ${clean(r.error.message)}` };
  if (r.status !== 0) return { ok: false, reason: `${label} exited ${r.status}: ${firstLine(r.stderr)}` };
  if (r.stdout.length > GH_MAX_BYTES) return { ok: false, reason: `${label} output is over 1 MiB` };
  if (r.stdout.trim() === "") return { ok: false, reason: `${label} returned no output` };
  try {
    return { ok: true, value: JSON.parse(r.stdout) as unknown };
  } catch {
    return { ok: false, reason: `${label} returned non-JSON output` };
  }
}

// ---------------------------------------------------------------------------
// W-168: the merge-queue mode, read from master's active rules
// ---------------------------------------------------------------------------

/** The seven `merge_queue` parameters of the setup the brief names; any other value, key or count is not that setup. */
const QUEUE_PARAMS: Readonly<Record<string, unknown>> = {
  merge_method: "SQUASH",
  max_entries_to_build: 1,
  min_entries_to_merge: 1,
  max_entries_to_merge: 1,
  min_entries_to_merge_wait_minutes: 0,
  grouping_strategy: "ALLGREEN",
  check_response_timeout_minutes: 120,
};
const QUEUE_CONTEXTS = ["gates", "officina", "web-e2e", "certify"];
const ACTIONS_APP_ID = 15368;

/**
 * The one boundary of the rules reply: the rule entries when every part the decision reads is well-typed (an array of fewer than
 * 100 objects with a string `type` and, when present, object `parameters`; a `merge_queue` or `required_status_checks` rule with
 * object parameters; a boolean strict flag and a list of objects with a string `context` and a numeric `integration_id`), else
 * undefined. A malformed part is never skipped or filtered: it makes the whole reply unreadable, so the mode is "direct".
 */
function wellTypedRules(value: unknown): Json[] | undefined {
  if (!Array.isArray(value) || value.length >= 100) return undefined;
  const rules: Json[] = [];
  for (const r of value as unknown[]) {
    if (!isObj(r) || typeof r["type"] !== "string") return undefined;
    if ("parameters" in r && !isObj(r["parameters"])) return undefined;
    if (r["type"] === "merge_queue" && !isObj(r["parameters"])) return undefined;
    if (r["type"] === "required_status_checks") {
      const p = r["parameters"];
      if (!isObj(p) || typeof p["strict_required_status_checks_policy"] !== "boolean") return undefined;
      const list = p["required_status_checks"];
      if (!Array.isArray(list)) return undefined;
      for (const c of list as unknown[]) if (!isObj(c) || typeof c["context"] !== "string" || typeof c["integration_id"] !== "number") return undefined;
    }
    rules.push(r);
  }
  return rules;
}

/**
 * "merge-queue" only when master's active rules (`gh api repos/<slug>/rules/branches/master?per_page=100`) are exactly the
 * queue the brief sets up; every other reply, a gh error or a malformed or truncated one included, is "direct".
 * W-697: a wrapper over `readMergeMode`, which keeps the error this reader maps to "direct" for its six callers.
 */
export function readMergeQueue(repo: string, slug: string): "merge-queue" | "direct" {
  const read = readMergeMode(repo, slug);
  return "error" in read ? "direct" : read.mode;
}

/**
 * W-697: master's merge mode, or why it cannot be read: a gh failure, a reply that is not JSON, and a reply `wellTypedRules`
 * refuses (not an array, 100 or more rules, a malformed rule) are each an error. Every readable reply is classified as
 * `readMergeQueue` classified it before: "merge-queue" only for exactly the queue the brief sets up, else "direct".
 */
export function readMergeMode(repo: string, slug: string): { mode: "merge-queue" | "direct" } | { error: string } {
  const v = ghJson(repo, ["api", `repos/${slug}/rules/branches/master?per_page=100`]);
  if (!v.ok) return { error: v.reason };
  const rules = wellTypedRules(v.value);
  if (rules === undefined) return { error: "master's rules reply is not a well-typed array of fewer than 100 rules" };
  return { mode: queueSetup(rules) };
}

function queueSetup(rules: Json[]): "merge-queue" | "direct" {
  const queues = rules.filter((r) => r["type"] === "merge_queue");
  const params = queues[0]?.["parameters"] as Json | undefined;
  if (queues.length !== 1 || params === undefined) return "direct";
  if (Object.keys(params).length !== Object.keys(QUEUE_PARAMS).length || !Object.entries(QUEUE_PARAMS).every(([k, want]) => params[k] === want)) return "direct";
  const checkRules = rules.filter((r) => r["type"] === "required_status_checks");
  if (checkRules.length === 0) return "direct";
  const required = new Set<string>();
  for (const rule of checkRules) {
    const p = rule["parameters"] as Json;
    if (p["strict_required_status_checks_policy"] !== false) return "direct";
    for (const c of p["required_status_checks"] as Json[]) if (c["integration_id"] === ACTIONS_APP_ID) required.add(c["context"] as string);
  }
  return QUEUE_CONTEXTS.every((c) => required.has(c)) ? "merge-queue" : "direct";
}

// ---------------------------------------------------------------------------
// worktrees, trunk fetch
// ---------------------------------------------------------------------------

export interface WtEntry {
  path: string;
  branch?: string;
  prunable: boolean;
}

export function listWorktrees(repo: string): WtEntry[] | undefined {
  const r = git(repo, ["worktree", "list", "--porcelain"]);
  if (r.status !== 0) return undefined;
  const out: WtEntry[] = [];
  let cur: WtEntry | undefined;
  for (const line of r.stdout.split("\n")) {
    if (line.startsWith("worktree ")) {
      cur = { path: line.slice("worktree ".length), prunable: false };
      out.push(cur);
    } else if (cur !== undefined && line.startsWith("branch ")) cur.branch = line.slice("branch ".length);
    else if (cur !== undefined && line.startsWith("prunable")) cur.prunable = true;
  }
  return out;
}

/** The registered worktree `<repo>/.worktrees/<id>`, wherever git lists it. W-227: `listed` is false when git's listing failed
 *  (an absent `entry` is then not "unregistered"; a caller that mutates holds). */
export function opusWorktree(repo: string, id: string): { dir: string; entry?: WtEntry; listed: boolean } {
  const dir = join(realpathSync(repo), ".worktrees", id);
  const list = listWorktrees(repo);
  return { dir, entry: list?.find((e) => e.path === dir), listed: list !== undefined };
}

/** A branch tip read three ways: a commit, truly absent (git says no such ref), or unreadable (never "absent"). */
export type TipRead = { kind: "tip"; oid: string } | { kind: "absent" } | { kind: "error"; reason: string };
export const readTip = (repo: string, id: string): TipRead => readRef(repo, `refs/heads/opus/${id}`);
/** Any local branch ref, read the same three ways. */
export function readRef(repo: string, ref: string): TipRead {
  const r = git(repo, ["rev-parse", "--verify", "-q", ref]);
  const oid = r.stdout.trim();
  if (r.error === undefined && r.status === 0 && wellFormedOid(oid)) return { kind: "tip", oid };
  if (r.error === undefined && r.status === 1 && oid === "") return { kind: "absent" };
  return { kind: "error", reason: `cannot read ${ref}: ${why(r)}` };
}
/** The opus branch on origin, read now (`ls-remote`): exit 2 is the one "no such ref" answer. */
export function remoteTip(repo: string, id: string): TipRead {
  const ref = `refs/heads/opus/${id}`;
  const r = git(repo, ["ls-remote", "--exit-code", "origin", ref]);
  if (r.error === undefined && r.status === 2) return { kind: "absent" };
  const lines = r.stdout.trim().split("\n");
  const [oid, name] = (lines[0] ?? "").split("\t");
  if (r.error === undefined && r.status === 0 && lines.length === 1 && wellFormedOid(oid) && name === ref) return { kind: "tip", oid };
  return { kind: "error", reason: `cannot read ${ref} on origin: ${why(r)}` };
}

const REMOTE_MASTER = "refs/remotes/origin/master";
/** `after` are lines printed after the hold's `why:` line (the Patron's command). */
type Trunk = { ok: true } | { ok: false; reason: string; after?: string[] };
const commitOf = (repo: string, ref: string): string | undefined => {
  const r = git(repo, ["rev-parse", "--verify", "-q", `${ref}^{commit}`]);
  return r.status === 0 && wellFormedOid(r.stdout.trim()) ? r.stdout.trim() : undefined;
};
/** `merge-base --is-ancestor`: true, false, or undefined for any other outcome (fail closed). */
const isAncestor = (repo: string, a: string, b: string): boolean | undefined => {
  const r = git(repo, ["merge-base", "--is-ancestor", a, b]);
  return r.error === undefined && r.status === 0 ? true : r.error === undefined && r.status === 1 ? false : undefined;
};
const onDisk = (path: string): "none" | "dir" | "other" | "error" => {
  try {
    return lstatSync(path).isDirectory() ? "dir" : "other";
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    return code === "ENOENT" || code === "ENOTDIR" ? "none" : "error";
  }
};

/**
 * The first incoming path (added between `from` and `to`) that would overwrite an untracked or
 * ignored entry of the checkout: present on disk, under a non-directory, or a directory holding an
 * ignored entry. `undefined` means none; a string starting with "?" is an unreadable state (hold).
 */
function overwritten(repo: string, from: string, to: string, own: readonly string[] = []): string | undefined {
  const added = git(repo, ["diff", "--no-renames", "--ignore-submodules=none", "--name-only", "-z", "--diff-filter=A", from, to]);
  if (added.status !== 0 || added.error !== undefined) return `?git diff failed: ${why(added)}`;
  const ignored = git(repo, ["ls-files", "-o", "-i", "--exclude-standard", "-z"]);
  if (ignored.status !== 0 || ignored.error !== undefined) return `?git ls-files failed: ${why(ignored)}`;
  const dirs = new Set<string>();
  for (const e of ignored.stdout.split("\0").filter(Boolean)) for (let i = e.indexOf("/"); i !== -1; i = e.indexOf("/", i + 1)) dirs.add(e.slice(0, i));
  for (const p of added.stdout.split("\0").filter(Boolean)) {
    if (own.includes(p)) continue; // W-509: settled by settleOwn: the index holds it as the merge commit does
    if (dirs.has(p)) return p;
    const parts = p.split("/");
    for (let i = 1; i <= parts.length; i++) {
      const here = onDisk(join(repo, ...parts.slice(0, i)));
      if (here === "error") return `?cannot inspect ${p}`;
      if (here === "none") break;
      if (i === parts.length || here === "other") return p;
    }
  }
  return undefined;
}

/** W-362: true when this process may write the nearest existing directory of a checkout path (git replaces a file by
 *  unlinking and creating it there). The sandbox's deny on the agent clone's source folders makes it false, as any
 *  other unwritable directory does; a directory that cannot be read as either is unwritable. */
function writableAt(repo: string, path: string): boolean {
  for (let d = dirname(join(repo, path)); ; d = dirname(d)) {
    try {
      accessSync(d, constants.W_OK);
      return true;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT" || d === repo || dirname(d) === d) return false;
    }
  }
}

/**
 * A Patron path never moves in the main checkout, nor does a path in a folder this session may not write (W-362:
 * the sandbox's deny), so git never leaves the checkout partly updated. This runs before any fetch or ref move: the reviewed commit is
 * fetched by id (`git fetch origin <oid>` writes no ref), and the paths it brings are read with `diff`. A stop
 * names the Patron's one command; `undefined` means nothing incoming is the Patron's, or this cannot be judged
 * here and the checks below hold on it. The oid is the merge commit of a MERGED PR already identified.
 */
function patronStop(repo: string, target: string, hold: (reason: string, tail?: string) => Trunk): Trunk | undefined {
  // writes no ref, no tag and no FETCH_HEAD; every answer but "a commit, ahead of master" refuses or needs nothing
  if (commitOf(repo, target) === undefined) {
    const got = git(repo, ["fetch", "-q", "--no-tags", "--no-write-fetch-head", "origin", target]);
    if (got.status !== 0) return hold(`git fetch origin ${target.slice(0, 12)} failed: ${why(got)}`);
  }
  // a tag or other object that merely peels to a commit is not the reviewed commit
  if (commitOf(repo, target) !== target) return hold("the reviewed merge commit id is not itself a commit");
  const local = commitOf(repo, TRUNK_REF);
  if (local === undefined) return hold("could not read master or the reviewed merge commit");
  const contained = isAncestor(repo, target, local);
  if (contained === true) return undefined;
  if (contained === undefined) return hold("could not compare the reviewed merge commit with master");
  const ahead = isAncestor(repo, local, target);
  if (ahead === undefined) return hold("could not compare master with the reviewed merge commit");
  if (!ahead) return hold(`local master has diverged from the reviewed merge commit ${target.slice(0, 12)}`);
  const incoming = git(repo, ["diff", "--no-renames", "--name-only", "-z", local, target]);
  if (incoming.status !== 0 || incoming.error !== undefined) return hold(`git diff failed: ${why(incoming)}`);
  const paths = incoming.stdout.split("\0").filter((p) => p !== "");
  const patron = paths.filter(isPatronPath);
  const holder = listWorktrees(repo)?.find((e) => e.branch === TRUNK_REF);
  const here = (path: string): boolean => {
    try {
      return realpathSync(path) === realpathSync(repo);
    } catch {
      return false;
    }
  };
  // only this checkout, when it holds master, is written by the fast-forward
  const denied = patron.length === 0 && holder !== undefined && here(holder.path) ? paths.filter((p) => !writableAt(repo, p)) : [];
  if (patron.length === 0 && denied.length === 0) return undefined;
  const command = holder === undefined ? `git -C ${quoted(repo)} fetch origin master:master` : `git -C ${quoted(here(holder.path) ? repo : holder.path)} merge --ff-only ${target}`;
  const reason =
    patron.length > 0
      ? `refusing: incoming paths belong to the Patron (${patron.slice(0, 10).map(quoted).join(", ")}); the main checkout is untouched`
      : `refusing: this session may not write incoming paths (${denied.slice(0, 10).map(quoted).join(", ")}) in the main checkout (the sandbox's deny, W-362); the main checkout is untouched`;
  // W-227: the sync is asked for a Patron path too (W-369's Out of scope): it moves only a master checked out here
  const syncs = holder !== undefined && here(holder.path);
  return { ok: false, reason: clean(reason, 600), after: [`patron: ${command}`, ...(syncs ? [fastForwardSync(repo, target)] : [])] };
}

/** W-369: asks the installed guard's sync (its PostToolUse hook) to fast-forward this checkout when the call returns. The
 *  file is only a trigger: the sync's commit is the one it fetches into the Patron's clone; the reviewed commit written
 *  here is for a reader. The line says whether it was asked. */
const fastForwardSync = (repo: string, target: string): string =>
  requestSync(repo, `${target}\n`, "sync: requested; the installed guard fast-forwards master to origin/master when this call returns and prints a sync: line; then rerun (W-369)");
/** W-669: asks the same sync for its `git worktree prune -v`, which runs outside the sandbox and so deletes an admin
 *  directory the sandbox's mounts hold here. The file's text is for a reader; the sync reads only that it exists. */
const pruneSync = (repo: string, admin: string): string =>
  requestSync(repo, `prune ${admin}\n`, `sync: requested; the installed guard's sync runs git worktree prune outside the sandbox when this call returns, which deletes ${admin} (W-369, W-669)`);
/** W-369, W-669: writes the request file `<git common dir>/bisellium/sync` the installed guard's PostToolUse hook answers;
 *  `said` is the line when it was written. */
function requestSync(repo: string, text: string, said: string): string {
  const common = gitCommonDir(repo);
  try {
    if ("error" in common) throw new Error(common.error);
    // W-423: <common>/bisellium through the shared containment helper, so a symlinked level refuses before the write
    writeFileSync(join(ensureRealDirectory(common.path, "bisellium"), "sync"), text);
    return said;
  } catch (e) {
    return `sync: not requested (${thrown(e)})`;
  }
}

/** The entry of `path` at `treeish` as "<mode> <object>", undefined when it holds none, or "error" when it cannot be read. */
function entryAt(repo: string, treeish: string, path: string): string | undefined {
  const r = git(repo, ["ls-tree", "-z", treeish, "--", path]);
  if (r.status !== 0 || r.error !== undefined) return "error";
  const m = /^([0-9]+) [a-z]+ ([0-9a-f]+)\t/.exec(r.stdout);
  return m === null ? undefined : `${m[1]} ${m[2]}`;
}

/** The working copy of `path` as the blob git would hash, undefined when absent, "other" when it is not a regular file, or "error" when it cannot be read. */
function copyAt(repo: string, path: string): string | undefined {
  try {
    if (!lstatSync(join(repo, path)).isFile()) return "other";
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    return code === "ENOENT" || code === "ENOTDIR" ? undefined : "error";
  }
  const hashed = git(repo, ["hash-object", "--", path]);
  return hashed.status === 0 && hashed.error === undefined ? hashed.stdout.trim() : "error";
}

/** W-509: `MERGE_HEAD` and `CHERRY_PICK_HEAD` pass only when absent: present in any form, valid or not, or unreadable, holds. */
function markersAbsent(repo: string): boolean {
  for (const name of ["MERGE_HEAD", "CHERRY_PICK_HEAD"]) {
    const where = git(repo, ["rev-parse", "--git-path", name]);
    if (where.status !== 0 || where.error !== undefined || where.stdout.trim() === "") return false;
    try {
      lstatSync(resolve(repo, where.stdout.trim()));
      return false;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") return false;
    }
  }
  return true;
}

/**
 * W-509: `land`'s own paths, staged as the merge commit holds them, so the fast-forward passes. All are judged before any is staged:
 * git's refusals of an unfinished merge or cherry-pick or an unmerged entry, then for each path the merge commit's entry (absent or a
 * regular file), the working copy (absent or a regular file with that content; its mode is never judged) and the index entry
 * (HEAD's or the merge commit's, on mode and blob). A stop leaves the copy and the index as they were. The merge commit's own entry
 * is then written to the index, so neither the copy's mode nor core.fileMode can make the index differ from the commit it fast-forwards to. The
 * working tree is never written here: a copy whose mode differs from the merge commit's stays so and shows in `git status`.
 */
function settleOwn(repo: string, reviewed: string, own: readonly string[]): string | undefined {
  const unmerged = git(repo, ["ls-files", "-u"]);
  if (unmerged.status !== 0 || unmerged.stdout !== "" || !markersAbsent(repo)) return "a merge or cherry-pick is unfinished in this checkout, or an entry is unmerged; master is not moved: finish it, then re-run";
  const entries: string[] = [];
  for (const p of own) {
    const merged = entryAt(repo, reviewed, p);
    if (merged !== undefined && !/^100(644|755) /.test(merged)) return `${clean(p)} is not a regular file in the merged commit ${reviewed.slice(0, 12)}; your copy is kept and master is not moved: settle it by hand`;
    const worked = copyAt(repo, p);
    if (worked === "error") return `cannot inspect ${clean(p)}`;
    if (worked !== merged?.split(" ")[1]) return `${clean(p)} differs from the merged commit ${reviewed.slice(0, 12)}: it was edited after the landing, or the merge brought in another change; your copy is kept and master is not moved: settle it, then re-run`;
    const stage = git(repo, ["ls-files", "-s", "-z", "--", p]);
    const m = /^([0-9]+) ([0-9a-f]+) 0\t/.exec(stage.stdout);
    const indexed = m === null ? undefined : `${m[1]} ${m[2]}`;
    if (indexed !== entryAt(repo, "HEAD", p) && indexed !== merged) return `${clean(p)} has staged content that is neither HEAD's nor the merged commit's; it is kept and master is not moved: unstage it, then re-run`;
    entries.push(`${merged ?? `0 ${"0".repeat(40)}`}\t${p}\0`);
  }
  const staged = sh("git", ["update-index", "-z", "--index-info"], repo, undefined, entries.join(""));
  return staged.status === 0 && staged.error === undefined ? undefined : `git update-index failed: ${why(staged)}`;
}

/**
 * The trunk fetch. `git fetch origin master:master` when no worktree holds `master`. Otherwise the
 * remote-tracking ref is fetched and `target` (the reviewed merge commit, the `merge` rung only) is the
 * only thing a clean checked-out `master` of `repo` is ever fast-forwarded to; with no target (the `pr`
 * rung) nothing is moved. Every read fails closed into a hold with nothing mutated.
 */
export function fetchTrunk(repo: string, target?: string, own?: readonly string[], rider?: string): Trunk {
  // the tail (advice naming a path) is clipped on its own so a long head can never cut it off
  const hold = (reason: string, tail = ""): Trunk => ({ ok: false, reason: clean(reason, 400) + clean(tail, 600) });
  if (target !== undefined && !wellFormedOid(target)) return hold("the reviewed merge commit is not a well formed commit id");
  if (target !== undefined) {
    const stop = patronStop(repo, target, hold);
    if (stop !== undefined) return stop;
  }
  const r = git(repo, ["fetch", "-q", "origin", "master:master"]);
  if (r.status === 0) return { ok: true };
  const holder = listWorktrees(repo)?.find((e) => e.branch === TRUNK_REF);
  if (holder === undefined) return hold(`git fetch origin master:master failed: ${why(r)}`);
  const held = `master is checked out at ${holder.path}, so it cannot be fetched into; run there: git -C ${holder.path} pull --ff-only origin master`;
  const tracking = git(repo, ["fetch", "-q", "origin", `+${TRUNK_REF}:${REMOTE_MASTER}`]);
  if (tracking.status !== 0) return hold(`git fetch origin master failed: ${why(tracking)}`);
  const local = commitOf(repo, TRUNK_REF);
  const origin = commitOf(repo, REMOTE_MASTER);
  const reviewed = target === undefined ? undefined : commitOf(repo, target);
  if (local === undefined || origin === undefined || (target !== undefined && reviewed === undefined)) return hold("could not read master, origin/master or the reviewed merge commit");
  // a tag or other object that merely peels to a commit is not the reviewed commit
  if (reviewed !== target && target !== undefined) return hold("the reviewed merge commit id is not itself a commit");
  if (reviewed !== undefined) {
    const contained = isAncestor(repo, reviewed, local);
    if (contained === true) return { ok: true };
    if (contained === undefined) return hold("could not compare the reviewed merge commit with master");
  } else if (local === origin) return { ok: true };
  let same: boolean;
  try {
    same = realpathSync(holder.path) === realpathSync(repo);
  } catch {
    return hold(`${held} (could not resolve ${holder.path})`);
  }
  if (!same) return hold(held);
  const behind = isAncestor(repo, local, origin);
  if (reviewed === undefined) {
    const ahead = isAncestor(repo, origin, local);
    if (behind === undefined || ahead === undefined) return hold("could not compare master with origin/master");
    if (behind) return hold(held);
    return hold(ahead ? "local master is ahead of origin/master; nothing to fetch, push it or leave it" : "local master has diverged from origin/master");
  }
  const onOrigin = isAncestor(repo, reviewed, origin);
  if (onOrigin === undefined) return hold("could not compare the reviewed merge commit with origin/master");
  if (!onOrigin) return hold(`the reviewed merge commit ${reviewed.slice(0, 12)} is not on origin/master`);
  const fastForward = isAncestor(repo, local, reviewed);
  if (fastForward === undefined) return hold("could not compare master with the reviewed merge commit");
  if (!fastForward) return hold(`local master has diverged from the reviewed merge commit ${reviewed.slice(0, 12)}`);
  // W-509: `land` leaves other work in place: only a dirty path the merge would write stops it, and git's own fast-forward checks that again
  // W-530: `rider`, the daily retro's unstaged entry, stays where it is unless the merge would write it
  const incoming = own === undefined && rider === undefined ? undefined : git(repo, ["diff", "--no-renames", "--name-only", "-z", local, reviewed]);
  if (incoming !== undefined && (incoming.status !== 0 || incoming.error !== undefined)) return hold(`git diff failed: ${why(incoming)}`);
  const moving = new Set((incoming?.stdout ?? "").split("\0").filter((p) => p !== ""));
  const dirty = own === undefined ? dirtyReport(repo, (p) => p === rider && !moving.has(p)) : dirtyReport(repo, (p) => !moving.has(p) || own.includes(p));
  if (dirty !== undefined) return { ok: false, reason: clean(dirty.reason.startsWith("git status") ? dirty.reason : `${repo} has uncommitted tracked changes; commit or restore them, then re-run`, 400), after: dirty.after };
  const clash = overwritten(repo, local, reviewed, own);
  if (clash?.startsWith("?")) return hold(clash.slice(1));
  if (clash !== undefined) return hold(`an incoming path would overwrite an untracked or ignored entry (or swaps a tracked file and directory, which a manual pull handles): ${clean(clash, 120)}; move it aside, then re-run`);
  // the merge acts on the branch that was checked, not on whatever was switched to meanwhile
  const head = git(repo, ["symbolic-ref", "-q", "HEAD"]);
  if (head.stdout.trim() !== TRUNK_REF) return hold(`HEAD of ${repo} is ${clean(head.stdout.trim()) || "detached"}, not master; switch back and re-run`);
  // W-509: every hold above is judged before settleOwn stages anything, so a refusal leaves the real index as it was
  if (own !== undefined) {
    const unsettled = settleOwn(repo, reviewed, own);
    if (unsettled !== undefined) return hold(unsettled);
  }
  const partly = `; the working tree may be partly updated: git -C ${repo} status`;
  const merged = git(repo, ["-c", "submodule.recurse=false", "merge", "-q", "--ff-only", reviewed]);
  if (merged.status !== 0 || merged.error !== undefined) return hold(`git merge --ff-only failed: ${why(merged)}`, partly);
  if (commitOf(repo, TRUNK_REF) !== reviewed) return hold("master did not move to the reviewed merge commit", partly);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// PR identity and settlement
// ---------------------------------------------------------------------------

export interface Pr {
  number: number;
  state: "OPEN" | "MERGED" | "CLOSED";
  mss: string;
  headRefName: string;
  headRefOid: string;
  baseRefName: string;
  repo: string;
  /** Only set (and well formed) for a MERGED PR. */
  mergeOid?: string;
}
export type PrRead = { kind: "none" } | { kind: "pr"; pr: Pr } | { kind: "held"; reason: string };

const slugs = new Map<string, string>();
export function repoSlug(repo: string): { ok: true; slug: string } | { ok: false; reason: string } {
  const known = slugs.get(repo);
  if (known !== undefined) return { ok: true, slug: known };
  const v = ghJson(repo, ["repo", "view", "--json", "nameWithOwner"]);
  if (!v.ok) return v;
  const slug = isObj(v.value) ? v.value["nameWithOwner"] : undefined;
  if (typeof slug !== "string" || !SLUG_RE.test(slug)) return { ok: false, reason: "gh repo view returned no valid nameWithOwner" };
  slugs.set(repo, slug);
  return { ok: true, slug };
}

/** Required-key, enum and shape checks shared by list and view reads. */
function checkShape(o: unknown, keys: string[]): string | undefined {
  if (!isObj(o)) return "a PR entry is not an object";
  for (const k of keys) if (!(k in o)) return `a PR entry has no ${k}`;
  if (typeof o["state"] !== "string" || !PR_STATES.has(o["state"])) return `unknown PR state ${clean(JSON.stringify(o["state"]))}`;
  if (typeof o["mergeStateStatus"] !== "string" || !MERGE_STATES.has(o["mergeStateStatus"])) return `unknown mergeStateStatus ${clean(JSON.stringify(o["mergeStateStatus"]))}`;
  for (const k of ["headRefName", "baseRefName"]) if (typeof o[k] !== "string") return `${k} is not a string`;
  if (!wellFormedOid(o["headRefOid"])) return "headRefOid is not a 40-hex commit id";
  return undefined;
}

function toPr(o: Json, slug: string): Pr | string {
  const state = o["state"] as Pr["state"];
  const pr: Pr = {
    number: o["number"] as number,
    state,
    mss: o["mergeStateStatus"] as string,
    headRefName: o["headRefName"] as string,
    headRefOid: o["headRefOid"] as string,
    baseRefName: o["baseRefName"] as string,
    repo: slug,
  };
  if (state === "MERGED") {
    const mc = o["mergeCommit"];
    const oid = isObj(mc) ? mc["oid"] : undefined;
    if (!wellFormedOid(oid)) return "the MERGED PR's mergeCommit.oid is missing or malformed";
    pr.mergeOid = oid;
  }
  return pr;
}

/** Read one `pr view` for the pinned PR number (fail closed). */
export function readView(repo: string, pr: Pr): { ok: true; view: Pr } | { ok: false; reason: string } {
  const v = ghJson(repo, ["pr", "view", String(pr.number), "-R", pr.repo, "--json", PR_VIEW_FIELDS]);
  if (!v.ok) return v;
  const bad = checkShape(v.value, PR_VIEW_FIELDS.split(","));
  if (bad !== undefined) return { ok: false, reason: bad };
  const view = toPr(v.value as Json, pr.repo);
  return typeof view === "string" ? { ok: false, reason: view } : { ok: true, view };
}

/** Queue membership is not a `gh pr view --json` field in gh 2.101.0; read it only for the CLEAN recovery. */
function readQueueMembership(repo: string, pr: Pr): { ok: true; queued: boolean } | { ok: false; reason: string } {
  const slash = pr.repo.indexOf("/");
  const owner = pr.repo.slice(0, slash);
  const name = pr.repo.slice(slash + 1);
  const query = "query($owner:String!,$name:String!,$number:Int!){repository(owner:$owner,name:$name){pullRequest(number:$number){isInMergeQueue}}}";
  const v = ghJson(repo, ["api", "graphql", "-f", `query=${query}`, "-F", `owner=${owner}`, "-F", `name=${name}`, "-F", `number=${pr.number}`]);
  if (!v.ok) return v;
  const data = isObj(v.value) ? v.value["data"] : undefined;
  const repository = isObj(data) ? data["repository"] : undefined;
  const pullRequest = isObj(repository) ? repository["pullRequest"] : undefined;
  const queued = isObj(pullRequest) ? pullRequest["isInMergeQueue"] : undefined;
  return typeof queued === "boolean" ? { ok: true, queued } : { ok: false, reason: "gh api graphql returned no boolean data.repository.pullRequest.isInMergeQueue" };
}

/**
 * W-523: where the code owners stand on a PR's current head. Not GitHub's `reviewDecision`: master's ruleset requires no
 * review count, so that field stays empty on an approved PR (#1057, #1059, #1062, #1063). Not `latestReviews`: its `commit.oid`
 * is empty. A review is an owner's if its author's login is theirs; an owner's latest opinion (APPROVED, CHANGES_REQUESTED,
 * DISMISSED; a comment is none, and a pending review is not submitted) must be an APPROVED on this very head. This read only
 * says what land does next: GitHub's own rule is what holds the merge.
 */
export interface OwnerReview {
  approved: boolean;
  /** Some owner holds a pending request or has left any review on this head: land does not ask again. */
  asked: boolean;
  /** Auto-merge is on: GitHub sends the PR into the queue once its own rule is met. */
  armed: boolean;
  /** One `owner-review:` line per owner whose approval this read does not find. */
  notes: string[];
}
const OPINIONS = new Set(["APPROVED", "CHANGES_REQUESTED", "DISMISSED"]);
export function readOwnerReview(repo: string, pr: Pr, owners: readonly string[]): { ok: true; review: OwnerReview } | { ok: false; reason: string } {
  const v = ghJson(repo, ["pr", "view", String(pr.number), "-R", pr.repo, "--json", "headRefOid,reviews,reviewRequests,autoMergeRequest"]);
  if (!v.ok) return v;
  const value = v.value;
  const head = pr.headRefOid;
  if (!isObj(value) || value["headRefOid"] !== head) return { ok: false, reason: `gh pr view did not read PR #${pr.number}'s head ${head.slice(0, 12)}` };
  const reviews = value["reviews"];
  const requests = value["reviewRequests"];
  if (!Array.isArray(reviews) || !Array.isArray(requests)) return { ok: false, reason: "gh pr view returned no reviews or reviewRequests array" };
  const notes: string[] = [];
  let approved = true;
  let asked = false;
  for (const owner of owners) {
    const login = /^@([A-Za-z0-9-]+)$/.exec(owner)?.[1]?.toLowerCase();
    if (login === undefined) {
      approved = false;
      notes.push(`owner-review: ${clean(owner)} is not a login, so its approval is not read here; GitHub's own rule still decides`);
      continue;
    }
    const theirs: { state: string; oid: string; at: number }[] = [];
    for (const r of reviews) {
      const author = isObj(r) && isObj(r["author"]) ? r["author"]["login"] : undefined;
      if (typeof author !== "string" || author.toLowerCase() !== login || !isObj(r) || r["state"] === "PENDING") continue;
      const oid = isObj(r["commit"]) ? r["commit"]["oid"] : undefined;
      const at = instant(r["submittedAt"])?.getTime();
      if (typeof r["state"] !== "string" || typeof oid !== "string" || oid === "" || at === undefined) return { ok: false, reason: `gh pr view returned a review by ${login} with no state, commit or time` };
      theirs.push({ state: r["state"], oid, at });
    }
    const latest = theirs.filter((r) => OPINIONS.has(r.state)).reduce<(typeof theirs)[number] | undefined>((a, b) => (a === undefined || b.at >= a.at ? b : a), undefined);
    if (theirs.some((r) => r.oid === head) || requests.some((q) => isObj(q) && typeof q["login"] === "string" && q["login"].toLowerCase() === login)) asked = true;
    if (latest?.state === "APPROVED" && latest.oid === head) continue;
    approved = false;
    notes.push(`owner-review: ${login} ${latest === undefined ? "holds no approval" : `${clean(latest.state)} on ${latest.oid.slice(0, 12)}`}; PR #${pr.number}'s head is ${head.slice(0, 12)}`);
  }
  return { ok: true, review: { approved, asked, armed: isObj(value["autoMergeRequest"]), notes } };
}

/** W-509: a PR's merge queue entry as GitHub reads it; `rollup` is the check state of the commit the queue built. Read only to report a merge that timed out. */
export interface QueueEntry {
  state: string;
  enqueuedAt: string;
  position: number;
  rollup: string | undefined;
}
export function readQueueEntry(repo: string, pr: Pr): { ok: true; entry: QueueEntry | undefined } | { ok: false; reason: string } {
  const slash = pr.repo.indexOf("/");
  const query = "query($owner:String!,$name:String!,$number:Int!){repository(owner:$owner,name:$name){pullRequest(number:$number){mergeQueueEntry{state enqueuedAt position headCommit{statusCheckRollup{state}}}}}}";
  const v = ghJson(repo, ["api", "graphql", "-f", `query=${query}`, "-F", `owner=${pr.repo.slice(0, slash)}`, "-F", `name=${pr.repo.slice(slash + 1)}`, "-F", `number=${pr.number}`]);
  if (!v.ok) return v;
  const data = isObj(v.value) ? v.value["data"] : undefined;
  const repository = isObj(data) ? data["repository"] : undefined;
  const pullRequest = isObj(repository) ? repository["pullRequest"] : undefined;
  if (!isObj(pullRequest) || !("mergeQueueEntry" in pullRequest)) return { ok: false, reason: "gh api graphql returned no data.repository.pullRequest.mergeQueueEntry" };
  const e = pullRequest["mergeQueueEntry"];
  if (e === null) return { ok: true, entry: undefined };
  if (!isObj(e) || typeof e["state"] !== "string" || typeof e["enqueuedAt"] !== "string" || typeof e["position"] !== "number") return { ok: false, reason: "gh api graphql returned a queue entry with a missing field" };
  const commit = e["headCommit"];
  const rollup = isObj(commit) ? commit["statusCheckRollup"] : undefined;
  const state = isObj(rollup) ? rollup["state"] : undefined;
  return { ok: true, entry: { state: e["state"], enqueuedAt: e["enqueuedAt"], position: e["position"], rollup: typeof state === "string" ? state : undefined } };
}

interface Cand {
  number: number;
  state: Pr["state"];
  pr?: Pr;
  bad?: string;
}

export function identifyPr(repo: string, head: string): PrRead {
  const slug = repoSlug(repo);
  if (!slug.ok) return { kind: "held", reason: slug.reason };
  const v = ghJson(repo, ["pr", "list", "-R", slug.slug, "--head", head, "--state", "all", "--limit", "20", "--json", PR_LIST_FIELDS]);
  if (!v.ok) return { kind: "held", reason: v.reason };
  if (!Array.isArray(v.value)) return { kind: "held", reason: "gh pr list did not return an array" };
  const counted: Cand[] = [];
  for (const o of v.value) {
    const bad = checkShape(o, PR_LIST_FIELDS.split(","));
    if (bad !== undefined) return { kind: "held", reason: bad };
    const c = o as Json;
    const owner = isObj(c["headRepositoryOwner"]) ? c["headRepositoryOwner"]["login"] : undefined;
    const hr = isObj(c["headRepository"]) ? c["headRepository"]["nameWithOwner"] : undefined;
    const n = c["number"];
    const identity =
      c["headRefName"] === head && c["baseRefName"] === "master" && c["isCrossRepository"] === false && hr === slug.slug && owner === slug.slug.split("/")[0] && Number.isInteger(n) && (n as number) > 0;
    if (!identity) continue;
    const pr = toPr(c, slug.slug);
    counted.push({ number: n as number, state: c["state"] as Pr["state"], ...(typeof pr === "string" ? { bad: pr } : { pr }) });
  }
  const open = counted.filter((p) => p.state === "OPEN");
  if (open.length > 1) return { kind: "held", reason: `more than one OPEN PR for ${head} (${open.map((p) => `#${p.number}`).join(", ")}): ambiguous` };
  // the NEWEST PR decides: an older MERGED one never outlives a newer CLOSED one (an OPEN one always wins, refusing)
  const newest = [...counted].sort((a, b) => b.number - a.number)[0];
  const chosen = open[0] ?? (newest?.state === "MERGED" ? newest : undefined);
  if (chosen === undefined) return { kind: "none" };
  return chosen.pr === undefined ? { kind: "held", reason: chosen.bad ?? "malformed PR" } : { kind: "pr", pr: chosen.pr };
}

export type Settlement = { kind: "settled" } | { kind: "behind"; reason: string } | { kind: "unverifiable"; reason: string } | { kind: "unrelated"; reason: string };

/**
 * A MERGED PR settles the rungs up to `merge` only by reachability: its merge
 * commit is in the local trunk AND, when the local branch still exists, the
 * local tip is the PR's head or an ancestor of it. A head the local object
 * store does not know (`merge-base` exit 128) is "unverifiable", not unrelated:
 * the merge step fetches the opus remote-tracking ref and re-checks, so both
 * `behind` and `unverifiable` are named `merge`. Only a locally known head the
 * tip is not part of (exit 1) is "unrelated" and settles nothing; a name match
 * alone never settles.
 */
export function settleMerged(repo: string, pr: Pr, read: TipRead): Settlement {
  if (read.kind === "error") return { kind: "unverifiable", reason: read.reason };
  const tip = read.kind === "tip" ? read.oid : undefined;
  const contained = trunkContainsMerge(repo, pr.mergeOid);
  let relation: "related" | "unrelated" | "unverifiable" = "related";
  if (tip !== undefined && tip !== pr.headRefOid) {
    const r = git(repo, ["merge-base", "--is-ancestor", tip, pr.headRefOid]);
    relation = r.status === 0 ? "related" : r.status === 1 ? "unrelated" : "unverifiable";
  }
  if (relation === "unrelated") return { kind: "unrelated", reason: `local opus branch tip ${tip?.slice(0, 12)} is not part of the merged head ${pr.headRefOid.slice(0, 12)}` };
  if (!contained.ok) return { kind: "behind", reason: `merge commit ${pr.mergeOid?.slice(0, 12)} is not contained in the local trunk (${contained.reason})` };
  if (relation === "unverifiable") return { kind: "unverifiable", reason: `merged head ${pr.headRefOid.slice(0, 12)} is not known locally and cannot be tied to the local branch` };
  return { kind: "settled" };
}

/** W-123: why the opus's merge is not in the local trunk; undefined when its PR is MERGED and settled. */
export function mergeRefusal(repo: string, id: string): string | undefined {
  const read = identifyPr(repo, `opus/${id}`);
  if (read.kind === "held") return read.reason;
  if (read.kind === "none") return `no MERGED PR from opus/${id} to master`;
  if (read.pr.state !== "MERGED") return `PR #${read.pr.number} from opus/${id} is ${read.pr.state}, not MERGED`;
  const tip = readTip(repo, id);
  const s = settleMerged(repo, read.pr, tip);
  if (s.kind !== "settled") return s.reason;
  // no local branch to tie the merged head to: the remote branch, if it still exists, must not have moved since the merge
  if (tip.kind !== "absent") return undefined;
  const remote = remoteTip(repo, id);
  if (remote.kind === "error") return remote.reason;
  if (remote.kind === "tip" && remote.oid !== read.pr.headRefOid) return `PR #${read.pr.number} merged head ${read.pr.headRefOid.slice(0, 12)} is not the remote opus/${id} tip ${remote.oid.slice(0, 12)}`;
  return undefined;
}

// ---------------------------------------------------------------------------
// results
// ---------------------------------------------------------------------------

/** What a performed rung reports: `lines` are printed verbatim after the step line. */
export interface StepResult {
  ok: boolean;
  lines: string[];
}
export interface Ctx {
  repo: string;
  /** W-509: `land`: the paths this head carries, uncommitted in the checkout; the trunk fetch settles them and leaves all other work. */
  own?: readonly string[];
  /** W-530: the daily retro's unstaged entry in the main checkout, which the merge leaves in place */
  rider?: string;
  /** W-509: `land`: read once before the merge gate of an OPEN PR; a result stops there (a patron-owned head waiting for the Patron). */
  beforeMerge?(pr: Pr): StepResult | undefined;
  id: string;
  /** The head branch this call carries to the trunk: `opus/<id>` or `chore/done-<id>`. */
  head: string;
  /** The opus worktree (cwd of rebase and push). */
  wt: string;
  /** W-697: the pr rung admitted this head on its light gates: it is pushed only while master reads `mode: merge-queue` */
  lightOnly?: boolean;
  /** W-697: when this perform began (ms); a certify run created before it, less `QUEUE_SKEW_MS`, is an earlier attempt's */
  startMs?: number;
  /** source exclusions the SOURCE tree is hashed with (studio dir, .bisellium, source_excludes) */
  excludes: string[];
  pollMs: number;
  maxPolls: number;
  log(line: string): void;
  sleep(ms: number): Promise<void>;
}
const held = (reason: string, ...more: string[]): StepResult => ({ ok: false, lines: [`why: ${reason}`, ...more] });
/** A hold for tracked changes outside `allow`; undefined when the checkout is clean. */
export function dirtyHold(cwd: string, allow?: (path: string) => boolean): StepResult | undefined {
  const d = dirtyReport(cwd, allow);
  return d === undefined ? undefined : held(`refusing: ${d.reason}`, ...d.after);
}

// ---------------------------------------------------------------------------
// pr
// ---------------------------------------------------------------------------

const thrown = (e: unknown): string => clean(e instanceof Error ? e.message : String(e));
/** W-423: the absolute Git common directory of `repo`, the anchor of the `bisellium/` store: every write below it goes
 *  through the shared containment helper (`ensureRealDirectory`, `existingRealDirectory`, `requireRealDirectory`). */
function gitCommonDir(repo: string): { path: string } | { error: string } {
  const r = git(repo, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  const dir = r.stdout.trim();
  if (r.error !== undefined || r.status !== 0 || dir === "" || !isAbsolute(dir)) return { error: why(r) };
  return { path: dir };
}
/** `<git common dir>/bisellium/<parts…>` (W-199, W-369), as a name for a message; a write goes through the helper. */
function bisFile(repo: string, ...parts: string[]): { path: string } | { error: string } {
  const common = gitCommonDir(repo);
  return "error" in common ? common : { path: join(common.path, "bisellium", ...parts) };
}
/** W-199: the file whose presence binds a queue-mode PR head: `<git common dir>/bisellium/queue/<encodeURIComponent(branch)>`. */
const queueFile = (repo: string, branch: string): { path: string } | { error: string } => bisFile(repo, "queue", encodeURIComponent(branch));
/** W-199: `absent` only when `lstat` finds no entry; any entry is `bound`; any other failure is `error`. W-423: the
 *  directory is read through the shared containment helper, so a symlinked level of `bisellium/queue` is an `error`. */
function readBinding(repo: string, branch: string): { kind: "absent" | "bound"; path: string } | { kind: "error"; reason: string } {
  const common = gitCommonDir(repo);
  if ("error" in common) return { kind: "error", reason: common.error };
  try {
    const dir = existingRealDirectory(common.path, "bisellium", "queue");
    if (dir === undefined) return { kind: "absent", path: join(common.path, "bisellium", "queue", encodeURIComponent(branch)) };
    const path = join(dir, encodeURIComponent(branch));
    return { kind: lstatSync(path, { throwIfNoEntry: false }) === undefined ? "absent" : "bound", path };
  } catch (e) {
    return { kind: "error", reason: thrown(e) };
  }
}
/** W-199, W-423: writes the queue binding (`<oid>` and a newline) in `<git common dir>/bisellium/queue`, each level a real
 *  directory the shared containment helper makes or proves; a symlinked level refuses before anything is written. */
function writeBinding(repo: string, branch: string, oid: string): string | undefined {
  const common = gitCommonDir(repo);
  if ("error" in common) return common.error;
  try {
    writeFileSync(join(ensureRealDirectory(common.path, "bisellium", "queue"), encodeURIComponent(branch)), `${oid}\n`);
    return undefined;
  } catch (e) {
    return thrown(e);
  }
}
/** W-462: the head the queue binding was written for, read through the shared containment helper (a regular file of at
 *  most 4096 bytes, no symlinked level) and held to the one form `writeBinding` writes, one commit id and a newline:
 *  `absent`, `bound`, or why it cannot be read (unreadable, symlinked, over-bound or malformed). */
export function boundHead(repo: string, branch: string): { kind: "absent" } | { kind: "bound"; oid: string } | { kind: "error"; reason: string } {
  const read = readBinding(repo, branch);
  if (read.kind === "error") return read;
  if (read.kind === "absent") return { kind: "absent" };
  const common = gitCommonDir(repo);
  if ("error" in common) return { kind: "error", reason: common.error };
  const file = readContainedRegularFile(common.path, join("bisellium", "queue", encodeURIComponent(branch)), "bisellium", 4096);
  if ("error" in file) return { kind: "error", reason: clean(file.error) };
  const text = file.bytes.toString("utf8");
  const oid = text.endsWith("\n") ? text.slice(0, -1) : "";
  if (!wellFormedOid(oid)) return { kind: "error", reason: "it does not hold one commit id and a newline" };
  return { kind: "bound", oid };
}
/**
 * W-462: a queue-mode PR head pushed outside the pr rung (the Patron's leased push of a rewrite, at the local tip) is
 * screened as the pr rung screens a head it pushes (W-418: the notice, and the code owners' review request), and only
 * then bound for the queue, so a failure anywhere before the write leaves the old binding and `next` stays at rebind.
 * A master that no longer enforces the queue rebinds nothing (merge's direct-mode hold reads the binding). Pushes nothing.
 */
export function rebindPr(ctx: Ctx, pr: Pr): StepResult {
  const { repo, wt, id } = ctx;
  const branch = `opus/${id}`;
  const again = `bisellium next ${id} --perform --expect pr`;
  const head = readRef(wt, "HEAD");
  if (head.kind !== "tip" || head.oid !== pr.headRefOid) return held(`refusing: ${wt} is not at PR #${pr.number}'s head ${pr.headRefOid.slice(0, 12)}; nothing rebound`);
  const slug = repoSlug(repo);
  if (!slug.ok) return held(slug.reason);
  if (readMergeQueue(repo, slug.slug) !== "merge-queue") return held(`master does not enforce the merge queue now; nothing rebound or requested: rerun bisellium next ${id}`);
  const fetched = fetchTrunk(repo);
  if (!fetched.ok) return held(fetched.reason, ...(fetched.after ?? []));
  const notice = reviewNotice({ cwd: wt, slug: slug.slug, pr: pr.number, base: TRUNK_REF, head: "HEAD", resume: again });
  if (!notice.ok) return { ok: false, lines: notice.lines };
  const wrote = writeBinding(repo, branch, head.oid);
  if (wrote !== undefined) return held(`PR #${pr.number} was screened, but the queue binding could not be written (${wrote}); nothing is merged until it is: run ${again}`, ...notice.lines);
  return { ok: true, lines: [`rebound: PR #${pr.number} ${head.oid.slice(0, 12)}`, ...notice.lines] };
}
/** W-199, W-423: removes the binding `readBinding` found, its directory proved real again first (`requireRealDirectory`). */
function unbind(path: string): string | undefined {
  try {
    requireRealDirectory(dirname(path));
    unlinkSync(path);
    return undefined;
  } catch (e) {
    return thrown(e);
  }
}

export function openPr(ctx: Ctx, existing: Pr | undefined, title: string | undefined, bodyFile: string | undefined): StepResult {
  const { repo, wt, id } = ctx;
  const branch = `opus/${id}`;
  const onBranch = git(wt, ["symbolic-ref", "-q", "HEAD"]);
  if (onBranch.stdout.trim() !== `refs/heads/${branch}`) return held(`refusing: ${wt} is not on ${branch} (HEAD ${onBranch.stdout.trim() || "detached"}); pr opens only from the opus branch`);
  // "dirty" is tracked changes only (staged or unstaged); untracked files never block.
  const dirty = dirtyHold(wt);
  if (dirty !== undefined) return dirty;
  const fetched = fetchTrunk(repo);
  if (!fetched.ok) return held(fetched.reason, ...(fetched.after ?? []));
  // W-243: certify replays the head onto master commit by commit, so a merged-in master conflicts again in the queue (#489)
  const merges = git(wt, ["rev-list", "--merges", `${TRUNK_REF}..HEAD`]);
  if (merges.status !== 0) return held(`refusing: could not list ${branch}'s merge commits: ${why(merges)}`);
  const merge = merges.stdout.trim().split("\n")[0] ?? "";
  if (merge !== "") return held(`refusing: ${branch} carries merge commit ${merge.slice(0, 12)}; certify replays the branch onto master, so rebase it onto master instead (no merge commits), then run its gates (bisellium ci --opus) and review the rebased head`);
  const slug = repoSlug(repo);
  if (!slug.ok) return held(slug.reason);
  const mode = readMergeQueue(repo, slug.slug);
  // W-697: a head admitted on its light gates has had no full suite; only the merge queue's certify runs one before merge
  if (ctx.lightOnly === true && mode !== "merge-queue")
    return held(`${branch} goes to pr on its light gates only while master reads mode: merge-queue, and master now reads ${mode}; nothing was rebased, pushed or created: rerun bisellium next ${id}`);
  const result = (): StepResult => {
    let bound = "";
    if (mode === "merge-queue") {
      // the reviewed head is pushed as it is: no rebase, so the receipt and the review stay current on it
      const head = readRef(wt, "HEAD");
      if (head.kind !== "tip") return held(head.kind === "error" ? head.reason : "cannot read HEAD: absent");
      const file = queueFile(repo, branch);
      if ("error" in file) return held(`cannot write the queue binding: ${file.error}`);
      const wrote = writeBinding(repo, branch, head.oid);
      if (wrote !== undefined) return held(`cannot write the queue binding ${file.path}: ${wrote}`);
    } else {
      const read = readBinding(repo, branch);
      if (read.kind === "error") return held(`cannot read the queue binding: ${read.reason}`);
      if (read.kind === "bound") bound = read.path;
      const before = sourceTreeHash(wt, ctx.excludes, "HEAD");
      ctx.log("rebase onto the fetched trunk");
      const rebase = git(wt, ["-c", "submodule.recurse=false", "rebase", "-q", TRUNK_REF]);
      if (rebase.status !== 0) {
        const status = git(wt, ["status", "--short"]).stdout.trim().split("\n").slice(0, 10);
        git(wt, ["rebase", "--abort"]);
        return { ok: false, lines: ["state=CONFLICT", "why: rebase onto master conflicted; resolve on the branch, then re-run", ...status.map((l) => `conflict: ${clean(l)}`)] };
      }
      if (sourceTreeHash(wt, ctx.excludes, "HEAD") !== before)
        return held("the rebase changed the SOURCE tree; stopped before push and PR, the build gates must be re-run on the rebased tree");
    }
    ctx.log("push --force-with-lease");
    const push = git(wt, ["push", "-q", "--force-with-lease", "origin", branch]);
    if (push.status !== 0) return held(`push failed: ${why(push)}`);
    if (bound !== "") {
      const gone = unbind(bound);
      if (gone !== undefined) return held(`pushed, but the queue binding ${bound} could not be removed: ${gone}`);
    }
    let number = existing?.number;
    if (existing === undefined) {
      ctx.log("gh pr create");
      const created = sh("gh", ["pr", "create", "-R", slug.slug, "--base", "master", "--head", branch, "--title", title ?? "", "--body-file", bodyFile ?? ""], wt, GH_MAX_BYTES);
      const found = /\/pull\/([1-9][0-9]{0,14})\s*$/.exec(created.stdout.trim());
      if (created.status !== 0 || found === null) return held(`pr create failed: ${why(created)}`);
      number = Number(found[1]);
    }
    if (number === undefined) return held("no PR number");
    const short = (ref: string): string => git(wt, ["rev-parse", "--short", ref]).stdout.trim();
    // W-418: the pushed head's patron-owned paths, the notice for the Patron and the code owners' review request
    const notice = reviewNotice({ cwd: wt, slug: slug.slug, pr: number, base: TRUNK_REF, head: "HEAD", resume: number > 999_999_999 ? `bisellium next ${id} --perform --expect pr --title "<title>" --body-file <a file> (review-request takes a PR number of at most nine digits)` : `bisellium review-request ${number} --repo ${quoted(repo)}` });
    return { ok: notice.ok, lines: [`PR=${number} base=${short("master")} head=${short("HEAD")}`, ...notice.lines] };
  };
  const done = result();
  return { ok: done.ok, lines: [`mode: ${mode}`, ...done.lines] };
}

// ---------------------------------------------------------------------------
// merge
// ---------------------------------------------------------------------------

type Check = { name: string; bucket: string };
function readChecks(repo: string, pr: Pr): { ok: true; checks: Check[] } | { ok: false; reason: string } {
  const v = ghJson(repo, ["pr", "checks", String(pr.number), "-R", pr.repo, "--json", "name,bucket,state"]);
  if (!v.ok) return v;
  if (!Array.isArray(v.value) || v.value.length === 0) return { ok: false, reason: "gh pr checks returned no checks" };
  const checks: Check[] = [];
  for (const c of v.value) {
    if (!isObj(c) || typeof c["name"] !== "string" || typeof c["state"] !== "string" || typeof c["bucket"] !== "string" || !BUCKETS.has(c["bucket"])) return { ok: false, reason: "gh pr checks returned a check with a missing or unknown field" };
    checks.push({ name: c["name"], bucket: c["bucket"] });
  }
  return { ok: true, checks };
}

/** The tail shared by a freshly merged PR and an already-MERGED one: fetch the trunk, re-check containment. */
function landed(ctx: Ctx, pr: Pr, extra: string[]): StepResult {
  const fetched = fetchTrunk(ctx.repo, pr.mergeOid, ctx.own, ctx.rider);
  if (!fetched.ok) return { ok: false, lines: ["state=MERGED_NOT_FETCHED", `why: ${fetched.reason}`, ...(fetched.after ?? []), ...extra] };
  const tip = readRef(ctx.repo, `refs/heads/${ctx.head}`);
  if (tip.kind === "error") return held(tip.reason, ...extra);
  if (tip.kind === "tip") git(ctx.repo, ["fetch", "-q", "origin", `+refs/heads/${ctx.head}:refs/remotes/origin/${ctx.head}`]);
  const contained = trunkContainsMerge(ctx.repo, pr.mergeOid);
  if (!contained.ok) return { ok: false, lines: ["state=MERGED_NOT_FETCHED", `why: merge commit ${pr.mergeOid?.slice(0, 12) ?? "(unknown)"} is not in the local master after the fetch (${contained.reason})`, ...extra] };
  // the merged head must be resolvable here now that the opus ref was fetched; otherwise it can never be tied to the local branch
  if (settleMerged(ctx.repo, pr, tip).kind === "unverifiable") return held(`merged head ${pr.headRefOid.slice(0, 12)} is still not known locally after fetching refs/remotes/origin/${ctx.head}; nothing more is done, resolve it by hand`, ...extra);
  return { ok: true, lines: [`local master -> ${git(ctx.repo, ["rev-parse", "--short", TRUNK_REF]).stdout.trim()}`, "state=MERGED", ...extra] };
}

export async function mergeGate(ctx: Ctx, pr: Pr): Promise<StepResult> {
  if (pr.state === "MERGED") return landed(ctx, pr, []);
  if (pr.state !== "OPEN") return held(`PR #${pr.number} is ${pr.state}`);
  const mode = readMergeQueue(ctx.repo, pr.repo);
  if (mode === "direct") {
    // a head pushed for the queue (no rebase) is merged only through the queue
    if (readBinding(ctx.repo, ctx.head).kind !== "absent")
      return { ok: false, lines: [`mode: ${mode}`, `why: PR #${pr.number} was pushed for the merge queue without a rebase, and master no longer enforces the queue; rebase ${ctx.head} onto master, which changes the SOURCE tree and needs its gates (bisellium ci --opus) and review again`] };
  }
  if (mode === "merge-queue") {
    // W-462: the queue arms only the head the binding names; a head pushed outside the pr rung is rebound (and its review
    // requested again) first, and a binding that cannot be read is never taken for the PR head
    const bound = boundHead(ctx.repo, ctx.head);
    if (bound.kind === "error" || (bound.kind === "bound" && bound.oid !== pr.headRefOid))
      return { ok: false, lines: [`mode: ${mode}`, `why: ${bound.kind === "error" ? `the queue binding of ${ctx.head} cannot be read (${bound.reason})` : `the queue binding of ${ctx.head} names ${bound.oid.slice(0, 12)}, not PR #${pr.number}'s head ${pr.headRefOid.slice(0, 12)}`}; nothing was enqueued: rerun bisellium next ${ctx.id}`] };
  }
  const done = await gate(ctx, pr, mode);
  return { ok: done.ok, lines: [`mode: ${mode}`, ...done.lines] };
}

/** GHAS: any open alert, an API error or a non-array reply stops the merge. */
function ghasStop(repo: string, pr: Pr): StepResult | undefined {
  const alerts = ghJson(repo, ["api", `repos/${pr.repo}/code-scanning/alerts?state=open&per_page=100`]);
  if (!alerts.ok || !Array.isArray(alerts.value)) return { ok: false, lines: ["state=GHAS_STOP", `why: ${alerts.ok ? "the code-scanning reply was not an array" : alerts.reason}`] };
  if (alerts.value.length > 0) return { ok: false, lines: [`state=GHAS_STOP open_alerts=${alerts.value.length}`] };
  return undefined;
}

/**
 * W-523: arm the merge queue on a PR still waiting for its code owner, with the merge gate's own call, so the owner's approval
 * alone sends it in. It does not wait on checks: GitHub holds an armed PR out until its required checks and its code owner's
 * review are met (`next`'s gate armed 37 such PRs between 2026-10-25 and 2026-11-05, up to 149 minutes before the approval).
 */
export function armQueue(repo: string, pr: Pr): { armed: boolean; lines: string[] } {
  const not = (reason: string, ...lines: string[]): { armed: boolean; lines: string[] } => ({ armed: false, lines: [...lines, `queue: not armed; ${reason}`] });
  if (readMergeQueue(repo, pr.repo) !== "merge-queue") return not("master's merge queue did not read as on, so the merge is requested on a rerun after approval");
  const first = readView(repo, pr);
  if (!first.ok) return not(first.reason);
  if (first.view.headRefOid !== pr.headRefOid) return not(`PR #${pr.number}'s head moved under the read`);
  if (first.view.mss === "DIRTY") return not(`PR #${pr.number} conflicts with master`, "state=CONFLICT");
  const stopped = ghasStop(repo, pr);
  if (stopped !== undefined) return not("code scanning stopped it", ...stopped.lines);
  const merge = sh("gh", ["pr", "merge", String(pr.number), "-R", pr.repo, "--squash", "--auto", "--match-head-commit", pr.headRefOid], repo);
  if (merge.status !== 0) return not(`gh pr merge --squash --auto failed: ${why(merge)}`);
  return { armed: true, lines: [`queue: armed; PR #${pr.number} enters the merge queue on its code owner's approval, with no rerun`] };
}

/** W-697: GitHub's clock (a run's `createdAt`) against this host's: a run created this long before the perform began still counts. */
export const QUEUE_SKEW_MS = 120_000;
const CERTIFY_LOG_MAX = 16 * 1024 * 1024;
const CERTIFY_TAIL = 40;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/;
export type QueueFailure = { failed: false } | { failed: true; run: number; createdAt: string; log: string | { unavailable: string }; lines: string[] } | { error: string };

/**
 * W-697: whether the merge queue's certify failed for PR `pr` in this attempt: the newest completed ci.yml merge_group run
 * whose head branch is `gh-readonly-queue/master/pr-<pr>-<40 hex>` (the 40 hex is the queue's base, not the PR head) and
 * which was created at or after `sinceMs`, when it ended `failure`. Its `certify-<run>` artifact's one `certify.log` is kept
 * under `.bisellium/certify/<opus>-queue-<run>/`; a log that cannot be kept is `unavailable`, never a reason to re-arm. An
 * unreadable run list is an error, and so is a list with any entry whose requested field is absent, wrongly typed or, for
 * `status` and `conclusion`, outside GitHub's value sets (`malformedRun`), whichever PR it names: an entry is never
 * skipped for its shape.
 */
export function readQueueFailure(repo: string, slug: string, opus: string, pr: number, sinceMs: number): QueueFailure {
  const v = ghJson(repo, ["run", "list", "-R", slug, "--workflow", "ci.yml", "--event", "merge_group", "--limit", "20", "--json", "databaseId,headBranch,status,conclusion,createdAt"]);
  if (!v.ok) return { error: v.reason };
  if (!Array.isArray(v.value)) return { error: "gh run list did not return an array" };
  for (const [i, r] of (v.value as unknown[]).entries()) {
    const bad = malformedRun(r);
    if (bad !== undefined) return { error: `gh run list returned a malformed run at index ${i}: ${bad}` };
  }
  const branch = new RegExp(`^gh-readonly-queue/master/pr-${pr}-[0-9a-f]{40}$`);
  const runs = (v.value as unknown[])
    .filter((r): r is Json => isObj(r) && typeof r["headBranch"] === "string" && branch.test(r["headBranch"]) && r["status"] === "completed")
    .filter((r) => typeof r["createdAt"] === "string" && ISO_UTC.test(r["createdAt"]) && (instant(r["createdAt"])?.getTime() ?? -Infinity) >= sinceMs)
    .filter((r) => typeof r["databaseId"] === "number" && Number.isSafeInteger(r["databaseId"]) && r["databaseId"] > 0)
    .sort((a, b) => instant(b["createdAt"])!.getTime() - instant(a["createdAt"])!.getTime());
  const newest = runs[0];
  if (newest === undefined || newest["conclusion"] !== "failure") return { failed: false };
  const run = newest["databaseId"] as number;
  const kept = keepCertifyLog(repo, slug, opus, run);
  return { failed: true, run, createdAt: newest["createdAt"] as string, ...kept };
}

/**
 * W-697: a workflow run's `status` and `conclusion` values as `gh run list --json` prints them (cli/cli
 * pkg/cmd/run/shared/shared.go, `Status` and `Conclusion`). gh decodes the API's null conclusion of a run not yet
 * completed into the empty string, so `""` is a conclusion only while the status is not `completed`.
 */
const RUN_STATUSES: ReadonlySet<string> = new Set(["queued", "completed", "in_progress", "requested", "waiting", "pending"]);
const RUN_CONCLUSIONS: ReadonlySet<string> = new Set(["action_required", "cancelled", "failure", "neutral", "skipped", "stale", "startup_failure", "success", "timed_out"]);

/** W-697: why a `gh run list` entry is malformed (a requested field absent, wrongly typed or outside its value set), or undefined when it is well formed. */
function malformedRun(r: unknown): string | undefined {
  if (!isObj(r)) return "an entry that is not an object";
  const id = r["databaseId"];
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0) return "databaseId is not a positive safe integer";
  for (const key of ["headBranch", "status", "conclusion"]) if (typeof r[key] !== "string") return `${key} is not a string`;
  const status = r["status"] as string;
  const conclusion = r["conclusion"] as string;
  if (!RUN_STATUSES.has(status)) return `status ${JSON.stringify(status.slice(0, 40))} is not a GitHub run status`;
  if (conclusion !== "" && !RUN_CONCLUSIONS.has(conclusion)) return `conclusion ${JSON.stringify(conclusion.slice(0, 40))} is not a GitHub run conclusion`;
  if (status === "completed" && conclusion === "") return "conclusion is empty on a completed run";
  const at = r["createdAt"];
  if (typeof at !== "string" || !ISO_UTC.test(at) || instant(at) === undefined) return "createdAt is not an ISO UTC time";
  return undefined;
}

/** W-697: downloads run `run`'s `certify-<run>` artifact into a fresh temporary directory and keeps its one regular
 *  `certify.log` under `.bisellium/certify/<opus>-queue-<run>/` (`ensureRealDirectory`), with its `certify: ` lines and last lines. */
function keepCertifyLog(repo: string, slug: string, opus: string, run: number): { log: string | { unavailable: string }; lines: string[] } {
  const none = (why: string): { log: { unavailable: string }; lines: string[] } => ({ log: { unavailable: why }, lines: [] });
  let tmp: string;
  try {
    tmp = mkdtempSync(join(tmpdir(), "bisellium-certify-"));
  } catch (e) {
    return none(`no temporary directory: ${thrown(e)}`);
  }
  try {
    const got = sh("gh", ["run", "download", String(run), "-R", slug, "-n", `certify-${run}`, "-D", tmp], repo);
    if (got.status !== 0) return none(`gh run download exited ${got.status}: ${firstLine(got.stderr)}`);
    const files: string[] = [];
    const walk = (rel: string): string | undefined => {
      for (const e of readdirSync(join(tmp, rel), { withFileTypes: true })) {
        const p = rel === "" ? e.name : `${rel}/${e.name}`;
        if (e.isDirectory()) {
          const inner = walk(p);
          if (inner !== undefined) return inner;
        } else if (e.isFile()) files.push(p);
        else return `the artifact holds ${clean(p)}, which is not a regular file`;
      }
      return undefined;
    };
    const bad = walk("");
    if (bad !== undefined) return none(bad);
    const logs = files.filter((p) => basename(p) === "certify.log");
    if (logs.length !== 1) return none(`the artifact holds ${logs.length} certify.log files`);
    const read = readContainedRegularFile(tmp, logs[0]!, logs[0]!.includes("/") ? logs[0]!.split("/")[0]! : "", CERTIFY_LOG_MAX);
    if ("error" in read) return none(`certify.log cannot be read: ${read.error}`);
    const text = read.bytes.toString("utf8");
    const rel = `.bisellium/certify/${opus}-queue-${run}/certify.log`;
    // O_NOFOLLOW: a symlink planted at the log's name is refused at the open; a non-regular existing leaf is refused after it
    const fd = openSync(join(ensureRealDirectory(repo, ".bisellium", "certify", `${opus}-queue-${run}`), "certify.log"), constants.O_WRONLY | constants.O_CREAT | constants.O_TRUNC | constants.O_NOFOLLOW, 0o644);
    try {
      if (!fstatSync(fd).isFile()) return none("the kept certify.log destination is not a regular file");
      writeFileSync(fd, text);
    } finally {
      closeSync(fd);
    }
    const all = text.split("\n");
    if (all[all.length - 1] === "") all.pop();
    const tail = all.slice(-CERTIFY_TAIL);
    const lines = [...all.slice(0, all.length - tail.length).filter((l) => l.startsWith("certify: ")), ...tail].map((l) => clean(l));
    return { log: rel, lines };
  } catch (e) {
    return none(thrown(e));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

async function gate(ctx: Ctx, pr: Pr, mode: "merge-queue" | "direct"): Promise<StepResult> {
  const { repo } = ctx;
  const since = (ctx.startMs ?? Date.now()) - QUEUE_SKEW_MS;
  const queued = mode === "merge-queue";
  const conflict = (): StepResult => ({ ok: false, lines: ["state=CONFLICT", `why: PR #${pr.number} conflicts with master; rebase ${ctx.head} and resolve it there: that changes the SOURCE tree and needs its gates (bisellium ci --opus) and review again`] });
  const n = String(pr.number);
  let pinned = pr.headRefOid;
  let rearmed = false;
  const headMoved = (now: string): StepResult => ({ ok: false, lines: [`state=HEAD_MOVED pinned=${pinned.slice(0, 12)} now=${now.slice(0, 12)}`] });
  /** A head other than the reviewed pin is adopted only if it descends from the pin (fetched first); anything unprovable is not. */
  const descends = (head: string): boolean => {
    if (head === pinned) return true;
    git(repo, ["fetch", "-q", "origin", `+refs/heads/${ctx.head}:refs/remotes/origin/${ctx.head}`]);
    return git(repo, ["merge-base", "--is-ancestor", pinned, head]).status === 0;
  };
  const sameIdentity = (v: Pr): boolean => v.number === pr.number && v.headRefName === pr.headRefName && v.baseRefName === pr.baseRefName;
  /**
   * W-384: a merge call that failed (arming auto-merge, or disabling or re-enabling it in the W-347 re-arm) is followed, one poll
   * interval later, by one fresh `pr view`. Only a PR that now reads MERGED, under the same identity and on its pinned head, is
   * landed, and `landed` then fetches its merge commit and checks it is in master. Any other read, or a read that fails, keeps the
   * call's own failure. The call's error text is never parsed.
   */
  const mergedAfter = async (call: string, r: Run, failed: StepResult): Promise<StepResult> => {
    await ctx.sleep(ctx.pollMs);
    const again = readView(repo, pr);
    if (!again.ok || !sameIdentity(again.view) || again.view.state !== "MERGED" || again.view.headRefOid !== pinned) return failed;
    return landed(ctx, again.view, [`merge: ${call} failed (${why(r)}); PR #${pr.number} reads MERGED at its pinned head ${pinned.slice(0, 12)}`]);
  };

  // A PR that falls behind while its checks run stalls forever (PRs 139, 147): update it first.
  const first = readView(repo, pr);
  if (!first.ok) return held(first.reason);
  if (queued && first.view.mss === "DIRTY") return conflict();
  // in queue mode a BEHIND PR is never updated: the queue tests it merged with the latest master
  if (!queued && first.view.mss === "BEHIND") {
    if (!sameIdentity(first.view)) return held(`PR #${pr.number} changed identity under the read`);
    if (first.view.headRefOid !== pinned) return headMoved(first.view.headRefOid);
    ctx.log("update-branch (BEHIND)");
    if (sh("gh", ["pr", "update-branch", n, "-R", pr.repo], repo).status !== 0) return held("gh pr update-branch failed");
    await ctx.sleep(ctx.pollMs);
    const again = readView(repo, pr);
    if (!again.ok) return held(again.reason);
    if (!sameIdentity(again.view)) return held(`PR #${pr.number} changed identity after update-branch`);
    if (!descends(again.view.headRefOid)) return headMoved(again.view.headRefOid);
    pinned = again.view.headRefOid;
  }

  // checks: only `pass` counts toward MIN_CHECKS; a failing check stops, pending waits
  let green = false;
  let seen = { pass: 0, pending: 0, fail: 0, total: 0 };
  for (let poll = 1; poll <= ctx.maxPolls && !green; poll++) {
    const c = readChecks(repo, pr);
    if (!c.ok) return held(c.reason);
    seen = { pass: 0, pending: 0, fail: 0, total: c.checks.length };
    for (const k of c.checks) if (k.bucket === "pass" || k.bucket === "pending" || k.bucket === "fail") seen[k.bucket]++;
    ctx.log(`checks poll ${poll}: pass=${seen.pass} pending=${seen.pending} fail=${seen.fail} total=${seen.total}`);
    if (seen.fail > 0) return { ok: false, lines: ["FAILING CHECKS:", ...c.checks.filter((k) => k.bucket === "fail").map((k) => `  ${clean(k.name)}`), "state=CHECKS_FAILED"] };
    if (seen.pending === 0 && seen.pass >= MIN_CHECKS) green = true;
    else if (poll < ctx.maxPolls) await ctx.sleep(ctx.pollMs);
  }
  if (!green) return { ok: false, lines: [`state=WAITING total=${seen.total} pass=${seen.pass} pending=${seen.pending} failing=${seen.fail}`] };

  const stopped = ghasStop(repo, pr);
  if (stopped !== undefined) return stopped;

  // the setup is read again just before the one call that depends on it; any change holds with nothing enqueued
  if (queued && readMergeQueue(repo, pr.repo) !== "merge-queue") return held("master's merge-queue setup changed while the merge step ran; nothing was enqueued");
  // --auto lets the merge queue serialise PRs that leapfrog each other's update-branch.
  ctx.log("gh pr merge --squash --auto");
  const merge = sh("gh", ["pr", "merge", n, "-R", pr.repo, "--squash", "--auto", "--match-head-commit", pinned], repo);
  if (merge.status !== 0) return mergedAfter("gh pr merge --squash --auto", merge, { ok: false, lines: ["state=MERGE_FAILED", `why: ${why(merge)}`] });

  let moved = false;
  for (let poll = 1; poll <= ctx.maxPolls; poll++) {
    const r = readView(repo, pr);
    if (!r.ok) return held(`${r.reason} (after the merge was requested)`);
    const v = r.view;
    if (!sameIdentity(v)) return held(`PR #${pr.number} changed identity after the merge was requested`);
    if (v.state === "MERGED") return landed(ctx, v, []);
    if (v.state === "CLOSED") return { ok: false, lines: ["state=QUEUE_REJECTED"] };
    if (moved) {
      if (!descends(v.headRefOid)) return headMoved(v.headRefOid);
      pinned = v.headRefOid;
      moved = false;
    } else if (v.headRefOid !== pinned) return headMoved(v.headRefOid);
    if (queued) {
      if (v.mss === "DIRTY") return conflict();
      if (v.mss === "CLEAN" && !rearmed) {
        const membership = readQueueMembership(repo, v);
        if (!membership.ok) return held(`${membership.reason} (queue membership unreadable after the merge was requested; auto-merge was not re-armed)`);
        if (!membership.queued) {
          // W-697: a certify run of this PR that failed in this attempt stops the merge before the W-347 re-arm can requeue it
          const failure = readQueueFailure(repo, pr.repo, ctx.id, pr.number, since);
          if ("error" in failure) return held(`${failure.error} (the merge queue's runs are unreadable after the merge was requested; auto-merge was not re-armed)`);
          if (failure.failed)
            return {
              ok: false,
              lines: [
                `state=QUEUE_FAILED run=${failure.run}`,
                `run: ${failure.run} failure, created ${failure.createdAt}; PR #${pr.number} left the merge queue and auto-merge was not re-armed`,
                typeof failure.log === "string" ? `log: ${failure.log}` : `log: unavailable (${failure.log.unavailable})`,
                ...failure.lines.map((l) => `certify-log: ${l}`),
                "route: read the log first; a code red is a builder's fix (the light gates, a delta review, then pr); an environment failure is a merge rerun, which enqueues this head again on purpose (W-697)",
              ],
            };
          // W-347: GitHub can leave an approved, green PR outside the queue with auto-merge still enabled.
          // Disable then enable once, the same recovery as the operator runbook; the enabling call keeps the head pin.
          ctx.log("re-arm auto-merge (CLEAN, not in merge queue)");
          const disabled = sh("gh", ["pr", "merge", n, "-R", pr.repo, "--disable-auto"], repo);
          if (disabled.status !== 0) return mergedAfter("gh pr merge --disable-auto", disabled, { ok: false, lines: ["state=MERGE_FAILED", `why: disabling auto-merge before re-arming it failed: ${why(disabled)}`] });
          const enabled = sh("gh", ["pr", "merge", n, "-R", pr.repo, "--squash", "--auto", "--match-head-commit", pinned], repo);
          if (enabled.status !== 0) return mergedAfter("gh pr merge --squash --auto (re-enabling)", enabled, { ok: false, lines: ["state=MERGE_FAILED", `why: re-enabling auto-merge failed: ${why(enabled)}`] });
          rearmed = true;
        }
      }
    } else if (v.mss === "BEHIND") {
      ctx.log("update-branch (BEHIND while queued)");
      if (sh("gh", ["pr", "update-branch", n, "-R", pr.repo], repo).status === 0) moved = true;
    } else if (v.mss === "CLEAN") {
      // Auto-merge does not always fire once a PR is green (PRs 139, 147, 149). BLOCKED is never merged directly.
      const c = readChecks(repo, pr);
      if (c.ok && c.checks.every((k) => k.bucket === "pass")) {
        ctx.log("direct merge requested (CLEAN, every check pass)");
        sh("gh", ["pr", "merge", n, "-R", pr.repo, "--squash", "--match-head-commit", pinned], repo);
      }
    }
    ctx.log(`queue poll ${poll}: ${v.state} ${v.mss}`);
    await ctx.sleep(ctx.pollMs);
  }
  return { ok: false, lines: ["state=QUEUE_TIMEOUT"] };
}

// ---------------------------------------------------------------------------
// landing — a record-only head (`chore/done-<id>`) carried to the trunk by the same gates as an opus
// ---------------------------------------------------------------------------

/**
 * Push the head (`--force-with-lease`, never `-u`), reuse its OPEN PR or create one titled with the head commit's subject,
 * run `mergeGate`'s rules, and once MERGED and the trunk fast-forwarded delete the head locally and on origin (leased to the PR head).
 * An already MERGED PR skips the push and the create and goes straight to the trunk fetch and the deletion.
 */
export async function landHead(ctx: Ctx): Promise<StepResult> {
  const { repo, head } = ctx;
  let read = identifyPr(repo, head);
  if (read.kind === "held") return held(read.reason);
  if (!(read.kind === "pr" && read.pr.state === "MERGED")) {
    ctx.log(`push --force-with-lease ${head}`);
    const push = git(repo, ["push", "-q", "--force-with-lease", "origin", head]);
    if (push.status !== 0) return held(`push failed: ${why(push)}`);
    if (read.kind === "none") {
      const slug = repoSlug(repo);
      if (!slug.ok) return held(slug.reason);
      const title = git(repo, ["log", "-1", "--format=%s", `refs/heads/${head}`]).stdout.trim();
      const body = git(repo, ["log", "-1", "--format=%b", `refs/heads/${head}`]).stdout.trim();
      ctx.log("gh pr create");
      const created = sh("gh", ["pr", "create", "-R", slug.slug, "--base", "master", "--head", head, "--title", title, "--body", body], repo, GH_MAX_BYTES);
      if (created.status !== 0 || !/\/pull\/[1-9][0-9]*\s*$/.test(created.stdout.trim())) return held(`pr create failed: ${why(created)}`);
    }
    // the PR head moves with the push: pin the merge to what is there now
    read = identifyPr(repo, head);
    if (read.kind === "held") return held(read.reason);
  }
  if (read.kind !== "pr") return held(`no PR for ${head} after the push`);
  const paused = read.pr.state === "OPEN" ? ctx.beforeMerge?.(read.pr) : undefined;
  if (paused !== undefined) return paused;
  const merged = await mergeGate(ctx, read.pr);
  if (!merged.ok) return merged;
  const dropped = cleanup(ctx);
  return { ok: dropped.ok, lines: [...merged.lines, ...dropped.lines] };
}

// ---------------------------------------------------------------------------
// cleanup — only from a re-read MERGED + fetched; idempotent; each deletion re-reads first
// ---------------------------------------------------------------------------

export function cleanup(ctx: Ctx): StepResult {
  const { repo, id } = ctx;
  const branch = ctx.head;
  const ref = `refs/heads/${branch}`;
  const out: string[] = [];
  const stop = (label: string, reason: string): StepResult => {
    out.push(`${label}: held (${reason})`);
    return { ok: false, lines: [...out, `why: ${reason}`] };
  };
  /** A fresh MERGED read, contained in trunk, and tied to the local tip; the PR 127 guard. */
  const reread = (): { ok: true; pr: Pr } | { ok: false; reason: string } => {
    const read = identifyPr(repo, branch);
    if (read.kind === "held") return { ok: false, reason: read.reason };
    if (read.kind === "none" || read.pr.state !== "MERGED") return { ok: false, reason: `no MERGED PR for ${branch} (PR ${read.kind === "pr" ? `#${read.pr.number} is ${read.pr.state}` : "absent"})` };
    const s = settleMerged(repo, read.pr, readRef(repo, ref));
    return s.kind === "settled" ? { ok: true, pr: read.pr } : { ok: false, reason: s.reason };
  };
  const fetched = git(repo, ["fetch", "-q", "--prune", "origin"]);
  if (fetched.status !== 0) return held(`git fetch --prune origin failed: ${why(fetched)}`);

  // (1) the worktree (only an opus branch has one)
  let pr = reread();
  if (!pr.ok) return stop("worktree", pr.reason);
  const { dir, entry, listed } = opusWorktree(repo, id);
  const probe = lstatRead(dir);
  const dirExists = probe.kind === "present";
  if (branch !== `opus/${id}`) out.push("worktree: skipped (not an opus branch)");
  // W-227: nothing is mutated on a listing or a stat that failed: an absent entry or folder is not known to be absent
  else if (!listed) return stop("worktree", `git worktree list failed, so ${dir} is not known to be unregistered; left untouched`);
  else if (probe.kind === "error") return stop("worktree", `${dir} cannot be read (${probe.reason}); left untouched`);
  else if (entry === undefined) {
    // W-227: an empty folder git does not list, directly under .worktrees/, is a leftover (a sandbox remakes it as a mount point)
    const left = dirExists ? clearLeftover(repo, id, dir) : { ok: true as const, line: "skipped (absent)" };
    if (!left.ok) return stop("worktree", `${dir} exists but is not the registered worktree for ${branch}; ${left.reason}; left untouched`);
    out.push(`worktree: ${left.line}`);
  } else if (entry.branch !== ref && !(entry.prunable && !dirExists)) {
    return stop("worktree", `${dir} is registered for ${entry.branch ?? "no branch"}, not ${branch}; left untouched`);
  } else if (!dirExists) {
    // an entry whose directory was deleted by hand: prune it (never --force), then carry on
    if (!entry.prunable) return stop("worktree", `${dir} is registered but its directory is missing and git does not mark it prunable`);
    const pruned = git(repo, ["worktree", "prune"]);
    if (pruned.status !== 0) return stop("worktree", `git worktree prune failed: ${why(pruned)}`);
    out.push("worktree: ran (pruned the entry whose directory was missing)");
  } else {
    const inside = relative(dir, resolve(process.cwd()));
    if (lstatSync(dir).isSymbolicLink()) return stop("worktree", `${dir} is a symlink; left untouched`);
    if (inside === "" || (!inside.startsWith("..") && !isAbsolute(inside))) return stop("worktree", `the current directory is inside ${dir}`);
    // W-669: the admin directory is read before the removal deletes the `.git` file that names it
    const admin = adminDirOf(repo, dir);
    const removed = git(repo, ["worktree", "remove", "--", dir]);
    if (removed.status === 0) out.push("worktree: ran");
    else {
      const kept = heldAdmin(repo, id, admin);
      if (kept === undefined) return stop("worktree", `git worktree remove refused (no --force): ${why(removed)}`);
      out.push(`worktree: ran (the checkout is removed; its admin directory ${kept} is held (${why(removed)}), as a sandbox's read-only mounts hold it; git no longer lists it, so the branch steps go on)`);
      out.push(pruneSync(repo, kept));
    }
  }

  // (2) the local branch: compare-and-swap on the tip, only if the merged PR has it
  pr = reread();
  if (!pr.ok) return stop("local branch", pr.reason);
  const read = readRef(repo, ref);
  if (read.kind === "error") return stop("local branch", read.reason);
  const tip = read.kind === "tip" ? read.oid : undefined;
  if (tip === undefined) out.push("local branch: skipped (absent)");
  else {
    const elsewhere = listWorktrees(repo)?.find((e) => e.branch === ref);
    if (elsewhere !== undefined) return stop("local branch", `${branch} is still checked out at ${elsewhere.path}`);
    if (tip !== pr.pr.headRefOid && git(repo, ["merge-base", "--is-ancestor", tip, pr.pr.headRefOid]).status !== 0)
      return stop("local branch", `${branch} (${tip.slice(0, 12)}) has a local commit the merged PR lacks`);
    const deleted = git(repo, ["update-ref", "-d", ref, tip]);
    if (deleted.status !== 0) return stop("local branch", `update-ref -d failed: ${why(deleted)}`);
    out.push("local branch: ran");
  }

  // (3) the remote branch, leased on the merged head
  pr = reread();
  if (!pr.ok) return stop("remote branch", pr.reason);
  const remote = git(repo, ["for-each-ref", "--format=%(objectname)", `refs/remotes/origin/${branch}`]).stdout.trim();
  if (remote === "") out.push("remote branch: skipped (absent)");
  else {
    const pushed = git(repo, ["push", "-q", "origin", `--force-with-lease=${ref}:${pr.pr.headRefOid}`, "--delete", ref]);
    if (pushed.status !== 0) return stop("remote branch", `leased delete refused: ${why(pushed)}`);
    out.push("remote branch: ran");
  }
  return { ok: true, lines: out };
}

/** W-227: the rmdir refusals that leave an empty leftover in place and let cleanup go on to the branch steps. */
const LEFTOVER_KEPT = new Set(["EBUSY", "EROFS", "EACCES", "EPERM"]);
/** W-227: the most entries `stubsOnly` reads before it gives up (and cleanup holds). */
const STUB_WALK_MAX = 256;

/** W-227: the number of entries under `dir` when every one, read without following a symlink, is a folder or a zero-byte
 *  regular file, at most `STUB_WALK_MAX` of them: the empty mount points a sandbox makes for its deny paths (`.git`,
 *  `.mcp.json`, `.claude/settings.json`, …). Undefined for anything else (a byte of content, a symlink, a fifo, an unreadable
 *  folder, too many entries). It reads only. */
function stubsOnly(dir: string): number | undefined {
  let n = 0;
  const todo = [dir];
  for (let d = todo.pop(); d !== undefined; d = todo.pop()) {
    let names: string[];
    try {
      names = readdirSync(d);
    } catch {
      return undefined;
    }
    for (const name of names) {
      if (++n > STUB_WALK_MAX) return undefined;
      let st: Stats | undefined;
      try {
        st = lstatSync(join(d, name));
      } catch {
        return undefined;
      }
      if (st.isDirectory()) todo.push(join(d, name));
      else if (!(st.isFile() && st.size === 0)) return undefined;
    }
  }
  return n;
}

/**
 * W-227: an unregistered `<repo>/.worktrees/<id>` that cleanup may clear: `.worktrees` a real directory in the real repository
 * and `<id>` a real directory directly in it (`existingRealDirectory`: no symlink at either level, one plain name), holding
 * nothing; it is removed by one non-recursive `rmdir`. One that rmdir cannot remove (`LEFTOVER_KEPT`) and one holding only a
 * sandbox's empty mount points (`stubsOnly`) are left untouched and named; anything else is the reason to hold.
 */
function clearLeftover(repo: string, id: string, dir: string): { ok: true; line: string } | { ok: false; reason: string } {
  let real: string | undefined;
  try {
    real = existingRealDirectory(repo, ".worktrees", id);
  } catch (e) {
    return { ok: false, reason: `it is not a real folder directly under the repository's .worktrees/ (${thrown(e)})` };
  }
  if (real === undefined) return { ok: true, line: "skipped (absent)" };
  if (real !== dir) return { ok: false, reason: `it is not directly under the repository's .worktrees/ (${real})` };
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch (e) {
    return { ok: false, reason: `it cannot be listed (${thrown(e)})` };
  }
  if (names.length > 0) {
    // the mount points a sandbox makes for its deny paths while another of its commands runs: left, never removed
    const stubs = stubsOnly(dir);
    if (stubs === undefined) return { ok: false, reason: `it is not empty (${names.length} ${names.length === 1 ? "entry" : "entries"})` };
    return { ok: true, line: `skipped (leftover ${dir} holds only empty files and folders (${stubs}), as the mount points a sandbox makes do; git does not list it and it holds nothing, so it is left untouched; it goes when the session whose sandbox holds it ends, or the Patron runs: find ${quoted(dir)} -depth -empty -delete)` };
  }
  try {
    rmdirSync(dir);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code ?? "an error";
    if (code === "ENOENT") return { ok: true, line: "skipped (absent)" };
    // a mount point the sandbox keeps (EBUSY, EROFS) or a folder this process may not remove (EACCES, EPERM): it is empty and
    // git does not list it, so leaving it loses nothing; the branch steps still run, and next's residue check does not read it
    if (LEFTOVER_KEPT.has(code))
      return { ok: true, line: `skipped (empty leftover ${dir}: rmdir refused (${code}); git does not list it and it holds nothing, so it is left; it goes when the session whose sandbox holds it ends, or the Patron runs: rmdir ${quoted(dir)})` };
    return { ok: false, reason: `rmdir refused (${code})` };
  }
  return { ok: true, line: `ran (removed the empty leftover ${dir}, which git does not list)` };
}

/** W-669: the worktree admin folder name git makes (the checkout's basename, a number appended on a clash). */
const ADMIN_NAME = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/;
/** W-669: the bytes of a `.git` file read: git writes one `gitdir: <path>` line. */
const GITFILE_MAX = 4096;

/**
 * W-669: the admin directory a linked worktree's `.git` file names (`gitdir: <path>`, a relative path read against the
 * checkout), when it is one plainly named folder directly under the common directory's `worktrees/`. Undefined for
 * anything else (no such file, a symlink, a longer file, another line, a path elsewhere): cleanup then holds on a failed
 * removal as before. It reads only.
 */
function adminDirOf(repo: string, dir: string): string | undefined {
  const common = gitCommonDir(repo);
  if ("error" in common) return undefined;
  const read = readContainedRegularFile(dir, ".git", "", GITFILE_MAX);
  if ("error" in read) return undefined;
  const m = /^gitdir: ([^\n]+)\n?$/.exec(read.bytes.toString("utf8"));
  if (m === null) return undefined;
  const path = resolve(dir, m[1]!);
  let worktrees: string;
  try {
    worktrees = realpathSync(join(common.path, "worktrees"));
  } catch {
    return undefined;
  }
  const name = basename(path);
  return ADMIN_NAME.test(name) && resolve(path, "..") === worktrees ? join(worktrees, name) : undefined;
}

/**
 * W-669: after a failed `git worktree remove`, the admin directory it could not delete, when the failure is the one a
 * sandbox's read-only mounts cause (gaps 60, 80): `.worktrees/<id>` is truly absent, git's listing succeeds and lists no
 * worktree there, and the admin directory read before the removal is still a real folder. Undefined for every other
 * failure (the checkout or its entry kept, a listing or a stat that failed), which holds as before. It reads only.
 */
function heldAdmin(repo: string, id: string, admin: string | undefined): string | undefined {
  if (admin === undefined) return undefined;
  const { dir, entry, listed } = opusWorktree(repo, id);
  if (!listed || entry !== undefined || lstatRead(dir).kind !== "absent") return undefined;
  try {
    return lstatSync(admin).isDirectory() ? admin : undefined;
  } catch {
    return undefined;
  }
}

/** W-227: a path read three ways: present, truly absent (ENOENT), or unreadable (never "absent"). */
function lstatRead(path: string): { kind: "present" } | { kind: "absent" } | { kind: "error"; reason: string } {
  try {
    lstatSync(path);
    return { kind: "present" };
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "ENOENT" ? { kind: "absent" } : { kind: "error", reason: thrown(e) };
  }
}
