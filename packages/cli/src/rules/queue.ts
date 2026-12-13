/**
 * packages/cli/src/rules/queue.ts — W-333: `queue.shape`, block. The officina's `queue.yml` (the engineering and UI
 * queues, their lanes and ranked entries, and the halted, cut and deferred lists) is judged by the one reader
 * `next --all` reads it with (`readQueue`, queue.ts): each problem is one finding. Inert while the file is absent.
 * W-806: `queue.released`, block, unconditional: an opus whose record is done or halted (queue.ts `RELEASED`) ranked in a
 * queue's `next`, or named by a lane, is one finding each. Judged only on a file `queue.shape` passes.
 * Seam S2: `root` is the OFFICINA; reads only; never throws.
 */
import { parseFrontMatter } from "@bisellium/adapter-native";
import { readContainedRegularFile } from "@bisellium/commands/opus-model.js";
import type { Finding, RuleOpts } from "../check.js";
import { QUEUE_FILE, RELEASED, readQueue } from "../queue.js";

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

export function checkQueue(root: string, _opts: RuleOpts): Finding[] {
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
  return findings;
}
