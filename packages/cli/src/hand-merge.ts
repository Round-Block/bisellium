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
import { git } from "./integrate.js";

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
