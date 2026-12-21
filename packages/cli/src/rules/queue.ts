/**
 * packages/cli/src/rules/queue.ts — W-333: `queue.shape`, block. The officina's `queue.yml` (the engineering and UI
 * queues, their lanes and ranked entries, and the halted, cut and deferred lists) is judged by the one reader
 * `next --all` reads it with (`readQueue`, queue.ts): each problem is one finding. Inert while the file is absent.
 * W-806: `queue.released`, block, unconditional: an opus whose record is done or halted (queue.ts `RELEASED`) ranked in a
 * queue's `next`, or named by a lane, is one finding each. Judged only on a file `queue.shape` passes.
 * W-555: `queue.lanes`, advise, with `--repo` only: where the occupancy derived from the opera's live states (their opus
 * branches' records, queue.ts `liveState`) differs from the `lanes:` map, one finding each: an in-flight entry the map does
 * not name (it fills a lane, or no lane is free for it), a lane naming an opus done or halted on its branch, and a branch
 * record that cannot be read. The map is advisory (D-213 item 2); nothing here blocks.
 * Seam S2: `root` is the OFFICINA; reads only; never throws.
 */
import { parseFrontMatter } from "@bisellium/adapter-native";
import { readContainedRegularFile } from "@bisellium/commands/opus-model.js";
import type { Finding, RuleOpts } from "../check.js";
import { realpathSync } from "node:fs";
import { isAbsolute, relative } from "node:path";
import { QUEUE_FILE, RELEASED, branchStates, laneOccupancy, liveState, readQueue, type QueueFile } from "../queue.js";

/** The state an opus record names, or undefined when the record cannot be read (opus.parse and queue.shape speak for that). */
function stateOf(root: string, opus: string): string | undefined {
  // the id passed readQueue's isId (ID_RE, no ".."); the read is the shared containment helper's, under opera/
  const rel = `opera/${opus}.md`;
  try {
    const read = readContainedRegularFile(root, rel, "opera");
    if ("error" in read) return undefined;
    const data = parseFrontMatter<Record<string, unknown>>(read.bytes.toString("utf8"), rel).data;
    return typeof data["state"] === "string" ? data["state"] : undefined;
  } catch {
    return undefined;
  }
}

/** W-555: the officina's path inside `repo` ("" at its top), or undefined when it is outside it or either cannot be resolved. */
function studioIn(root: string, repo: string): string | undefined {
  try {
    const rel = relative(realpathSync(repo), realpathSync(root)).split("\\").join("/");
    return rel.startsWith("..") || isAbsolute(rel) ? undefined : rel;
  } catch {
    return undefined;
  }
}

/** W-555: `queue.lanes`: where the derived occupancy and the `lanes:` map disagree (advise; see the header). */
function laneAdvisories(root: string, repo: string, file: QueueFile): Finding[] {
  const studioRel = studioIn(root, repo);
  if (studioRel === undefined) return [];
  const branch = branchStates(repo, studioRel);
  const main = (opus: string): string | undefined => stateOf(root, opus);
  const live = liveState(main, branch);
  const out: string[] = [];
  const asked = [...new Set(file.queues.flatMap((q) => [...q.next.map((e) => e.opus), ...q.lanes.flatMap(([, o]) => (o === undefined ? [] : [o]))]))];
  for (const opus of asked) {
    const b = branch(opus);
    if (b.kind === "error") out.push(`${b.why}: the lanes read ${opus}'s master record (D-213)`);
  }
  for (const q of file.queues)
    for (const [lane, opus] of q.lanes) {
      if (opus === undefined) continue;
      const m = main(opus);
      const l = live(opus);
      if ((m === undefined || !RELEASED.has(m)) && l !== undefined && RELEASED.has(l)) out.push(`lane ${lane} of queue ${q.id} names ${opus}, which is ${l} on opus/${opus}: the lane is idle; set it to ~ (D-213)`);
    }
  for (const t of laneOccupancy(file, live)) {
    if (t.filled !== undefined) out.push(`lane ${t.lane} of queue ${t.queue} names ${t.filled.named ?? "~"}, but ${t.busy} (#${t.filled.rank}) is ${live(t.busy!)} and fills it: lanes: is advisory, the occupancy is derived from the opera's states (D-213)`);
    if (t.over !== undefined) out.push(`${t.busy} (#${t.over.rank}) is ${live(t.busy!)} and no lane of queue ${t.queue} is free for it: ${t.over.inFlight} busy for ${t.over.lanes} lanes (D-213)`);
  }
  return out.map((message) => ({ rule: "queue.lanes", level: "advise", where: QUEUE_FILE, message }));
}

export function checkQueue(root: string, opts: RuleOpts): Finding[] {
  const read = readQueue(root);
  if (read.kind === "held") return read.problems.map((message) => ({ rule: "queue.shape", level: "block", where: QUEUE_FILE, message }));
  if (read.kind === "absent") return [];
  const findings: Finding[] = [];
  const released = (opus: string): string | undefined => {
    const s = stateOf(root, opus);
    return s !== undefined && RELEASED.has(s) ? s : undefined;
  };
  for (const q of read.file.queues) {
    q.next.forEach((e, i) => {
      const s = released(e.opus);
      if (s !== undefined)
        findings.push({ rule: "queue.released", level: "block", where: QUEUE_FILE, message: `queue ${q.id} next #${i + 1} ranks ${e.opus}, which is ${s}: ${s === "done" ? "remove its line" : "move its line to halted:"} (done and halt do this)` });
    });
    for (const [lane, opus] of q.lanes) {
      const s = opus === undefined ? undefined : released(opus);
      if (s !== undefined) findings.push({ rule: "queue.released", level: "block", where: QUEUE_FILE, message: `lane ${lane} of queue ${q.id} holds ${opus}, which is ${s}: set the lane to ~` });
    }
  }
  if (opts.repo !== undefined) findings.push(...laneAdvisories(root, opts.repo, read.file));
  return findings;
}
