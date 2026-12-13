/**
 * packages/cli/src/queue-release.ts — W-806: the one writer of `queue.yml`'s release. `done` removes the opus's ranked
 * line and sets the lane holding it to `~`; `halt` moves the line to the end of `halted:` and sets the lane to `~`. So the
 * done or halt that releases an opus leaves no line `queue.released` refuses, in the same write (and, for `next`'s done
 * perform, in the same commit).
 *
 * The edit is a splice of the very text `readQueue` passed, at the source ranges its own parser reports: every byte
 * outside the entry's line and the lane's value is kept (a re-render of the document would re-indent comment lines).
 * Comment lines are kept in place; a comment on the entry's own line travels with it. The `folded:` list and `next_ts`
 * are part of the entry: dropped with it on done, moved with it on halt. The result is judged again by `judgeQueue` and
 * must read as exactly the planned change, or nothing is written. Nothing is planned for an opus no queue ranks.
 * Seam: lifecycle's `runDone` and `runHalt` take `planRelease` as an option (the CLI passes it), as `runLift` takes
 * `liftQueueRefusal`.
 */
import { renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { requireRealDirectory } from "@bisellium/commands/ids.js";
import { isMap, isScalar, isSeq, parseDocument, type Pair, type YAMLMap } from "yaml";
import { judgeQueue, QUEUE_FILE, readQueueText, type QueueFile } from "./queue.js";

export type ReleaseTo = "done" | "halted";
/** A plan: nothing to do, a refusal before any write, or the write and the lines it prints. */
export type ReleasePlan = { kind: "none" } | { kind: "refused"; why: string } | { kind: "edit"; lines: string[]; write: () => void };

type Edit = { at: number; end: number; text: string };

/** The whole lines an entry of a block list sits on: from its dash line's start to past its last line's newline. */
function entryLines(text: string, item: YAMLMap): { start: number; end: number; prefix: string; body: string } | { why: string } {
  const range = item.range;
  if (range === undefined || range === null) return { why: "the entry has no source range" };
  const [s, valueEnd] = range;
  const start = text.lastIndexOf("\n", s - 1) + 1;
  const prefix = text.slice(start, s);
  if (!/^[ ]*-[ ]+$/.test(prefix)) return { why: "the entry does not open its own line with a dash" };
  const nl = text.indexOf("\n", valueEnd);
  const lineEnd = nl === -1 ? text.length : nl;
  const tail = text.slice(valueEnd, lineEnd);
  if (!/^[ \t]*(#[^\n]*)?$/.test(tail)) return { why: "another value shares the entry's last line" };
  return { start, end: nl === -1 ? text.length : nl + 1, prefix, body: text.slice(s, lineEnd).replace(/[ \t]+$/, "") };
}

const pairOf = (map: YAMLMap, key: string): Pair | undefined => map.items.find((p) => isScalar(p.key) && p.key.value === key) as Pair | undefined;

/** The queue file with `opus` out of every `next` and lane, and (halt) its entry last under `halted`. */
function expected(file: QueueFile, opus: string, to: ReleaseTo): QueueFile {
  const entry = file.queues.flatMap((q) => q.next).find((e) => e.opus === opus);
  return {
    queues: file.queues.map((q) => ({ id: q.id, lanes: q.lanes.map(([l, o]): [string, string | undefined] => [l, o === opus ? undefined : o]), next: q.next.filter((e) => e.opus !== opus) })),
    halted: to === "halted" && entry !== undefined ? [...file.halted, entry] : file.halted,
    cut: file.cut,
    deferred: file.deferred,
  };
}

/**
 * W-806: the release of `opus` from `studio`'s queue.yml as `to` says, planned before any write. No queue.yml, or no queue
 * ranking the opus: `none`. A held queue.yml, an entry or list in a form the splice does not read (a flow `next` list, an
 * entry sharing its line, a multi-line entry moved to `halted`, a non-empty flow `halted` list), or a result that does not
 * judge as exactly the planned change: `refused`, naming why.
 */
export function planRelease(studio: string, opus: string, to: ReleaseTo): ReleasePlan {
  const read = readQueueText(studio);
  if (read.kind === "absent") return { kind: "none" };
  if (read.kind === "held") return { kind: "refused", why: read.why };
  const ranked = read.file.queues.find((q) => q.next.some((e) => e.opus === opus));
  if (ranked === undefined) return { kind: "none" };
  const refused = (why: string): ReleasePlan => ({ kind: "refused", why: `${QUEUE_FILE} cannot be edited for ${opus}: ${why}; edit it by hand` });
  const text = read.text;
  const doc = parseDocument(text);
  const queues = doc.get("queues", true);
  const qNode = isMap(queues) ? queues.get(ranked.id, true) : undefined;
  if (!isMap(qNode)) return refused(`queue ${ranked.id} is not a mapping in the source`);
  const nextPair = pairOf(qNode, "next");
  const seq = nextPair?.value;
  if (!isSeq(seq) || seq.flow === true) return refused(`queue ${ranked.id} next is not a block list`);
  const rank = seq.items.findIndex((it) => isMap(it) && it.get("opus") === opus);
  const item = seq.items[rank];
  if (!isMap(item)) return refused(`queue ${ranked.id} next does not hold ${opus} as a mapping`);
  const lines = entryLines(text, item);
  if ("why" in lines) return refused(lines.why);
  const edits: Edit[] = [{ at: lines.start, end: lines.end, text: "" }];
  // the last entry out of a block list leaves `next: []`, never a null the reader refuses
  if (seq.items.length === 1) {
    const keyEnd = nextPair?.key !== undefined && isScalar(nextPair.key) ? nextPair.key.range?.[1] : undefined;
    const colon = keyEnd === undefined ? -1 : text.indexOf(":", keyEnd);
    if (colon === -1) return refused(`queue ${ranked.id} next has no key in the source`);
    edits.push({ at: colon + 1, end: colon + 1, text: " []" });
  }
  const said = [`${opus}: ${QUEUE_FILE}: ${to === "done" ? "removed from" : "moved from"} queue ${ranked.id} next #${rank + 1}${to === "halted" ? " to the end of halted:" : ""}`];
  // a lane holds only an entry of its own queue's next (readQueue), so only the ranking queue's lanes can hold the opus
  const lanesMap = qNode.get("lanes", true);
  for (const [lane, held] of ranked.lanes) {
    if (held !== opus) continue;
    const value = isMap(lanesMap) ? pairOf(lanesMap, lane)?.value : undefined;
    const r = isScalar(value) ? value.range : undefined;
    if (r === undefined || r === null) return refused(`lane ${lane}'s value has no source range`);
    edits.push({ at: r[0], end: r[1], text: "~" });
    said.push(`${opus}: ${QUEUE_FILE}: lane ${lane} of queue ${ranked.id} set to ~`);
  }
  if (to === "halted") {
    if (lines.body.includes("\n")) return refused("a multi-line entry is not moved to halted:");
    const halted = doc.get("halted", true);
    if (halted === undefined) edits.push({ at: text.length, end: text.length, text: `${text.endsWith("\n") || text === "" ? "" : "\n"}halted:\n  - ${lines.body}\n` });
    else if (isSeq(halted) && halted.flow !== true && halted.items.length > 0) {
      const last = halted.items[halted.items.length - 1];
      const at = isMap(last) ? entryLines(text, last) : { why: "the last halted entry is not a mapping" };
      if ("why" in at) return refused(`halted: ${at.why}`);
      edits.push({ at: at.end, end: at.end, text: `${at.end === text.length && !text.endsWith("\n") ? "\n" : ""}${at.prefix}${lines.body}\n` });
    } else if (isSeq(halted) && halted.flow === true && halted.items.length === 0 && halted.range !== undefined && halted.range !== null) {
      let at = halted.range[0];
      while (at > 0 && text[at - 1] === " ") at--;
      edits.push({ at, end: halted.range[1], text: `\n  - ${lines.body}` });
    } else return refused("halted: is not a block list, an empty [] or absent");
  }
  let out = text;
  for (const e of [...edits].sort((a, b) => b.at - a.at)) out = out.slice(0, e.at) + e.text + out.slice(e.end);
  const judged = judgeQueue(studio, out);
  if (judged.kind !== "ok") return refused(`the edit would not read: ${judged.kind === "held" ? judged.why : "absent"}`);
  if (JSON.stringify(judged.file) !== JSON.stringify(expected(read.file, opus, to))) return refused("the edit does not read back as the planned change");
  return {
    kind: "edit",
    lines: said,
    write: () => {
      // the officina is a real directory (W-423's helper); queue.yml was read through readContainedRegularFile, and the
      // rename replaces the name itself, never a file a symlink there points at
      requireRealDirectory(studio);
      const temp = join(studio, `.${QUEUE_FILE}.${process.pid}.tmp`);
      writeFileSync(temp, out, { flag: "wx" });
      renameSync(temp, join(studio, QUEUE_FILE));
    },
  };
}
