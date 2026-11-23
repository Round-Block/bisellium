/**
 * packages/cli/src/branch.ts — W-026: per-opus branching.
 * Create opus/<id> branches from HEAD, merge back to master when done.
 *
 * mergeOpusBranch never trusts the current checkout for "where is master":
 * builders normally run `bisellium merge` from a worktree sitting on
 * opus/<id> itself, and an operator can just as easily be on some third
 * branch. Every decision (divergence, conflict, fast-forward) is made
 * against the trunk branch by name (see resolveTrunk), and the trunk ref is
 * advanced without touching the working tree when the trunk isn't what's
 * checked out (see the `git fetch . <src>:<dst>` branch below).
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { parseFrontMatter, readFront, readManifest, type Manifest } from "@bisellium/adapter-native";
import { claimPending, releaseClaim, requireTicket } from "@bisellium/commands/ticket.js";
import { opusBranchName, openStudio } from "@bisellium/commands/writes.js";
import { sourceTreeHash } from "@bisellium/shim";
import { parse as parseYaml } from "yaml";
import { editOpusFrontMatter } from "@bisellium/commands/frontmatter.js";
import { readContainedRegularFile } from "@bisellium/commands/opus-model.js";

// One definition of the branch name lives in @bisellium/commands/writes.js
// (W-033: the guard `recordOwnerRefusal` and this module must never spell
// the prefix differently, or the guard would never fire) — re-exported here
// so every existing "./branch.js" import (main.ts, branch.test.ts) keeps
// working unchanged.
export { opusBranchName };

interface BranchResult {
  ok: boolean;
  error?: string;
  /** Non-fatal information the CLI should still print — e.g. that a rebase
   *  rewrote the opus's tree (D-015 B1: `check`'s `probatio.certifies.stale`
   *  is scoped to ACTIVE opera and never fires for a `done` opus merge
   *  accepts, so this is advisory, not a claim that `check` will report
   *  anything) or that a PR still has to carry the change (D-015 leaves PR
   *  creation to W-028). */
  note?: string;
  /** The trunk branch name actually touched (see `resolveTrunk`) — never
   *  assumed to be "master" (the W-026 adjacent bug: a repo whose trunk is
   *  `main` merged into `main` but reported "master"). */
  trunk?: string;
  /** True once the change actually reached the trunk locally; every `ok`
   *  result carries it (`integration.pr.required` is refused before any
   *  git command, W-141). */
  landed?: boolean;
}

type IntegrationStrategy = "fast_forward" | "rebase" | "merge_commit";
const STRATEGIES: IntegrationStrategy[] = ["fast_forward", "rebase", "merge_commit"];

interface ResolvedIntegration {
  strategy: IntegrationStrategy;
  push: boolean;
  pullAfterPush: boolean;
  prRequired: boolean;
}

/** Reads `integration:` (D-015) from the officina manifest. An absent
 *  block, an absent bisellium.yml (tests routinely give `mergeOpusBranch` a
 *  bare studio dir with only opera/ in it), or an unparseable manifest all
 *  fall back to today's only behaviour — fast-forward only, no push, no PR.
 *  `bisellium check` is what blocks a malformed manifest; this reader is
 *  defensive, not a second validator. */
function resolveIntegration(studio: string): ResolvedIntegration | { error: string } {
  const fallback: ResolvedIntegration = { strategy: "fast_forward", push: false, pullAfterPush: false, prRequired: false };
  let cfg: ReturnType<typeof readManifest>["integration"];
  try {
    cfg = readManifest(studio).integration;
  } catch (e) {
    // W-704 (D-266 sweep S8): the fallback is for an absent manifest only; a present one readManifest refuses
    // (a repeated route harness among them) would read as "no integration.pr.required" and let merge run.
    if (existsSync(join(resolve(studio), "bisellium.yml"))) return { error: (e as Error).message };
    return fallback;
  }
  if (!cfg) return fallback;
  const strategy = STRATEGIES.includes(cfg.strategy as IntegrationStrategy) ? (cfg.strategy as IntegrationStrategy) : fallback.strategy;
  return {
    strategy,
    push: cfg.push === true,
    pullAfterPush: cfg.pull_after_push === true,
    prRequired: cfg.pr?.required === true,
  };
}

/** Repo-root-relative path of `studio`, posix-separated — undefined when
 *  `studio` resolves outside `repo` (a raw `relative()` would start with
 *  `..` or, on Windows, be absolute). Shared by `readOpusRecord` and
 *  `sourceExcludeDirs` below so both agree on what "inside the repo"
 *  means. */
function studioRelToRepo(repo: string, studio: string): string | undefined {
  const rel = relative(repo, resolve(studio)).split(sep).join("/");
  return rel.startsWith("..") || isAbsolute(rel) ? undefined : rel;
}

/** B5.1 (round 5): `mergeOpusBranch` must read the opus record from the SAME
 *  copy `staleCertificateError` hashes — `branch`'s own — not whatever
 *  happens to be on disk in the checkout `merge` runs from. With `studio`
 *  INSIDE the repo (the real layout, and this repo's own) the trunk and the
 *  opus branch carry two different commits' worth of the same file, and a
 *  disk read follows the checkout rather than the artifact: it can fail
 *  OPEN (the trunk's copy has no certificate yet, so there's "nothing to
 *  check" while the branch's own copy is what's actually shipping) or fail
 *  CLOSED (the trunk's copy carries a stale certificate from an earlier
 *  round while the branch's own copy is correct and current).
 *
 *  `git show <branch>:<studio-rel>/opera/<id>.md` reads the exact blob the
 *  branch ships, no working tree involved. Falls back to the filesystem
 *  when `studio` resolves outside `repo` — `--studio` and `--repo` are
 *  independent flags, and nothing then names a blob inside `repo` to show.
 *
 *  Round-6 B6.3: this same read also supplies `state` — not only the
 *  certificates. That is deliberate, not an oversight: `bisellium done
 *  <opus-id>` has no branch flag, it only ever writes wherever it's run, so
 *  for `merge` to see `state: done` at all that write has to land, and be
 *  committed, on `branch` itself — exactly the same contract B6.2 already
 *  puts on `bisellium verify`. Splitting the two (certificates from the
 *  branch, state from whatever `merge`'s own checkout shows) was
 *  considered and rejected: `merge` is documented to run from a worktree
 *  sitting on `branch` itself just as often as from the trunk (module
 *  comment above), so "the checkout" is exactly the ambiguous, ref-agnostic
 *  read B5.1 already proved unsound for certificates — reusing it only for
 *  `state` would reopen the same class of bug for one field while closing
 *  it for the others. One provenance, one rule — `mergeOpusBranch`'s state
 *  check below names `branch` when its state disagrees with what's on
 *  disk. */
function readOpusRecord(repo: string, studio: string, branch: string, opusId: string): Record<string, unknown> {
  const studioRel = studioRelToRepo(repo, studio);
  if (studioRel !== undefined) {
    const show = git(["show", `${branch}:${studioRel}/opera/${opusId}.md`], repo);
    if (show.status === 0) return parseFrontMatter<Record<string, unknown>>(show.stdout, `${branch}:${studioRel}/opera/${opusId}.md`).data;
  }
  return readFront<Record<string, unknown>>(join(resolve(studio), "opera", `${opusId}.md`)).data;
}

/** B7.1 (round 7): the exclude set that DEFINES the hash a `tree:`
 *  certificate is compared against must follow the same rule as
 *  `readOpusRecord` above, and for the same reason. An opus whose own work
 *  is a NEW `source_excludes` entry (declared in the manifest, on `branch`)
 *  is certified — by `verify`, run on `branch` — under the branch's
 *  manifest; hashing against the checkout's manifest instead (typically the
 *  trunk's, which never gained the addition) compares the certificate to a
 *  hash it was never computed against, and there is no remedy that clears
 *  it: the certificate IS the correct hash, so re-verifying reproduces it
 *  byte-identical and the refusal repeats forever (round-7 lab16). Same
 *  `git show <branch>:<studio-rel>/bisellium.yml` read as `readOpusRecord`,
 *  same filesystem fallback when `studio` resolves outside `repo`. */
export function sourceExcludeDirs(repo: string, studio: string, branch: string): string[] {
  const studioRel = studioRelToRepo(repo, studio);
  let manifest: Manifest | undefined;
  if (studioRel !== undefined) {
    const show = git(["show", `${branch}:${studioRel}/bisellium.yml`], repo);
    if (show.status === 0) {
      try {
        manifest = parseYaml(show.stdout) as Manifest;
      } catch {
        // unparseable on the branch — fall through to the disk read below
      }
    }
  }
  if (!manifest) {
    try {
      manifest = readManifest(studio);
    } catch (e) {
      // W-704 (D-266 sweep S8): only an absent manifest falls back to the always-excluded set; a present one
      // readManifest refuses would certify a different tree, so it refuses.
      if (existsSync(join(resolve(studio), "bisellium.yml"))) throw e;
    }
  }
  return [relative(repo, resolve(studio)).split(sep).join("/"), ".bisellium", ...(manifest?.source_excludes ?? [])];
}

/** D-015 B1 (round 4 correction): a rebase replays `branch`'s commits onto a
 *  moved trunk, which changes its SOURCE tree — so a `tree:` certificate an
 *  automated probatio recorded before the rebase no longer describes what is
 *  about to ship. `merge` does not re-run the gates itself (that's
 *  `bisellium verify`'s job, and duplicating it here would give two places
 *  that run them); it refuses instead, naming the mismatch, so the operator
 *  re-verifies and retries. Reuses @bisellium/shim's `sourceTreeHash` — the
 *  same function check.ts and verify.ts already call — rather than
 *  re-deriving the hash. Returns undefined (nothing to refuse on) when the
 *  opus has no `tree:` certificate recorded at all.
 *
 *  Round-4 review (B1.4/B1.5): the caller evaluates this against `branch`'s
 *  CURRENT tree on every call that's about to land or push — not only the
 *  call that happens to perform a rebase. Evaluating it only inside "a
 *  rebase just ran" left two holes: (a) a retry of the exact same command,
 *  nothing else changed, found `mergeBase === masterRev` (this process's own
 *  prior rebase already got it there) and skipped the check entirely,
 *  landing a certificate that never got fixed; (b) a branch that was already
 *  fast-forwardable (no rebase needed at all) never reached the check even
 *  once, so a certificate that predated the branch's own last commit shipped
 *  silently. `rebased` only changes the wording of the message — a mismatch
 *  refuses either way.
 *
 *  The remedy named is "check out `branch`, verify there, COMMIT the
 *  result, then switch back" — not a bare `bisellium verify <opus-id>`.
 *  `verify` certifies `--commit` (default HEAD) in the repo it's pointed at;
 *  run from a trunk checkout (exactly CLAUDE.md's own documented `bisellium
 *  verify <opus> --studio studio --repo .`) that certifies the TRUNK's
 *  tree, which can never match what this function compares against — that
 *  was the round-4 B1.5 finding. Round-6 B6.2: `verify`'s front-matter
 *  write only ever lands on disk; since this function (via `readOpusRecord`,
 *  B5.1) reads the opus record from `branch`'s own ref, that write is
 *  invisible here until it's committed to `branch` — followed without that
 *  step, `git checkout <master>` afterwards refuses ("commit your changes
 *  or stash them") and a retry finds the identical, still-uncommitted
 *  certificate. The message names the commit step explicitly so it doesn't
 *  have to be rediscovered (round-6 lab9).
 *
 *  Round-6 B6.1 — the "absence rule" this function used to also enforce (a
 *  `kind: automated` gate with no recorded `tree:` certificate at all
 *  refuses, treating absence as distinct from "nothing to check") is
 *  removed. It duplicated a guarantee `bisellium done` already gives:
 *  lifecycle.ts's own gate requires `status: "passed"` AND a `tree:`
 *  certificate for every `kind: automated` probatio before state can
 *  honestly become `done` at all — so an opus that reached `done` through
 *  that command, on `branch`, cannot have an uncertified automated gate.
 *  The rule's only failure mode this round was on a *waived* automated
 *  gate — the remedy it named ("run verify") can never clear one, since
 *  `verify` explicitly never touches a waived gate — and its own scope was
 *  unpinned (A6.3: dropping the `kind === "automated"` filter caused no
 *  additional test failure). Removing it, rather than teaching it to
 *  exempt `waived`, is the smaller surface: it adds no coverage the `done`
 *  gate doesn't already provide, and it can no longer trap a legitimately
 *  waived agent/human gate or loop forever on one. */
function staleCertificateError(
  repo: string,
  studio: string,
  branch: string,
  master: string,
  opusId: string,
  opusData: Record<string, unknown>,
  rebased: boolean,
): string | undefined {
  const gatesRaw = opusData["probationes"];
  const gates: Record<string, unknown> = gatesRaw !== null && typeof gatesRaw === "object" ? (gatesRaw as Record<string, unknown>) : {};
  // Nothing recorded — genuinely nothing to check, same as the old early
  // return. Kept as its own branch so the common case (most tests, no
  // certifies at all) never pays for a tree hash.
  if (Object.keys(gates).length === 0) return undefined;

  let excludes: string[];
  try {
    excludes = sourceExcludeDirs(repo, studio, branch);
  } catch (e) {
    return (e as Error).message;
  }
  let newHash: string;
  try {
    newHash = `tree:${sourceTreeHash(repo, excludes, branch)}`;
  } catch {
    return undefined; // hashing failed — advisory-grade concern, never blocks a merge on its own
  }

  for (const [gid, gv] of Object.entries(gates)) {
    if (gv === null || typeof gv !== "object") continue;
    const certifies = (gv as Record<string, unknown>)["certifies"];
    if (typeof certifies === "string" && certifies.startsWith("tree:") && certifies !== newHash) {
      const cause = rebased ? `${branch} was rebased onto ${master}` : `${branch}'s tree no longer matches its certificate`;
      const treeWord = rebased ? "the rebased tree" : "its current tree";
      // A5.3 (round 5, safe now B5.1 reads the branch regardless of what's
      // checked out): naming `master` here means an operator who checks out
      // `branch` to follow the remedy is told to switch BACK before
      // retrying — staying on `branch` for the retry is what used to walk
      // straight into `git branch -D branch` refusing because it's the
      // current HEAD, on an otherwise-correct merge.
      return `${cause} — opus ${opusId}'s gate "${gid}" certifies ${certifies}, which no longer matches ${treeWord} (${newHash}); check out ${branch}, re-run "bisellium verify ${opusId}" there, commit the result on ${branch}, then switch back to ${master} and retry the merge`;
    }
  }

  return undefined;
}

function git(args: string[], cwd: string): { status: number; stdout: string; stderr: string } {
  const r = spawnSync("git", args, { cwd, encoding: "utf8", timeout: 30_000 });
  return { status: r.status ?? -1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

export function createOpusBranch(repo: string, opusId: string): BranchResult {
  const cwd = resolve(repo);
  const branch = opusBranchName(opusId);

  const exists = git(["rev-parse", "--verify", branch], cwd);
  if (exists.status === 0) return { ok: false, error: `branch ${branch} already exists` };

  const create = git(["branch", branch], cwd);
  if (create.status !== 0) return { ok: false, error: create.stderr.trim() || "failed to create branch" };

  return { ok: true };
}

/**
 * W-096's one-time producer bootstrap.  The reviewed remote trunk is
 * resolved once, the owning branch is checked out at that exact object, and
 * only then is the immutable pin written to the owning copy of the record.
 */
export function createW096Branch(repo: string, studio: string): BranchResult {
  const cwd = resolve(repo);
  const studioRoot = resolve(studio);
  if (relative(cwd, studioRoot).split(sep).join("/") !== "studio")
    return { ok: false, error: "W-096 branch creation requires --studio at <repo>/studio" };
  const branch = opusBranchName("W-096");
  if (git(["rev-parse", "--verify", branch], cwd).status === 0) return { ok: false, error: `branch ${branch} already exists` };
  const origin = git(["rev-parse", "--verify", "origin/master^{commit}"], cwd);
  if (origin.status !== 0) return { ok: false, error: "origin/master is missing or does not resolve to a commit" };
  const baseline = origin.stdout.trim();
  if (!/^[0-9a-f]{40}$/.test(baseline)) return { ok: false, error: "origin/master did not resolve to a full commit id" };
  const current = git(["branch", "--show-current"], cwd).stdout.trim();
  const head = git(["rev-parse", "HEAD"], cwd).stdout.trim();
  if (current !== "master" || head !== baseline) return { ok: false, error: "W-096 branch creation requires a master checkout exactly at origin/master" };
  if (git(["status", "--porcelain", "--untracked-files=normal"], cwd).stdout !== "") return { ok: false, error: "W-096 branch creation requires a clean checkout" };
  const recordPath = join(studioRoot, "opera", "W-096.md");
  let existing: unknown;
  try {
    const contained = readContainedRegularFile(studioRoot, "opera/W-096.md", "opera");
    if ("error" in contained) return { ok: false, error: `could not safely read W-096 record: ${contained.error}` };
    existing = parseFrontMatter<Record<string, unknown>>(contained.bytes.toString("utf8"), recordPath).data["baseline_commit"];
  }
  catch (error) { return { ok: false, error: `could not read W-096 record: ${(error as Error).message}` }; }
  if (existing !== undefined) return { ok: false, error: "W-096 baseline_commit is already present and immutable" };
  const create = git(["switch", "-c", branch, baseline], cwd);
  if (create.status !== 0) return { ok: false, error: create.stderr.trim() || `failed to create ${branch}` };
  try {
    editOpusFrontMatter(recordPath, (doc) => {
      doc.set("baseline_commit", baseline);
      return undefined;
    });
  } catch (error) {
    return { ok: false, error: `created ${branch} but could not write baseline_commit: ${(error as Error).message}` };
  }
  return { ok: true, note: `baseline_commit=${baseline}` };
}

/** The trunk branch — "master" if it exists, else "main". Merges always
 *  target this by name; see the module comment for why. */
function resolveTrunk(cwd: string): { name: string } | { error: string } {
  for (const name of ["master", "main"]) {
    if (git(["rev-parse", "--verify", name], cwd).status === 0) return { name };
  }
  return { error: "no master or main branch found" };
}

/** The path of whichever worktree (the primary checkout counts as one) has
 *  `branch` checked out right now, or undefined if none does. */
function findWorktreeForBranch(cwd: string, branch: string): string | undefined {
  const list = git(["worktree", "list", "--porcelain"], cwd);
  if (list.status !== 0) return undefined;
  let current: string | undefined;
  for (const line of list.stdout.split("\n")) {
    if (line.startsWith("worktree ")) current = line.slice("worktree ".length).trim();
    else if (line.startsWith("branch ") && current) {
      const b = line.slice("branch ".length).trim().replace(/^refs\/heads\//, "");
      if (b === branch) return current;
    }
  }
  return undefined;
}

/** Rebases `branch` onto `master` for real (D-015): replays the opus
 *  branch's own commits on top of the trunk's current tip. That necessarily
 *  rewrites the opus's source tree — the caller checks any recorded `tree:`
 *  certificate against it (`staleCertificateError`, D-015 B1) and refuses on
 *  a mismatch, then surfaces the rebase itself as an informational `note`.
 *
 *  Runs wherever `branch` is already checked out (a builder's own worktree,
 *  the common case — module comment above) so conflicts land where an
 *  operator can resolve them. When nothing has it checked out, a scratch
 *  worktree under the OS tmp dir does the rebase and is removed after, so a
 *  caller sitting on master or some third branch is never disturbed by a
 *  branch it wasn't on. */
function rebaseOntoTrunk(cwd: string, branch: string, master: string): BranchResult {
  const conflictError = `branch ${branch} could not be rebased onto ${master} — resolve the conflict on ${branch} and retry`;
  const existing = findWorktreeForBranch(cwd, branch);
  if (existing) {
    const r = git(["rebase", master], existing);
    if (r.status !== 0) {
      git(["rebase", "--abort"], existing);
      return { ok: false, error: conflictError };
    }
    return { ok: true };
  }

  // Reserve a unique path without pre-creating it — `git worktree add`
  // wants to create the directory itself.
  const scratch = mkdtempSync(join(tmpdir(), "bisellium-rebase-"));
  rmSync(scratch, { recursive: true, force: true });
  const add = git(["worktree", "add", scratch, branch], cwd);
  if (add.status !== 0) return { ok: false, error: `could not prepare a worktree to rebase ${branch}: ${add.stderr.trim() || "unknown error"}` };
  try {
    const r = git(["rebase", master], scratch);
    if (r.status !== 0) {
      git(["rebase", "--abort"], scratch);
      return { ok: false, error: conflictError };
    }
    return { ok: true };
  } finally {
    git(["worktree", "remove", "--force", scratch], cwd);
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** `forceWithLease` is for pushing a ref this process may itself have just
 *  rewritten (the opus branch, after a rebase) — `--force-with-lease`, never
 *  `--force`: it still refuses if origin moved since our last look, it just
 *  doesn't insist the push be a fast-forward of what's there. A plain push
 *  of a rebased branch that already has a remote counterpart (e.g. an open
 *  PR) is rejected non-fast-forward every time; see D-015 B2. */
function pushRef(cwd: string, ref: string, opts: { forceWithLease?: boolean } = {}): BranchResult {
  const args = opts.forceWithLease ? ["push", "--force-with-lease", "origin", ref] : ["push", "origin", ref];
  const r = git(args, cwd);
  if (r.status !== 0) return { ok: false, error: `push to origin failed: ${r.stderr.trim() || "unknown error"}` };
  return { ok: true };
}

/** `git pull` the trunk after a push (D-015's "whether to pull after
 *  pushing"). Same dual path as the fast-forward step above: a real pull
 *  when the trunk is what's checked out, a fetch of the ref otherwise, so
 *  this never touches a checkout that isn't the trunk's own. */
function pullTrunk(cwd: string, master: string): BranchResult {
  const current = git(["rev-parse", "--abbrev-ref", "HEAD"], cwd).stdout.trim();
  const r = current === master ? git(["pull", "--ff-only", "origin", master], cwd) : git(["fetch", "origin", `${master}:${master}`], cwd);
  if (r.status !== 0) return { ok: false, error: `pull after push failed: ${r.stderr.trim() || "unknown error"}` };
  return { ok: true };
}

export function mergeOpusBranch(repo: string, opusId: string, studio: string): BranchResult {
  const cwd = resolve(repo);
  const branch = opusBranchName(opusId);

  // W-141: under integration.pr.required the PR is the only road to the trunk and `bisellium next` walks it
  // (push, PR, merge, fetch); `merge` refuses before it runs any git command.
  const integration = resolveIntegration(studio);
  if ("error" in integration) return { ok: false, error: integration.error };
  if (integration.prRequired) return { ok: false, error: `integration.pr.required is set: ${branch} reaches the trunk through a PR, not through merge; run "bisellium next ${opusId}"` };

  const exists = git(["rev-parse", "--verify", branch], cwd);
  if (exists.status !== 0) return { ok: false, error: `branch ${branch} does not exist` };

  const opusPath = join(resolve(studio), "opera", `${opusId}.md`);
  let state: string | undefined;
  let opusData: Record<string, unknown>;
  try {
    // B5.1 (round 5): read the SAME copy `staleCertificateError` hashes —
    // `branch`'s own — not the filesystem's, which follows whatever is
    // checked out (typically the trunk, since that's the only place
    // `git branch -D branch` can succeed; see the module comment).
    opusData = readOpusRecord(cwd, studio, branch, opusId);
    state = typeof opusData["state"] === "string" ? opusData["state"] : undefined;
  } catch {
    return { ok: false, error: `opus ${opusId} unreadable on ${branch} (checked ${opusPath} as a fallback)` };
  }
  // B6.3: name `branch` here — `state` was just read from that ref, not
  // from whatever `--studio` shows on disk, and those two can legitimately
  // disagree (e.g. `bisellium done` was run on the trunk instead of on
  // `branch`, per readOpusRecord's own comment above). Silently reporting
  // just "state: building" leaves an operator staring at a disk copy that
  // says "done" with no idea which copy the tool means.
  if (state !== "done") return { ok: false, error: `opus ${opusId} is not done on ${branch} (state: ${state ?? "?"}); run "bisellium done ${opusId}" on ${branch} and commit it there` };

  const trunk = resolveTrunk(cwd);
  if ("error" in trunk) return { ok: false, error: trunk.error };
  const master = trunk.name;

  // merge_commit is a real, distinct strategy (a topology-preserving merge,
  // typically driven by a PR's own "merge" button on GitHub) — but nothing
  // here builds a merge-commit policy (message, conflict handling) that no
  // officina has exercised yet. Declaring it and refusing beats half-
  // building one; see this opus's report for the reasoning.
  if (integration.strategy === "merge_commit") {
    return { ok: false, error: `integration.strategy "merge_commit" is declared but not implemented — use "fast_forward" or "rebase"`, trunk: master };
  }

  const masterRev = git(["rev-parse", master], cwd).stdout.trim();
  const mergeBase = git(["merge-base", master, branch], cwd).stdout.trim();
  let rebased = false;

  if (mergeBase !== masterRev) {
    if (integration.strategy === "rebase") {
      const rebase = rebaseOntoTrunk(cwd, branch, master);
      if (!rebase.ok) return { ok: false, error: rebase.error, trunk: master };
      rebased = true;
    } else {
      // fast_forward (default): unchanged behaviour. Probe the merge with
      // `merge-tree`, which computes the result purely in-memory — unlike
      // `git merge --no-commit`, it never touches the working directory or
      // index, so it's safe to run regardless of what's checked out or
      // whether the tree is dirty.
      const probe = git(["merge-tree", "--write-tree", master, branch], cwd);
      if (probe.status !== 0) return { ok: false, error: `branch ${branch} conflicts with ${master}`, trunk: master };
      return { ok: false, error: `branch ${branch} has diverged from ${master} — rebase first`, trunk: master };
    }
  }

  // D-015 B1 (round 4): evaluated against `branch`'s current tree here, on
  // EVERY call that reaches this point — never only inside "a rebase just
  // ran". staleCertificateError's own comment explains the two holes that
  // left open: a retry of the exact same command (this process's own prior
  // rebase already moved mergeBase, so the old placement skipped the check
  // the second time) and a fast-forward-ready branch that never needed a
  // rebase at all (so the old placement never reached the check even once).
  const staleError = staleCertificateError(cwd, studio, branch, master, opusId, opusData, rebased);
  if (staleError) return { ok: false, error: staleError, trunk: master };

  // D-015 B1 corrected: `probatio.certifies.stale` is scoped to ACTIVE opera
  // (check.ts) and this opus is `done` — that rule will never fire here, so
  // the note must not claim it will (round-3 review caught exactly that
  // false claim). staleCertificateError above already refused if a recorded
  // certificate stopped matching; reaching this line means either there was
  // nothing to check or what's recorded still matches the rebased tree.
  // This is purely informational — surfaced on every exit path below so a
  // merge that rewrote the branch's history is never silent about it.
  const staleNote = rebased ? `${branch} was rebased onto ${master} — its source tree changed; run "bisellium verify ${opusId}" again before this ships` : undefined;

  const current = git(["rev-parse", "--abbrev-ref", "HEAD"], cwd).stdout.trim();
  if (current === master) {
    // Already on the trunk — merge in place, same as any manual merge.
    const merge = git(["merge", "--ff-only", branch], cwd);
    if (merge.status !== 0) return { ok: false, error: merge.stderr.trim() || "merge failed", trunk: master, note: staleNote };
  } else {
    // Not on the trunk (the opus branch itself, or anything else) —
    // advance the trunk ref directly instead of checking it out.
    // `git fetch . <src>:<dst>` only ever fast-forwards `dst`, so this
    // can never land the merge on whatever happens to be checked out.
    const fetch = git(["fetch", ".", `${branch}:${master}`], cwd);
    if (fetch.status !== 0) return { ok: false, error: fetch.stderr.trim() || `could not fast-forward ${master}`, trunk: master, note: staleNote };
  }

  // `-D` (force), not `-d`: git's `-d` safety check is "merged into HEAD",
  // but HEAD may be `master`'s old position (before the fetch above), some
  // third branch, or `branch` itself — none of those reach the commit via
  // HEAD even though `master` now contains it. The merge-base check above
  // already proved `branch` is an ancestor of the new `master`, so this
  // isn't skipping a safety check, it's replacing an inapplicable one.
  const del = git(["branch", "-D", branch], cwd);
  if (del.status !== 0) {
    // master genuinely advanced above — this is a real partial failure,
    // never silently reported as a full success. The usual cause is
    // being checked out on `branch` itself, which git refuses to delete.
    return {
      ok: false,
      error: `${master} fast-forwarded to ${branch}, but could not delete ${branch}: ${del.stderr.trim() || "in use"} — switch off it and delete manually`,
      trunk: master,
      note: staleNote,
    };
  }

  if (integration.push) {
    const pushed = pushRef(cwd, master);
    if (!pushed.ok) return { ok: false, error: pushed.error, trunk: master, note: staleNote };
    if (integration.pullAfterPush) {
      const pulled = pullTrunk(cwd, master);
      if (!pulled.ok) return { ok: false, error: pulled.error, trunk: master, note: staleNote };
    }
  }

  return { ok: true, trunk: master, note: staleNote, landed: true };
}

// ---------------------------------------------------------------------------
// CLI wrappers
// ---------------------------------------------------------------------------

const BRANCH_USAGE = "usage: bisellium branch <opus-id> --studio <dir> [--repo <dir>]";
const MERGE_USAGE = "usage: bisellium merge <opus-id> --studio <dir> --repo <dir>";

function parseSimple(args: string[]): { positionals: string[]; values: Map<string, string> } {
  const values = new Map<string, string>();
  const positionals: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a.startsWith("--")) { values.set(a, args[++i] ?? ""); continue; }
    positionals.push(a);
  }
  return { positionals, values };
}

/** W-233: `branch` and `merge` may be given a bare studio with no manifest (it requires no ticket); one that does not parse refuses. */
function ticketFor(studio: string, repo: string, opusId: string, verb: "branch" | "merge"): ReturnType<typeof requireTicket> {
  const opened = openStudio(studio);
  if ("error" in opened) return existsSync(join(studio, "bisellium.yml")) ? { refusal: `${opusId}: ${verb} refused: ${opened.error}` } : { off: true };
  return requireTicket({ studio, manifest: opened.manifest, opus: opusId, verb, action: verb, round: 0, repo });
}

export function runBranch(args: string[]): { exitCode: number } {
  const { positionals, values } = parseSimple(args);
  const opusId = positionals[0];
  if (!opusId) { console.error(BRANCH_USAGE); return { exitCode: 2 }; }

  const studio = resolve(values.get("--studio") ?? ".");
  if (!existsSync(join(studio, "opera", `${opusId}.md`))) {
    console.error(`opus ${opusId} not found in ${studio}`);
    return { exitCode: 1 };
  }

  const repo = resolve(values.get("--repo") ?? ".");
  const ticket = ticketFor(studio, repo, opusId, "branch");
  if ("refusal" in ticket) { console.error(ticket.refusal); return { exitCode: 2 }; }

  const claim = claimPending(ticket);
  if ("refusal" in claim) { console.error(claim.refusal); return { exitCode: 2 }; }
  const result = opusId === "W-096" ? createW096Branch(repo, studio) : createOpusBranch(repo, opusId);
  if (!result.ok) { console.error(result.error); return { exitCode: 1 }; }
  releaseClaim(claim);
  if ("line" in ticket) console.log(`ticket: ${ticket.line}`);
  console.log(`created ${opusBranchName(opusId)}${result.note ? ` (${result.note})` : ""}`);
  return { exitCode: 0 };
}

export function runMerge(args: string[]): { exitCode: number } {
  const { positionals, values } = parseSimple(args);
  const opusId = positionals[0];
  if (!opusId) { console.error(MERGE_USAGE); return { exitCode: 2 }; }

  const studio = resolve(values.get("--studio") ?? ".");
  if (!existsSync(join(studio, "opera", `${opusId}.md`))) {
    console.error(`opus ${opusId} not found in ${studio}`);
    return { exitCode: 1 };
  }

  const repo = resolve(values.get("--repo") ?? ".");
  const ticket = ticketFor(studio, repo, opusId, "merge");
  if ("refusal" in ticket) { console.error(ticket.refusal); return { exitCode: 2 }; }

  const claim = claimPending(ticket);
  if ("refusal" in claim) { console.error(claim.refusal); return { exitCode: 2 }; }
  const result = mergeOpusBranch(repo, opusId, studio);
  if (!result.ok) {
    console.error(result.error);
    if (result.note) console.error(result.note);
    return { exitCode: 1 };
  }
  releaseClaim(claim);
  if ("line" in ticket) console.log(`ticket: ${ticket.line}`);
  console.log(`merged ${opusBranchName(opusId)} into ${result.trunk ?? "master"}`);
  if (result.note) console.log(result.note);
  return { exitCode: 0 };
}
