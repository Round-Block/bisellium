/**
 * W-787 (D-289 (a) and amendment 2; route 2210): a Patron hand merge stands in for a GitHub PR.
 *
 * The switch is `integration: { hand_merge: { decision: D-<n>, kill_when: W-<n> } }` in bisellium.yml (`readHandMerge`,
 * the one reader). Absent, it is off and every reader keeps the GitHub route; malformed, it is off and `check` blocks
 * (hand_merge.switch). Its kill_when is the opus whose landing ends the route (W-769, the forge canary): once that record
 * is done, `check` blocks until the switch is removed.
 *
 * A hand merge is a two-parent commit on master's first-parent line whose subject is one of the two forms
 * `handSubject` recognises; it names the opera it lands, a series in landing order (top layer last). It lands opus/<id>
 * when the opus's own tip is an ancestor of the merge's second parent and not of its first, and the top layer's tip is the
 * second parent itself. The reader needs the opus's tip: refs/heads/opus/<id>, or, once the hand cleanup has removed the
 * branch (D-021: done writes the record only with the branch gone), the tip it parked at refs/hand-merged/<id>. With
 * neither (a fresh clone of the one master), it holds and never settles.
 */
import { createHash } from "node:crypto";
import { closeSync, constants, openSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sourceTreeHash } from "@bisellium/shim";
import { editOpusFrontMatter } from "@bisellium/commands/frontmatter.js";
import { ensureRealDirectory } from "@bisellium/commands/ids.js";
import { readContainedRegularFile } from "@bisellium/commands/opus-model.js";
import { diffPaths, recordOnly } from "../../../scripts/ci-scope.mjs";
import { clean, git, mergeRefusal, opusWorktree, readRef, readTip, type StepResult, type TipRead } from "./integrate.js";

type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => typeof v === "object" && v !== null && !Array.isArray(v);
const TRUNK = "refs/heads/master";
const OPUS_ID = /^W-[1-9][0-9]{0,8}$/;
const DECISION_ID = /^D-[1-9][0-9]{0,8}$/;
const short = (sha: string): string => sha.slice(0, 12);

export type HandSwitch = { on: false; problem?: string } | { on: true; decision: string; killWhen: string; problem?: undefined };

/** The switch, read strictly: exactly the two keys, a decision id and an opus id. */
export function readHandMerge(manifest: unknown): HandSwitch {
  const integration = isDict(manifest) ? manifest["integration"] : undefined;
  const v = isDict(integration) ? integration["hand_merge"] : undefined;
  if (v === undefined) return { on: false };
  const shape = "integration.hand_merge must be exactly { decision: D-<n>, kill_when: W-<n> }";
  if (!isDict(v) || Object.keys(v).sort().join(",") !== "decision,kill_when") return { on: false, problem: shape };
  const decision = v["decision"];
  const killWhen = v["kill_when"];
  if (typeof decision !== "string" || !DECISION_ID.test(decision) || typeof killWhen !== "string" || !OPUS_ID.test(killWhen)) return { on: false, problem: shape };
  return { on: true, decision, killWhen };
}

/**
 * The two subject forms a hand merge is read from; every other subject is not a hand merge (a limit, D-085 D):
 * `merge: D-<n> series (W-<a>, W-<b>[, …]) as one sha` (two or more distinct ids, top layer last) and `merge: W-<a> (D-<n>)`.
 */
export function handSubject(subject: string): { decision: string; ids: string[] } | undefined {
  const series = /^merge: (D-[1-9][0-9]{0,8}) series \((W-[1-9][0-9]{0,8}(?:, W-[1-9][0-9]{0,8})+)\) as one sha$/.exec(subject);
  if (series !== null) {
    const ids = series[2]!.split(", ");
    return new Set(ids).size === ids.length ? { decision: series[1]!, ids } : undefined;
  }
  const one = /^merge: (W-[1-9][0-9]{0,8}) \((D-[1-9][0-9]{0,8})\)$/.exec(subject);
  return one === null ? undefined : { decision: one[2]!, ids: [one[1]!] };
}

export interface HandMerge {
  sha: string;
  first: string;
  second: string;
  decision: string;
  ids: string[];
}

/** Every hand merge on master's first-parent line, newest first; none when master does not exist. */
export function handMerges(repo: string): { merges: HandMerge[] } | { error: string } {
  const has = git(repo, ["show-ref", "--verify", "-q", TRUNK]);
  if (has.error === undefined && has.status === 1) return { merges: [] };
  if (has.error !== undefined || has.status !== 0) return { error: `git could not read ${TRUNK} (exit ${has.status ?? "unknown"})` };
  const r = git(repo, ["log", "--first-parent", "--merges", "--format=%H %P%x09%s", TRUNK, "--"]);
  if (r.error !== undefined || r.status !== 0) return { error: `git could not list master's first-parent merges (exit ${r.status ?? "unknown"})` };
  const merges: HandMerge[] = [];
  for (const line of r.stdout.split("\n")) {
    const tab = line.indexOf("\t");
    if (tab < 0) continue;
    const shas = line.slice(0, tab).split(" ");
    const read = handSubject(line.slice(tab + 1));
    if (read === undefined || shas.length !== 3) continue;
    merges.push({ sha: shas[0]!, first: shas[1]!, second: shas[2]!, ...read });
  }
  return { merges };
}

export type HandLanded = { kind: "landed"; merge: HandMerge; tip: string; parked: boolean; top: string; layer: number };
/** Where the hand cleanup parks a landed opus's tip when it deletes the branch. */
export const parkedRef = (id: string): string => `refs/hand-merged/${id}`;
export type HandRead = { kind: "off" } | { kind: "none" } | { kind: "held"; why: string } | HandLanded;

const isAncestor = (repo: string, a: string, b: string): boolean | undefined => {
  const r = git(repo, ["merge-base", "--is-ancestor", a, b]);
  return r.error === undefined && r.status === 0 ? true : r.error === undefined && r.status === 1 ? false : undefined;
};

/** A ref that git's show-ref reads, three ways: present, absent (exit 1 and silent), or unreadable (a dangling or broken ref). */
function showRef(repo: string, ref: string): "present" | "absent" | { error: string } {
  const r = git(repo, ["show-ref", "--verify", "-q", ref]);
  if (r.error === undefined && r.status === 0) return "present";
  if (r.error === undefined && r.status === 1 && r.stderr.trim() === "") return "absent";
  return { error: `cannot read ${ref}: ${r.error !== undefined ? clean(r.error.message) : clean(r.stderr.trim().split("\n")[0] ?? "") || `exit ${r.status ?? "unknown"}`}` };
}

/**
 * The one boundary every hand path reads (route 2277, Sol build review 1 finding 1): each git input the hand path uses,
 * read three ways (a tip, absent, or an error): the branch, the parked ref, the worktree list, the remote-tracking ref and
 * the done ref. The first failure is returned with its call; `readHandLanding` holds on it, and `handCleanup` reads it again
 * before it writes, so neither discovery nor cleanup reads an unreadable input as an absent one.
 */
type Read3 = Exclude<TipRead, { kind: "error" }>;
function readHandGit(repo: string, id: string): { branch: Read3; parked: Read3 } | { error: string } {
  const branch = readTip(repo, id);
  if (branch.kind === "error") return { error: clean(branch.reason) };
  const parked = readRef(repo, parkedRef(id));
  if (parked.kind === "error") return { error: clean(parked.reason) };
  if (!opusWorktree(repo, id).listed) return { error: "git worktree list failed" };
  for (const ref of [`refs/remotes/origin/opus/${id}`, `refs/heads/chore/done-${id}`]) {
    const read = showRef(repo, ref);
    if (typeof read === "object") return read;
  }
  return { branch, parked };
}

/** Whether a hand merge on master lands opus/<id>: off (no switch), none (no hand merge names it), held (named, not tied), landed. */
export function readHandLanding(repo: string, manifest: unknown, id: string): HandRead {
  const sw = readHandMerge(manifest);
  if (!sw.on) return { kind: "off" };
  const listed = handMerges(repo);
  if ("error" in listed) return { kind: "held", why: listed.error };
  const naming = listed.merges.filter((m) => m.decision === sw.decision && m.ids.includes(id));
  if (naming.length === 0) return { kind: "none" };
  if (naming.length > 1) return { kind: "held", why: `more than one hand merge on master names ${id} (${naming.map((m) => short(m.sha)).join(", ")}): ambiguous` };
  const m = naming[0]!;
  const at = `the hand merge ${short(m.sha)} (${m.decision}) names ${id}`;
  const git3 = readHandGit(repo, id);
  if ("error" in git3) return { kind: "held", why: `${at}, but ${git3.error}` };
  const { branch, parked } = git3;
  if (branch.kind === "tip" && parked.kind === "tip" && branch.oid !== parked.oid) return { kind: "held", why: `${at}, but opus/${id} ${short(branch.oid)} is not its parked tip ${short(parked.oid)} (${parkedRef(id)})` };
  const tip = branch.kind === "tip" ? branch : parked;
  if (tip.kind === "absent") return { kind: "held", why: `${at}, but neither refs/heads/opus/${id} nor ${parkedRef(id)} is here: only its own tip ties it to the merge (fetch it from the agent clone, D-289 (e)); nothing is settled` };
  const inSecond = isAncestor(repo, tip.oid, m.second);
  if (inSecond === undefined) return { kind: "held", why: `${at}, but git could not compare opus/${id} with the merged head ${short(m.second)}` };
  if (!inSecond) return { kind: "held", why: `${at}, but opus/${id} ${short(tip.oid)} is not part of its merged head ${short(m.second)}` };
  const inFirst = isAncestor(repo, tip.oid, m.first);
  if (inFirst === undefined) return { kind: "held", why: `${at}, but git could not compare opus/${id} with master before it ${short(m.first)}` };
  if (inFirst) return { kind: "held", why: `${at}, but opus/${id} ${short(tip.oid)} was already on master before it: the merge does not land it` };
  const top = m.ids[m.ids.length - 1]!;
  if (id === top && tip.oid !== m.second) return { kind: "held", why: `${at} as its top layer, but opus/${id} ${short(tip.oid)} is not the merged head ${short(m.second)}: a top layer is merged at its exact tip (D-289 (a))` };
  return { kind: "landed", merge: m, tip: tip.oid, parked: branch.kind === "absent", top, layer: m.ids.indexOf(id) + 1 };
}

/**
 * The cleanup rung of a hand-landed opus (D-289 (a): no PR to re-read, nothing fetched): its worktree is removed when clean,
 * its tip parked at refs/hand-merged/<id> and the branch deleted by compare-and-swap, and a remote-tracking opus/<id>
 * deleted. Each step re-reads; a dirty worktree, a parked ref naming another tip or a failed git write holds.
 */
export function handCleanup(repo: string, id: string, read: HandLanded): StepResult {
  const out: string[] = [];
  const stop = (why: string): StepResult => ({ ok: false, lines: [...out, `why: ${why}`] });
  // the boundary read first, before any write: the branch or the parked ref must still name the tip the landing was read at
  const now = readHandGit(repo, id);
  if ("error" in now) return stop(`${now.error}; nothing is removed`);
  const moved = (t: Read3): boolean => t.kind === "tip" && t.oid !== read.tip;
  if ((now.branch.kind === "absent" && now.parked.kind === "absent") || moved(now.branch) || moved(now.parked)) return stop(`opus/${id} or ${parkedRef(id)} no longer names the read tip ${short(read.tip)}; nothing is deleted`);
  const { dir, entry, listed } = opusWorktree(repo, id);
  if (!listed) return stop("git worktree list failed; nothing is removed");
  // route 2235 (Sol spec-2 finding 1): .worktrees/<id> is absent or registered for refs/heads/opus/<id>; any other holds
  if (entry !== undefined && entry.branch !== `refs/heads/opus/${id}`) return stop(`.worktrees/${id} is registered for ${entry.branch === undefined ? "a detached HEAD" : clean(entry.branch)}, not refs/heads/opus/${id}; nothing is removed`);
  if (entry !== undefined) {
    const status = git(dir, ["status", "--porcelain"]);
    if (status.error !== undefined || status.status !== 0) return stop(`git status failed in .worktrees/${id}; nothing is removed`);
    if (status.stdout.trim() !== "") return stop(`.worktrees/${id} has uncommitted changes; commit or remove them, then rerun`);
    const removed = git(repo, ["worktree", "remove", dir]);
    if (removed.error !== undefined || removed.status !== 0) return stop(`git worktree remove .worktrees/${id} failed: ${clean(removed.stderr)}`);
    out.push(`worktree: removed .worktrees/${id}`);
  } else out.push("worktree: none");
  const branch = readTip(repo, id);
  if (branch.kind === "error") return stop(clean(branch.reason));
  if (branch.kind === "tip") {
    if (branch.oid !== read.tip) return stop(`opus/${id} moved to ${short(branch.oid)} since the read ${short(read.tip)}`);
    const prior = readRef(repo, parkedRef(id));
    if (prior.kind === "error") return stop(clean(prior.reason));
    if (prior.kind === "tip" && prior.oid !== read.tip) return stop(`${parkedRef(id)} names ${short(prior.oid)}, not opus/${id}'s tip ${short(read.tip)}`);
    const park = git(repo, ["update-ref", parkedRef(id), read.tip, prior.kind === "tip" ? prior.oid : ""]);
    if (park.error !== undefined || park.status !== 0) return stop(`could not park opus/${id}'s tip at ${parkedRef(id)}: ${clean(park.stderr)}`);
    const dropped = git(repo, ["update-ref", "-d", `refs/heads/opus/${id}`, read.tip]);
    if (dropped.error !== undefined || dropped.status !== 0) return stop(`could not delete opus/${id}: ${clean(dropped.stderr)}`);
    out.push(`branch: opus/${id} ${short(read.tip)} parked at ${parkedRef(id)} and deleted`);
  } else out.push(`branch: none (parked at ${parkedRef(id)})`);
  const tracking = readRef(repo, `refs/remotes/origin/opus/${id}`);
  if (tracking.kind === "error") return stop(clean(tracking.reason));
  if (tracking.kind === "tip") {
    const dropped = git(repo, ["update-ref", "-d", `refs/remotes/origin/opus/${id}`, tracking.oid]);
    if (dropped.error !== undefined || dropped.status !== 0) return stop(`could not delete origin/opus/${id}: ${clean(dropped.stderr)}`);
    out.push(`remote-tracking: origin/opus/${id} deleted`);
  }
  out.push(`nothing fetched or pushed; no PR read (${read.merge.decision}: the hand merge ${short(read.merge.sha)} stands in for it)`);
  return { ok: true, lines: out };
}

/**
 * `done`'s merge reader (W-123's seam): a hand merge that lands the opus settles it; one that names it but holds refuses; else GitHub's.
 * The reader answers at the seam (brief:53, :66). A tied tip stays in master's history through the merge's second parent, so a parked ref
 * deleted after this read leaves the done record true. No verb deletes it (brief:57). A ref another process writes after the last read is
 * not a listed input (brief:86-87). The git writes are compare-and-swap (brief:57, :61). handDone takes the rung's last reads of the worktree list, the remote-tracking ref and the done ref (route 2292).
 */
export function handMergeRefusal(repo: string, id: string, manifest?: unknown): string | undefined {
  const read = readHandLanding(repo, manifest, id);
  if (read.kind === "landed") return undefined;
  if (read.kind === "held") return read.why;
  return mergeRefusal(repo, id);
}

/** A record's front matter as the caller reads it from the officina's working tree (next passes its own reader), or undefined. */
export type RecordRead = (id: string) => Dict | undefined;

/** Why a record's automated `gates` do not all certify `tree` (passed, certifying it, with evidence), or undefined. */
export function gatesCertify(rec: Dict | undefined, gates: string[], tree: string, who: string): string | undefined {
  const p = isDict(rec?.["probationes"]) ? (rec["probationes"] as Dict) : {};
  for (const gate of gates) {
    const g = p[gate];
    if (!isDict(g) || g["status"] !== "passed" || g["certifies"] !== tree || typeof g["evidence"] !== "string") return `${who}'s ${gate} gate is not passed at ${tree.slice(0, 17)}`;
  }
  return undefined;
}

/**
 * The source tree a hand-landed opus is certified at: the hand merge's own (`tree:<hex>`), while master's first-parent line
 * since it stands (`chainHold`). Records are read through `record`, the caller's reader of the officina's working tree; logs
 * from `studioAbs`.
 */
export function handTree(repo: string, studioRel: string, studioAbs: string, excludes: string[], manifest: unknown, gates: string[], read: HandLanded, record: RecordRead): { tree: string } | { why: string } {
  let tree: string;
  try {
    tree = `tree:${sourceTreeHash(repo, excludes, read.merge.sha)}`;
  } catch {
    return { why: `could not hash the hand merge ${short(read.merge.sha)}'s source tree` };
  }
  const why = chainHold(repo, studioRel, studioAbs, excludes, manifest, gates, read.merge.sha, record);
  return why === undefined ? { tree } : { why };
}

/**
 * Why master's first-parent line since the hand merge `from` does not stand, or undefined (W-793, D-289 amendment 15; route
 * 2350, meet 2351). Walked oldest first: a records-only commit is skipped; a plain (one-parent) source commit is pending; a
 * hand merge under the switch's decision whose top layer's gates, on its working record, certify that merge's own source tree
 * with kept logs (`topCertificate`, the file check `recordSeries` applies; route 2219 item 1a) clears every commit pending
 * before it, since its certified tree contains them; any other two-parent commit, and a hand merge whose certificate does not
 * stand, holds at once; a commit still pending at the end holds, naming the first. `next`'s done (`handTree`) and `check`'s
 * hand_merge.uncovered read this one walk.
 */
export function chainHold(repo: string, studioRel: string, studioAbs: string, excludes: string[], manifest: unknown, gates: string[], from: string, record: RecordRead): string | undefined {
  const listed = git(repo, ["rev-list", "--first-parent", "--parents", "--reverse", `${from}..${TRUNK}`]);
  if (listed.error !== undefined || listed.status !== 0) return `could not list master's commits since the hand merge ${short(from)}`;
  const merges = handMerges(repo);
  if ("error" in merges) return merges.error;
  const sw = readHandMerge(manifest);
  const plain = `master's source changed since the hand merge ${short(from)} at`;
  let pending: string | undefined;
  for (const row of listed.stdout.split("\n").filter((l) => l !== "")) {
    const [sha = "", parent = "", ...others] = row.split(" ");
    const paths = diffPaths(repo, parent, sha);
    if (paths === undefined) return `could not read what ${short(sha)} changed on master`;
    if (recordOnly(paths, studioRel)) continue;
    const later = merges.merges.find((m) => m.sha === sha && sw.on && m.decision === sw.decision);
    if (later === undefined && others.length === 0) {
      // a plain source commit: pending until a later certified hand merge covers it
      pending ??= sha;
      continue;
    }
    if (later === undefined) return `${plain} ${short(sha)}, which is not a hand merge: no kept certificate covers it`;
    let at: string;
    try {
      at = `tree:${sourceTreeHash(repo, excludes, sha)}`;
    } catch {
      return `could not hash the hand merge ${short(sha)}'s source tree`;
    }
    const top = later.ids[later.ids.length - 1]!;
    const kept = topCertificate(studioAbs, record(top), gates, at, top);
    if ("why" in kept) return `${plain} the hand merge ${short(sha)}, and ${kept.why}`;
    pending = undefined;
  }
  return pending === undefined ? undefined : `${plain} ${short(pending)}, which is not a hand merge: no kept certificate covers it`;
}

const esc = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Why a top layer's certificate at `tree` does not stand, or its kept logs with their sha256: every automated gate passed at
 * `tree` on its working record (`gatesCertify`) with evidence `ci/<top>-<gate>-<hex>.log`, a readable regular file under ci/.
 * `recordSeries` and `handTree`'s chain apply this one check (route 2219 item 1a).
 */
export function topCertificate(studioAbs: string, rec: Dict | undefined, gates: string[], tree: string, top: string): { sources: Map<string, { evidence: string; digest: string }> } | { why: string } {
  const bad = gatesCertify(rec, gates, tree, top);
  if (bad !== undefined) return { why: bad };
  const sources = new Map<string, { evidence: string; digest: string }>();
  for (const gate of gates) {
    const evidence = ((rec!["probationes"] as Dict)[gate] as Dict)["evidence"] as string;
    if (!new RegExp(`^ci/${esc(top)}-${esc(gate)}-[0-9a-f]+\\.log$`).test(evidence)) return { why: `${top}'s ${gate} gate records no evidence of the form ci/${top}-${gate}-<hex>.log` };
    const file = readContainedRegularFile(studioAbs, evidence, "ci");
    if ("error" in file) return { why: `${top}'s ${gate} evidence ${evidence} is not a readable regular file` };
    sources.set(gate, { evidence, digest: createHash("sha256").update(file.bytes).digest("hex") });
  }
  return { sources };
}

/**
 * D-289 amendment 2: a lower layer of a hand-merged series takes its top layer's certificate. For each automated gate, the
 * top layer's certificate must stand (`topCertificate`); then this opus's `ci/<id>-<gate>-<tree hex>.log` is written naming
 * that log, its sha256 and the gap (the Patron's merge-time ci kept no log), and the record's gate moves to it.
 * The gate's earlier evidence, when it names another log, is never edited: the record names it as `supersedes`.
 */
export function recordSeries(studioAbs: string, id: string, gates: string[], tree: string, read: HandLanded, record: RecordRead, recordPath: string): { lines: string[] } | { why: string } {
  if (id === read.top) return { why: `${id} is the series' top layer: its own gates must certify the hand merge's source tree` };
  const kept = topCertificate(studioAbs, record(read.top), gates, tree, read.top);
  if ("why" in kept) return { why: `the top layer's certificate does not stand: ${kept.why}` };
  const own = record(id);
  if (own === undefined) return { why: `opera/${id}.md cannot be read` };
  const sources = kept.sources;
  const ci = ensureRealDirectory(studioAbs, "ci");
  const ownGates = isDict(own["probationes"]) ? (own["probationes"] as Dict) : {};
  const series = `${read.merge.decision} series ${read.merge.ids.join(", ")}`;
  const name = (gate: string): string => `${id}-${gate}-${tree.slice(5)}.log`;
  const earlier = (gate: string): string | undefined => {
    const prior = isDict(ownGates[gate]) ? (ownGates[gate] as Dict) : undefined;
    return typeof prior?.["evidence"] === "string" ? (prior["evidence"] as string) : undefined;
  };
  // route 2235 (Sol spec-2 finding 2): every destination is proven absent, and no earlier evidence names it, before any write
  for (const gate of gates) {
    const dest = `ci/${name(gate)}`;
    if (earlier(gate) === dest) return { why: `${id}'s ${gate} gate already names ${dest}, the series certificate's own name: nothing is written (an earlier log is never edited)` };
    const there = readContainedRegularFile(studioAbs, dest, "ci");
    if (!("error" in there) || there.code !== "ENOENT") return { why: `${dest} ${"error" in there ? `cannot be read as absent (${there.code ?? "no error code"})` : "already exists"}; nothing is written (an earlier log is never edited)` };
  }
  const out: string[] = [];
  const written = new Map<string, { evidence: string; supersedes?: string }>();
  for (const gate of gates) {
    const src = sources.get(gate)!;
    const prior = isDict(ownGates[gate]) ? (ownGates[gate] as Dict) : undefined;
    const priorEvidence = earlier(gate);
    const supersedes = priorEvidence;
    const priorLine = supersedes === undefined ? `supersedes: none (no ${gate} log was recorded for ${id})` : `supersedes: ${supersedes} (${typeof prior?.["status"] === "string" ? prior["status"] : "unstated"} at ${typeof prior?.["certifies"] === "string" ? prior["certifies"] : "an unstated tree"}; never edited)`;
    // route 2219 item 1b: the named gap (route 2210 item 2), carried on every series certificate, never backfilled
    const gap = `gap: the Patron's merge-time ci for ${read.merge.sha} kept no log (route 2210 item 2; not backfilled)`;
    const body = [`certifies: ${tree}`, `command: series certificate (D-289 amendment 2): ${read.top}'s ${gate} gate ${src.evidence} sha256:${src.digest}, the top layer of the hand merge ${read.merge.sha} (${series}; ${id} is layer ${read.layer})`, gap, "exit code: 0", priorLine, ""].join("\n");
    // O_EXCL: an existing file is never opened, so never truncated (EEXIST); O_NOFOLLOW: a planted symlink is refused (ELOOP)
    let fd: number;
    try {
      fd = openSync(join(ci, name(gate)), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o666);
    } catch (e) {
      return { why: `ci/${name(gate)} could not be created (${(e as NodeJS.ErrnoException).code ?? "no error code"}); it is never truncated, and the record is not edited${out.length > 0 ? ` (written before it: ${[...written.values()].map((x) => x.evidence).join(", ")})` : ""}` };
    }
    try {
      writeFileSync(fd, body);
    } finally {
      closeSync(fd);
    }
    written.set(gate, { evidence: `ci/${name(gate)}`, ...(supersedes === undefined ? {} : { supersedes }) });
    out.push(`certificate: ${gate} ci/${name(gate)} from ${src.evidence}${supersedes === undefined ? "" : `, superseding ${supersedes}`}`);
  }
  editOpusFrontMatter(recordPath, (doc) => {
    for (const [gate, w] of written) {
      doc.setIn(["probationes", gate, "status"], "passed");
      doc.setIn(["probationes", gate, "evidence"], w.evidence);
      doc.setIn(["probationes", gate, "certifies"], tree);
      if (w.supersedes !== undefined) doc.setIn(["probationes", gate, "supersedes"], w.supersedes);
    }
    return undefined;
  });
  return { lines: [`certificate: the series certificate of ${read.top} at ${tree} (${series})`, ...out] };
}
