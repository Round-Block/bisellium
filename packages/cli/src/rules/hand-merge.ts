/**
 * `checkHandMerge` (W-787, D-289; route 2210 item 3). `hand_merge.switch`, block: the switch
 * `integration.hand_merge` is malformed; its kill_when names no record, or a done one (the route has expired: remove the
 * switch); or, with `--repo`, a hand merge on master names an opus of this officina that is not done while the switch is
 * missing, so `next` reads no hand merge and none of them can close (a missing switch fails loud). `hand_merge.open`,
 * advise: with the switch on, each opus of this officina a hand merge on master names and whose record is not done, so the
 * closeout stays listed on every check until the last done. Advise, not block: every `check` the closeout route runs before
 * each done, and every light gate, would stop on it. An id with no record here is another officina's and is skipped.
 * `hand_merge.uncovered`, advise (W-793, D-289 amendment 15 (g)): with `--repo` and the switch on, a hand merge naming open
 * opera whose first-parent line since it does not stand (`chainHold`, the walk next's done reads: a direct source commit on
 * master that no later certified hand merge covers, or a later hand merge whose certificate does not stand) is named with
 * its open ids. Advise, not block: the ci that certifies the covering hand merge runs `check` itself.
 */
import { realpathSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { listMd, readFront } from "@bisellium/adapter-native";
import { effectiveProbationes } from "@bisellium/commands/opus-model.js";
import { readSourceExcludes } from "@bisellium/commands/verdict.js";
import type { Finding, RuleOpts } from "../check.js";
import { chainHold, handMerges, readHandMerge, type HandMerge } from "../hand-merge.js";

type Dict = Record<string, unknown>;

/** Every readable opera record's front matter by id, read as delta-review reads lessons: listMd, then readFront. */
function opusRecords(root: string): Map<string, Dict> | undefined {
  let files: string[];
  try {
    files = listMd(join(root, "opera"));
  } catch {
    return undefined;
  }
  const records = new Map<string, Dict>();
  for (const p of files) {
    try {
      const data = readFront<Dict>(p).data;
      records.set(basename(p, ".md"), typeof data === "object" && data !== null ? data : {});
    } catch {
      // an unreadable record is another rule's finding; here it reads as absent
    }
  }
  return records;
}

/** The automated gates of the named records' kinds, as next's handGates counts them (the manifest's, plus a UI opus's own). */
function automatedOf(manifest: unknown, records: (Dict | undefined)[]): string[] {
  const declared = typeof manifest === "object" && manifest !== null && Array.isArray((manifest as Dict)["probationes"]) ? ((manifest as Dict)["probationes"] as { id: string; name: string; kind: string }[]) : [];
  return [...new Set(records.flatMap((rec) => effectiveProbationes(rec?.["kind"], declared).probationes.filter((p) => p.kind === "automated").map((p) => p.id)))];
}

export function checkHandMerge(root: string, opts: RuleOpts): Finding[] {
  const out: Finding[] = [];
  const block = (where: string, message: string): Finding => ({ rule: "hand_merge.switch", level: "block", where, message });
  const sw = readHandMerge(opts.manifest);
  const records = opusRecords(root);
  if (records === undefined) return [block("opera/", "opera/ cannot be listed, so no hand merge or kill_when can be read against its records")];
  const stateOf = (id: string): string | undefined => {
    const rec = records.get(id);
    return rec === undefined ? undefined : typeof rec["state"] === "string" ? rec["state"] : "";
  };
  if (sw.problem !== undefined) out.push(block("bisellium.yml#integration.hand_merge", `${sw.problem}; next reads no hand merge (W-787)`));
  if (sw.on) {
    const kill = stateOf(sw.killWhen);
    if (kill === undefined) out.push(block("bisellium.yml#integration.hand_merge", `kill_when names ${sw.killWhen}, which has no readable record`));
    else if (kill === "done") out.push(block("bisellium.yml#integration.hand_merge", `${sw.killWhen} is done: the ${sw.decision} route has expired; remove integration.hand_merge (its kill_when)`));
  }
  if (opts.repo === undefined) return out;
  const listed = handMerges(opts.repo);
  if ("error" in listed) return [...out, block("master", `${listed.error}; no hand merge can be read`)];
  // route 2277 (Sol build review 1, finding 3): one advisory per open opus, however many merges name it
  const opened = new Map<string, HandMerge[]>();
  for (const m of listed.merges) {
    if (sw.on && m.decision !== sw.decision) continue;
    const open = m.ids.filter((id) => {
      const state = stateOf(id);
      return state !== undefined && state !== "done";
    });
    if (open.length === 0) continue;
    if (!sw.on)
      out.push(block("opera/", `the hand merge ${m.sha.slice(0, 12)} on master (${m.decision}) names ${open.join(", ")}, not done, and integration.hand_merge is ${sw.problem === undefined ? "missing" : "malformed"}: next reads no hand merge, so none of them can close (W-787)`));
    else for (const id of open) opened.set(id, [...(opened.get(id) ?? []), m]);
  }
  // the id opens the message, not a path: `where` names the folder (a display string is never joined onto a path)
  for (const [id, merges] of opened) {
    const [only] = merges;
    const message =
      merges.length === 1 && only !== undefined
        ? `${id} is landed by the hand merge ${only.sha.slice(0, 12)} (${only.decision}) and not done: bisellium next ${id} names its done`
        : `${id} is named by more than one hand merge on master (${merges.map((m) => m.sha.slice(0, 12)).join(", ")}; ${sw.on ? sw.decision : ""}) and not done: bisellium next holds it as ambiguous`;
    out.push({ rule: "hand_merge.open", level: "advise", where: "opera/", message });
  }
  // W-793: each hand merge's open ids (an id two merges name is the ambiguous advisory's), walked as next's done walks them,
  // over the exclude list next's gather passes to handTree (the repository and the studio each read through realpath)
  const excludes = readSourceExcludes(opts.manifest as Parameters<typeof readSourceExcludes>[0]);
  if (!sw.on || "error" in excludes) return out;
  let studioRel: string;
  try {
    studioRel = relative(realpathSync(opts.repo), realpathSync(root)).split("\\").join("/");
  } catch {
    return out; // an unresolvable path: check reads no hand merge's line (a stated limit)
  }
  for (const m of listed.merges) {
    if (m.decision !== sw.decision) continue;
    const ids = m.ids.filter((id) => opened.get(id)?.length === 1);
    if (ids.length === 0) continue;
    const gates = automatedOf(opts.manifest, ids.map((id) => records.get(id)));
    const why = chainHold(opts.repo, studioRel, root, [studioRel, ".bisellium", ...excludes.excludes], opts.manifest, gates, m.sha, (id) => records.get(id));
    if (why !== undefined) out.push({ rule: "hand_merge.uncovered", level: "advise", where: "opera/", message: `${ids.join(", ")}, landed by the hand merge ${m.sha.slice(0, 12)} (${m.decision}), cannot close: ${why} (W-793)` });
  }
  return out;
}
