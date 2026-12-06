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
import { clean, git, mergeRefusal, readRef, readTip } from "./integrate.js";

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
  const branch = readTip(repo, id);
  if (branch.kind === "error") return { kind: "held", why: `${at}, but ${clean(branch.reason)}` };
  const parked = readRef(repo, parkedRef(id));
  if (parked.kind === "error") return { kind: "held", why: `${at}, but ${clean(parked.reason)}` };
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
