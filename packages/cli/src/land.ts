/**
 * packages/cli/src/land.ts — W-509: `bisellium land <path>...`, the verb that carries named records to master: a new opus
 * record and its Queue line, a master verify's logs, a handoff refresh, a decision. It runs from the main checkout on
 * master and cuts its commit through a temporary index, so it never switches the checkout, never writes the working
 * tree or the real index before the merge, and leaves every other edit where it is. The head is
 * `records/land-<hash of the paths and their contents>`: the same paths with the same contents are the same head, so
 * running the same command again resumes. Exit 0 once the records are on the local master, 1 at a refusal or a hold,
 * 2 on a usage error.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, realpathSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve } from "node:path";
import { resolveSeat } from "@bisellium/adapter-native";
import { openStudio, parseFlags } from "@bisellium/commands/writes.js";
import { instant } from "@bisellium/schema";
import { diffPaths, recordOnly } from "../../../scripts/ci-scope.mjs";
import { checkStudio } from "./check.js";
import { armQueue, clean, git, identifyPr, quoted, readQueueEntry, readRef, readOwnerReview, repoSlug, type Ctx, type Pr, type StepResult } from "./integrate.js";
import { performLanding } from "./next.js";
import { mainWriter } from "./meanwhile.js";
import { reviewNotice, screenDiff } from "./review-notice.js";

export const LAND_USAGE = "usage: bisellium land <path>... --title <text> --sella <id> [--body-file <path>] [--past-check <reason>] [--poll-ms <n>] [--max-polls <n>] [--studio <dir>] [--repo <dir>] [--now <iso>]";

const TRUNK = "refs/heads/master";
/** The records land carries inside the officina (`recordOnly` also takes the handoff and the dossier pages); W-700 adds lessons. Everything else in the officina stays out: the rules (`leges/`, `prompts/`, `bisellium.yml`) keep a real PR by D-181 line 6, a brief lands on its opus's branch. */
const STUDIO_DIRS = ["opera/", "ci/", "decisions/", "acta/", "lessons/"];
const STUDIO_FILES = ["queue.yml"];

/** W-509: may `land` carry this repository-relative path? Exact forms only: no empty, `.` or `..` segment, no control character. */
export function landable(path: string, studioRel: string): boolean {
  if (path.split("/").some((s) => s === "" || s === "." || s === "..") || /[\u0000-\u001f\u007f-\u009f]/.test(path)) return false;
  if (!recordOnly([path], studioRel)) return false;
  if (!path.startsWith(`${studioRel}/`)) return true;
  const rel = path.slice(studioRel.length + 1);
  return STUDIO_FILES.includes(rel) || STUDIO_DIRS.some((d) => rel.startsWith(d) && rel.length > d.length);
}
const WHAT = (studioRel: string): string => `${[...STUDIO_DIRS, ...STUDIO_FILES].map((p) => `${studioRel}/${p}`).join(", ")}, docs/SESSION-HANDOFF.md, docs/design/dossier/*.html`;

interface Tree {
  tree: string;
  /** The paths this tree changes against HEAD, sorted. */
  changed: string[];
  /** One `<mode> <type> <oid>\t<path>` entry per changed path the tree still holds. */
  entries: string[];
}

/** The tree HEAD would have with `paths` as the working tree holds them, built in a temporary index; the real index is not read or written. */
function buildTree(repo: string, paths: readonly string[]): Tree | string {
  const dir = mkdtempSync(join(tmpdir(), "bisellium-land-"));
  try {
    const env = { ...process.env, GIT_INDEX_FILE: join(dir, "index") };
    const run = (args: string[]): { ok: boolean; out: string; why: string } => {
      const r = spawnSync("git", args, { cwd: repo, env, encoding: "utf8", timeout: 120_000, maxBuffer: 64 * 1024 * 1024 });
      return { ok: r.status === 0 && r.error === undefined, out: r.stdout ?? "", why: clean(r.error?.message ?? (r.stderr ?? "").trim().split("\n")[0] ?? "") || `exit ${r.status}` };
    };
    const read = run(["read-tree", "HEAD"]);
    if (!read.ok) return `git read-tree HEAD failed: ${read.why}`;
    const added = run(["update-index", "--add", "--remove", "--", ...paths]);
    if (!added.ok) return `could not read a named path (each must be a file, or a tracked file that was deleted): ${added.why}`;
    const written = run(["write-tree"]);
    if (!written.ok) return `git write-tree failed: ${written.why}`;
    const tree = written.out.trim();
    const diff = run(["diff-tree", "-r", "--no-renames", "--name-only", "-z", "HEAD", tree]);
    if (!diff.ok) return `git diff-tree failed: ${diff.why}`;
    const changed = diff.out.split("\0").filter((p) => p !== "").sort();
    const listed = changed.length === 0 ? { ok: true, out: "", why: "" } : run(["ls-tree", "-z", tree, "--", ...changed]);
    if (!listed.ok) return `git ls-tree failed: ${listed.why}`;
    return { tree, changed, entries: listed.out.split("\0").filter((e) => e !== "") };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The blocking findings of `check` on exactly the tree of `commit`, in a throwaway worktree: other work in the main checkout is not judged. On a throwaway branch, as CI attaches its event commit to one: `opus.records_unchanged` holds on a detached HEAD. */
function checkCommit(repo: string, head: string, commit: string, studioRel: string, now: Date): { blocks: string[] } | { error: string } {
  const dir = mkdtempSync(join(tmpdir(), "bisellium-land-check-"));
  const tree = join(dir, "tree");
  const branch = `${head}-check`;
  try {
    const added = git(repo, ["worktree", "add", "-q", "-B", branch, tree, commit]);
    if (added.status !== 0 || added.error !== undefined) return { error: `git worktree add failed: ${clean(added.stderr.trim().split("\n")[0] ?? "")}` };
    const result = checkStudio(join(tree, studioRel), now, { repo: tree });
    if (result.notAStudio === true) return { error: `${studioRel} is not a studio at ${commit.slice(0, 12)}` };
    return { blocks: result.findings.filter((f) => f.level === "block").map((f) => clean(`${f.rule} ${f.where}: ${f.message}`, 300)) };
  } catch (e) {
    return { error: clean(e instanceof Error ? e.message : String(e)) };
  } finally {
    git(repo, ["worktree", "remove", "--force", tree]);
    git(repo, ["update-ref", "-d", `refs/heads/${branch}`]);
    rmSync(dir, { recursive: true, force: true });
  }
}

/** A patron-owned head waits for the Patron: the verb requests their review once, arms the queue so their approval alone sends it in, and says so. Once the owner's latest review is an approval of this head it goes on to the merge, asking nothing. */
function codeOwnerPause(repo: string, head: string, command: string): (pr: Pr) => StepResult | undefined {
  return (pr) => {
    const screen = screenDiff(repo, TRUNK, `refs/heads/${head}`);
    if ("error" in screen) return { ok: false, lines: [`why: PR #${pr.number}'s patron-owned paths could not be screened (${screen.error}); nothing is merged`] };
    if (screen.paths.length === 0) return undefined;
    const read = readOwnerReview(repo, pr, screen.owners);
    const patron = `patron: PR #${pr.number} touches patron-owned paths, so the Patron must review it; land does not get round code-owner review (.github/CODEOWNERS)`;
    // an unreadable read may be an approval: it asks nothing and arms nothing, and the same command reads it again
    if (!read.ok) return { ok: false, lines: [`owner-review: unreadable (${read.reason}); read as not approved, so nothing is requested or armed`, `state=PATRON_REVIEW`, patron, `run: ${command}`] };
    const { approved, asked, armed, notes } = read.review;
    if (approved) return undefined;
    const slug = repoSlug(repo);
    if (!slug.ok) return { ok: false, lines: [`why: ${slug.reason}`] };
    const notice = asked ? { lines: [] } : reviewNotice({ cwd: repo, slug: slug.slug, pr: pr.number, base: TRUNK, head: `refs/heads/${head}`, resume: command });
    const queue = armed ? { armed: true, lines: [`queue: armed; PR #${pr.number} enters the merge queue on its code owner's approval, with no rerun`] } : armQueue(repo, pr);
    return {
      ok: false,
      lines: [
        ...notice.lines,
        ...notes,
        ...queue.lines,
        `state=PATRON_REVIEW`,
        patron,
        `run: ${command} ${queue.armed ? "(once it has merged, to bring the merge to the local master; the merge itself needs no rerun)" : "(after their approval; it merges then)"}`,
      ],
    };
  };
}

/** What a merge that timed out leaves to say: the PR's queue entry, and whether it reads stuck, as #1056 did for 100 minutes on 2026-11-05. */
function queueReport(repo: string, head: string, command: string): string[] {
  const read = identifyPr(repo, head);
  if (read.kind !== "pr") return [`queue-entry: unreadable (${read.kind === "held" ? read.reason : `no PR for ${head}`})`];
  const entry = readQueueEntry(repo, read.pr);
  if (!entry.ok) return [`queue-entry: unreadable (${entry.reason})`, `run: ${command} (to keep waiting)`];
  if (entry.entry === undefined) return [`queue-entry: none; PR #${read.pr.number} is not in the merge queue`, `run: ${command} (to read it again and re-arm it)`];
  const e = entry.entry;
  const stuck = e.state === "AWAITING_CHECKS" && e.rollup === "SUCCESS";
  return [
    `queue-entry: PR #${read.pr.number} ${clean(e.state)} since ${clean(e.enqueuedAt)}, position ${e.position}, checks ${clean(e.rollup ?? "unread")}`,
    ...(stuck ? [`stuck: the entry is waiting on checks that have all passed; way past: use Remove from queue on PR #${read.pr.number}'s page, then rerun this command, which adds it again`] : []),
    `run: ${command} (to keep waiting)`,
  ];
}

export async function runLand(argv: string[]): Promise<{ exitCode: number }> {
  const usage = (why: string): { exitCode: number } => {
    console.error(`land: ${why}\n${LAND_USAGE}`);
    return { exitCode: 2 };
  };
  const parsed = parseFlags(argv, { valued: ["--title", "--sella", "--body-file", "--past-check", "--poll-ms", "--max-polls", "--studio", "--repo", "--now"] });
  if ("error" in parsed) return usage(parsed.error);
  const { values, positionals } = parsed;
  const paths = [...new Set(positionals)];
  if (paths.length === 0) return usage("name at least one path, relative to the repository's top");
  const oneLine = (flag: string): string | undefined => {
    const v = values.get(flag);
    return v !== undefined && v.trim() !== "" && !/[\u0000-\u001f\u007f-\u009f]/.test(v) ? v : undefined;
  };
  const title = oneLine("--title");
  if (title === undefined) return usage("--title is required: one line of text");
  const sella = oneLine("--sella");
  if (sella === undefined || !/^[a-z][a-z0-9-]*$/.test(sella)) return usage("--sella is required: a sella id");
  const past = oneLine("--past-check");
  if (values.has("--past-check") && past === undefined) return usage("--past-check needs a reason: one line of text");
  const intIn = (flag: string, lo: number, hi: number, dflt: number): number | undefined => {
    const v = values.get(flag);
    if (v === undefined) return dflt;
    return /^[0-9]{1,6}$/.test(v) && Number(v) >= lo && Number(v) <= hi ? Number(v) : undefined;
  };
  const pollMs = intIn("--poll-ms", 1, 60_000, 20_000);
  const maxPolls = intIn("--max-polls", 1, 1000, 60);
  if (pollMs === undefined || maxPolls === undefined) return usage("--poll-ms takes 1 through 60000 and --max-polls 1 through 1000");
  const repo = resolve(values.get("--repo") ?? ".");
  const body = values.get("--body-file");
  let bodyFile: string | undefined;
  if (body !== undefined) {
    try {
      bodyFile = realpathSync(resolve(body));
      const inside = (root: string): boolean => {
        const rel = relative(realpathSync(root), bodyFile!);
        return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
      };
      const st = statSync(bodyFile);
      if (!st.isFile() || st.size > 65_536) return usage("--body-file must be a regular file of at most 64 KiB");
      if (!inside(repo) && !inside(tmpdir())) return usage("--body-file must lie under the repository or the temp directory");
    } catch {
      return usage("--body-file is not readable");
    }
  }
  const now = values.has("--now") ? instant(values.get("--now")) : new Date();
  if (now === undefined) return usage("--now must be an ISO date");
  const gd = git(repo, ["rev-parse", "--git-dir"]);
  const cd = git(repo, ["rev-parse", "--git-common-dir"]);
  if (gd.status !== 0 || cd.status !== 0) return usage(`${repo} is not a git repository`);
  const opened = openStudio(values.get("--studio") ?? join(repo, "studio"));
  if ("error" in opened) return usage(opened.error);
  const studioRel = relative(realpathSync(repo), realpathSync(opened.root)).split("\\").join("/");
  if (studioRel === "" || studioRel.startsWith("..")) return usage("--studio must be a folder inside the repository");
  // W-531: an old id is the seat it names (sella_aliases)
  const known = resolveSeat(opened.manifest, sella) !== undefined;
  if (!known) return usage(`--sella ${sella} is not a sella of ${studioRel}/bisellium.yml`);

  const say = (code: number, name: string, lines: string[]): { exitCode: number } => {
    console.log([`land: ${name}`, ...lines].map((l) => clean(l, 1000)).join("\n"));
    return { exitCode: code };
  };
  const refuse = (...lines: string[]): { exitCode: number } => say(1, "refused", lines);
  // W-547: the merge-queue wait forbids a land: it moves master under the queue, and the perform fast-forwards main when its PR lands
  const writer = mainWriter(repo, now.getTime());
  if ("error" in writer) return refuse(`why: refusing: the main checkout's writer lock cannot be read: ${writer.error}; a land now could move master under a merge queue (W-547); nothing committed or pushed`, "way past: repair or remove what the line names, then land again");
  if (writer.writer !== undefined) return refuse(`why: refusing: ${writer.writer} is running and writes main when its PR lands; a land now moves master under the merge queue (W-547); nothing committed or pushed`, "way past: land after that perform exits; bisellium next names the step it leaves");
  if (resolve(repo, gd.stdout.trim()) !== resolve(repo, cd.stdout.trim())) return refuse(`why: refusing: ${repo} is a linked worktree; land runs from the repository's main checkout; nothing committed or pushed`, `way past: run it from the main checkout, with the edit there`);
  const on = git(repo, ["symbolic-ref", "-q", "HEAD"]).stdout.trim();
  if (on !== TRUNK) return refuse(`why: refusing: land runs on master, and HEAD is ${clean(on) || "detached"}; nothing committed or pushed`, `way past: git -C ${quoted(repo)} switch master`);
  const outside = paths.filter((p) => !landable(p, studioRel));
  if (outside.length > 0)
    return refuse(
      `why: refusing: ${outside.slice(0, 5).map((p) => clean(p)).join(", ")} ${outside.length === 1 ? "is" : "are"} outside the records land carries (${WHAT(studioRel)}); nothing committed or pushed`,
      "way past: code and rules keep a real PR (D-181 line 6): file an opus with bisellium new and land it with bisellium next",
    );

  const built = buildTree(repo, paths);
  if (typeof built === "string") return refuse(`why: ${built}; nothing committed or pushed`);
  if (built.changed.length === 0) return refuse(`why: nothing to land: every named path matches HEAD`);
  const odd = built.entries.filter((e) => !/^100(?:644|755) blob /.test(e));
  if (odd.length > 0) return refuse(`why: refusing: land carries regular files only, and ${odd.slice(0, 5).map((e) => clean(e.slice(e.indexOf("\t") + 1))).join(", ")} is not one; nothing committed or pushed`);
  const head = `records/land-${createHash("sha256").update(JSON.stringify([built.changed, built.entries])).digest("hex").slice(0, 12)}`;
  const ref = `refs/heads/${head}`;
  const command = `bisellium land ${argv.map((a) => quoted(a)).join(" ")}`;

  const tip = readRef(repo, ref);
  if (tip.kind === "error") return say(1, head, [`why: ${tip.reason}`]);
  let commit = tip.kind === "tip" ? tip.oid : undefined;
  if (commit === undefined) {
    const trailer = `Co-Authored-By: ${sella} (bisellium land) <noreply@anthropic.com>`;
    const made = git(repo, ["commit-tree", built.tree, "-p", "HEAD", "-m", title, ...(bodyFile === undefined ? [] : ["-F", bodyFile]), ...(past === undefined ? [] : ["-m", `Past check: ${past}`]), "-m", trailer]);
    if (made.status !== 0 || made.error !== undefined) return say(1, head, [`why: could not commit the records: ${clean(made.stderr.trim().split("\n")[0] ?? "")}`]);
    commit = made.stdout.trim();
  }
  if (tip.kind === "tip") {
    const carried = diffPaths(repo, TRUNK, ref);
    const beyond = carried === undefined ? undefined : carried.filter((p) => !landable(p, studioRel));
    if (beyond === undefined) return say(1, head, [`why: refusing: could not read what ${head} changes; nothing pushed`]);
    if (beyond.length > 0) return say(1, head, [`why: refusing: the existing ${head} changes ${beyond.slice(0, 5).map((p) => clean(p)).join(", ")}, outside the records land carries; nothing pushed`, `way past: git -C ${quoted(repo)} branch -D ${head}, then run this again`]);
  }
  const prior = identifyPr(repo, head);
  if (prior.kind === "held") return say(1, head, [`why: ${prior.reason}`]);
  if (prior.kind === "none") {
    const checked = checkCommit(repo, head, commit, studioRel, now);
    if ("error" in checked) return say(1, head, [`why: check could not run on the tree to land: ${checked.error}; nothing pushed`]);
    if (checked.blocks.length > 0) {
      if (past === undefined)
        return say(1, head, [
          `why: refusing: check blocks the tree this landing carries (${checked.blocks.length} blocking); nothing pushed`,
          ...checked.blocks.slice(0, 10).map((b) => `block: ${b}`),
          `way past: fix the finding, or rerun with --past-check "<reason>": the reason rides the commit and the PR, and CI's own officina check still judges the merge`,
        ]);
      console.log(`past-check: ${clean(past, 300)} (${checked.blocks.length} blocking; CI's own officina check still judges the merge)`);
    }
  }
  if (tip.kind !== "tip") {
    const created = git(repo, ["update-ref", ref, commit, ""]);
    if (created.status !== 0 || created.error !== undefined) return say(1, head, [`why: could not create ${head}: ${clean(created.stderr.trim().split("\n")[0] ?? "")}`]);
  }

  const ctx: Ctx = {
    repo,
    id: head.slice("records/".length),
    head,
    wt: repo,
    excludes: [],
    pollMs,
    maxPolls,
    log: (line) => console.log(clean(line, 1000)),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    own: built.changed,
    beforeMerge: codeOwnerPause(repo, head, command),
  };
  const result = await performLanding({ repo, studioRel }, ctx, head);
  if (result.lines.includes("state=QUEUE_TIMEOUT")) result.lines.push(...queueReport(repo, head, command));
  return say(result.ok ? 0 : 1, `${head} ${result.ok ? "landed" : "held"}`, [`carries: ${built.changed.map((p) => clean(p)).join(", ")}`, ...result.lines]);
}
