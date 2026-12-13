/**
 * packages/commands/src/lifecycle.ts — W-020: the seven lifecycle/evidence
 * write commands (`ready`, `done`, `review`, `red`, `halt`, `waive`,
 * `amend`). Replaces the two stopgap scripts (`scripts/opus-ready.ts`,
 * `scripts/opus-close.ts`, both deleted by this opus) and adds the third
 * piece P-001/P-003 decreed: a per-behaviour red store at
 * `<studio>/ci/reds/<opus>/`, written only through `red`. Kept out of
 * main.ts's generic flag table on purpose, same as `verify`/`talk` — each of
 * these parses its own argv.
 *
 * Every front-matter write goes through `editOpusFrontMatter` (merge into
 * the yaml Document, body byte-for-byte) — the same discipline writes.ts's
 * five commands already follow. `ready`/`done`/`review` share writes.ts's
 * plumbing (`parseFlags`, `openStudio`, `safeItemPath`, `readState`,
 * `resolveNow`, `emitEvent`) rather than re-deriving it.
 */
import { spawn } from "node:child_process";
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { isSeq, parse as parseYaml } from "yaml";
import { defaultSella, modelRefusal, parseFrontMatter, readFront, resolveSeat, type Manifest, sameSella, type SeatRoster } from "@bisellium/adapter-native";
import { isDirtyOutside, sourceTreeHash } from "@bisellium/shim";
import { MILESTONE_VALUES } from "@bisellium/core";
import { WF, instant } from "@bisellium/schema";
import { admissionLimit, declaredRedProblems, declaredReds, firstFailure, readBriefAdmission, readBriefLimit, readRedOrder, redFailsAt } from "./brief-admission.js";
import { builderRuntimeObligation, editOpusFrontMatter, ISOLATED_BUILDER_RUNTIME } from "./frontmatter.js";
import { admitCurrentGates } from "./builder-run.js";
import { admitLightGates } from "./light-gates.js";
import {
  censorSella,
  effectiveProbationes,
  loadNativeRecords,
  parseVerdictHeader,
  readContainedRegularFile,
  terminalHalt,
  titleProblem,
  titleWordsProblem,
  tookLadder,
  uiRulingCarry,
  unliftableHalt,
  utcTimestampProblem,
  validateNativeRecord,
  validateRecordReferences,
  validateUiPolicy,
  type NativeRecord,
  type OpusModelProblem,
} from "./opus-model.js";
import { ensureRealDirectory } from "./ids.js";
import { cellRefusal, openCell, type Cell } from "./red-cell.js";
import { wrongTreeRed } from "./red-tree.js";
import { claimPending, recordTicket, releaseClaim, requireTicket, ticketsProblem } from "./ticket.js";
import { countedFailures, readBuildReviewConfig, readBuildRounds, readSourceExcludes, type BuildReviewRound } from "./verdict.js";
import { readLegacySigner } from "./spec-seats.js";
import { webBuild, webBuildFailure } from "./web-build.js";
import {
  emitEvent,
  mintDispatchSella,
  openStudio,
  parseFlags,
  readState,
  recordOwnerRefusal,
  resolveNow,
  safeItemPath,
  type WriteOptions,
  type WriteResult,
} from "./writes.js";

const GIT_TIMEOUT_MS = 30_000;

/** The CLI-wide un-credentialed default (`main.ts:188`'s own
 *  `--sella ?? $BISELLIUM_SELLA ?? "guest"` chain, `CLAUDE.md`,
 *  `.claude/settings.json`'s hook commands): a built-in identity like
 *  `patron`, never a roster row `bisellium init` is obliged to scaffold
 *  (censor W-089 round-1 finding B2 — a freshly-scaffolded officina declares
 *  only `producer`, and `guest` was refused there once this opus added the
 *  roster check below). Never builder-class, so there is nothing to mint. */
const GUEST_SELLA = "guest";

/** Same fallback chain `context`/`hook-event` already use: an explicit
 *  `--sella`, else $BISELLIUM_SELLA, else the "guest" sella every studio
 *  declares. W-089 behaviour 6: roster-aware — the selected name is then
 *  resolved against the manifest (template, instance, or a retired
 *  tombstone all pass; this is an ATTRIBUTION gate, not a live-dispatch one,
 *  so a retired id is accepted here and refused only at the load-bearing
 *  sites in run.ts/writes.ts). An id that resolves to nothing is a usage
 *  error, not a silent write. W-089 behaviour 5 (censor round-1 finding B1):
 *  a resolved LIVE builder-class template is then minted against `opusId`
 *  through `mintDispatchSella` — the same helper writes.ts's handoff/
 *  emit --usage already call (S2) — so `ready`/`done`/`review`/`halt`/
 *  `waive` never write or attribute a bare `builder`/`builder-codex`. */
function resolveSella(flagValue: string | undefined, manifest: Manifest, opusId: string, verb: string): string | { error: string } {
  const fallback = flagValue ?? process.env["BISELLIUM_SELLA"] ?? defaultSella(manifest);
  // W-531: a hooks.default_sella that resolves to nothing is refused before any write
  if (typeof fallback !== "string") return { error: `${verb}: ${fallback.error}` };
  const sella = fallback;
  // W-531: "guest" stays the built-in identity only where the officina declares no seat for it
  if (sella === GUEST_SELLA && resolveSeat(manifest, sella) === undefined) return sella;
  const resolved = resolveSeat(manifest, sella);
  if (!resolved) return { error: `${verb}: unknown sella "${sella}" — not declared in bisellium.yml` };
  const minted = mintDispatchSella(resolved, sella, opusId, verb);
  return "error" in minted ? minted : minted.sella;
}

/** `red`'s own resolver (W-039): a red log is permanent evidence — once its
 *  behaviour is implemented the same red can never be recorded again — so,
 *  unlike `resolveSella`, this never falls back to "guest" on its own.
 *  Returns `undefined` when neither `flagValue` nor `$BISELLIUM_SELLA` names
 *  anyone (W-039's own no-name refusal, kept distinct — the caller checks
 *  this before the roster check below runs). Otherwise (W-089 behaviour 6)
 *  the selected name is resolved against the manifest the same way
 *  `resolveSella` does — a retired tombstone passes (attribution, not
 *  dispatch) and a LIVE builder-class template mints against `opusId`
 *  (behaviour 5, same `mintDispatchSella` call `resolveSella` makes); an id
 *  that resolves to nothing is `{ error }`. Empty and whitespace-only count
 *  as unset in both places; a repeated `--sella` is `parseFlags`' own
 *  last-value-wins (`writes.ts`), not scanned here. Reads `process.env`
 *  once. Not exported: `runRed` and `runAmend` are its only callers, and
 *  keeping it unexported turns an import-shape mistake in a test into a
 *  module-load failure rather than a silently-passing red. */
function namedSella(flagValue: string | undefined, manifest: Manifest, opusId: string, verb: string): string | { error: string } | undefined {
  const envValue = process.env["BISELLIUM_SELLA"];
  let name: string | undefined;
  if (flagValue !== undefined && flagValue.trim() !== "") name = flagValue;
  else if (envValue !== undefined && envValue.trim() !== "") name = envValue;
  if (name === undefined) return undefined;
  if (name === GUEST_SELLA) return name;
  const resolved = resolveSeat(manifest, name);
  if (!resolved) return { error: `${verb}: unknown sella "${name}" — not declared in bisellium.yml` };
  const minted = mintDispatchSella(resolved, name, opusId, verb);
  return "error" in minted ? minted : minted.sella;
}

interface OpusFront {
  id?: unknown;
  kind?: unknown;
  collegium?: unknown;
  state?: unknown;
  probationes?: Record<string, { status?: unknown; evidence?: unknown; certifies?: unknown; reason?: unknown; waived_by?: unknown }>;
  title?: unknown;
  spec?: unknown;
  arc?: unknown;
  parent?: unknown;
  start?: unknown;
  end?: unknown;
  ui_rulings?: unknown;
  builder_runtime?: unknown;
}

function resolveExactNow(raw: string | undefined, fallback: Date | undefined): Date | undefined {
  if (raw !== undefined && utcTimestampProblem(raw)) return undefined;
  const value = resolveNow(raw, fallback);
  if (!value) return undefined;
  try { return utcTimestampProblem(value.toISOString()) ? undefined : value; }
  catch { return undefined; }
}

function nativePreflight(
  root: string,
  manifest: Manifest,
  opusId: string,
  record: NativeRecord,
  phase: "check" | "ready" | "review" | "done" = "check",
  wholeGraph = false,
): OpusModelProblem[] {
  const loaded = loadNativeRecords(root);
  const problems = loaded.problems.map(({ problem }) => problem);
  const records = new Map(loaded.records);
  records.set(opusId, record);
  // The native checker reports a missing kind on disk, but lifecycle writes
  // predate that field being required.  Preserve those legacy records'
  // transitions while still refusing every supplied non-native kind.  UI
  // policy remains opt-in only through an explicit `kind: ui` below.
  const graphRecords = wholeGraph ? [...records.values()] : [record];
  for (const graphRecord of graphRecords)
    problems.push(
      ...validateNativeRecord(graphRecord, records).filter(
        (problem) => graphRecord.kind !== undefined || problem.rule !== "opus.kind",
      ),
    );
  problems.push(...validateRecordReferences(root, record));
  problems.push(...validateUiPolicy({ root, record, manifest, phase, id: opusId }));
  return problems;
}

function refuseModel(opusId: string, problems: readonly OpusModelProblem[]): boolean {
  const blocking = problems.filter((problem) => problem.level !== "advise");
  if (blocking.length === 0) return false;
  console.error(blocking.map((problem) => `${opusId}: ${problem.rule}: ${problem.message}`).join("\n"));
  return true;
}

function unsafeOpusProblem(root: string, opusId: string): string | undefined {
  const inspected = readContainedRegularFile(root, `opera/${opusId}.md`, "opera");
  return "error" in inspected ? inspected.error : undefined;
}

function uiSourceProblem(root: string, manifest: Manifest, record: NativeRecord): string | undefined {
  if (record.kind !== "ui") return undefined;
  const gates = typeof record.probationes === "object" && record.probationes !== null && !Array.isArray(record.probationes)
    ? (record.probationes as Record<string, unknown>)
    : {};
  const served = typeof gates["served-e2e"] === "object" && gates["served-e2e"] !== null && !Array.isArray(gates["served-e2e"])
    ? (gates["served-e2e"] as Record<string, unknown>)
    : {};
  const expected = typeof served["certifies"] === "string" ? served["certifies"] : undefined;
  try {
    const repo = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: GIT_TIMEOUT_MS }).trim();
    const studioRel = relative(repo, root);
    if (isAbsolute(studioRel) || studioRel.split(sep)[0] === "..") return "could not establish the current SOURCE tree";
    const exclusions = [studioRel.split(sep).join("/"), ".bisellium", ...(manifest.source_excludes ?? [])];
    if (isDirtyOutside(repo, exclusions)) return "current SOURCE tree is dirty";
    const actual = `tree:${sourceTreeHash(repo, exclusions, "HEAD")}`;
    return expected === actual ? undefined : `served-e2e certifies ${expected ?? "nothing"}, current SOURCE is ${actual}`;
  } catch (error) {
    return `current SOURCE tree is unavailable: ${(error as Error).message}`;
  }
}

/** True when `relPath` resolved against `root` stays inside it — D-008's
 *  resolved-path relation (`relative()`, first segment check), never a
 *  `startsWith`/`join()`-only test. Shared by `ready --spec` and
 *  `review --evidence`, the two ids-into-paths this opus itself writes. */
function isContained(root: string, relPath: string): boolean {
  const rel = relative(root, resolve(root, relPath));
  if (isAbsolute(rel)) return false;
  return rel.split(sep)[0] !== "..";
}

// ---------------------------------------------------------------------------
// 1. ready — greenlit|halted -> building (scripts/opus-ready.ts, plus the event)
// ---------------------------------------------------------------------------

const READY_USAGE = "usage: bisellium ready <opus> [--spec <path>] [--sella <id>] [--studio <dir>] [--now <iso>]";

export function runReady(args: string[], opts: WriteOptions = {}): WriteResult {
  const parsed = parseFlags(args, { valued: ["--spec", "--sella", "--studio", "--now"] });
  if ("error" in parsed) {
    console.error(`${parsed.error}\n${READY_USAGE}`);
    return { exitCode: 2 };
  }
  const { values, positionals } = parsed;
  const opusId = positionals[0];
  if (!opusId) {
    console.error(READY_USAGE);
    return { exitCode: 2 };
  }

  const now = resolveExactNow(values.get("--now"), opts.now);
  if (!now) {
    console.error("--now must match the exact UTC timestamp profile");
    return { exitCode: 2 };
  }

  const opened = openStudio(values.get("--studio"));
  if ("error" in opened) {
    console.error(opened.error);
    return { exitCode: 2 };
  }
  const { root, manifest } = opened;

  const opusPath = safeItemPath(join(root, "opera"), opusId);
  if (typeof opusPath !== "string" || !existsSync(opusPath)) {
    console.error(`unknown opus: ${opusId}`);
    return { exitCode: 2 };
  }
  const unsafeOpus = unsafeOpusProblem(root, opusId);
  if (unsafeOpus) {
    console.error(`${opusId}: opus.reference: ${unsafeOpus}`);
    return { exitCode: 2 };
  }

  // D-021 (W-033 round-1 A1): right after the record-existence check, before
  // any state/spec check, so a trunk caller gets the ownership message
  // rather than a "not greenlit or halted"/"no spec" refusal.
  const refusal = recordOwnerRefusal(root, opusId);
  if (refusal !== undefined) {
    console.error(refusal);
    return { exitCode: 2 };
  }

  const currentState = readState(opusPath);
  if (typeof currentState !== "string") {
    console.error(currentState.error);
    return { exitCode: 2 };
  }
  if (currentState !== "greenlit" && currentState !== "halted") {
    console.error(`${opusId} is not greenlit or halted (state: ${currentState || "?"})`);
    return { exitCode: 2 };
  }

  const specRel = values.get("--spec") ?? `briefs/${opusId}.md`;
  if (!isContained(root, specRel)) {
    console.error(`${opusId}: --spec "${specRel}" resolves outside the officina (D-008) — refused`);
    return { exitCode: 2 };
  }
  const containedSpec = readContainedRegularFile(root, specRel, "briefs");
  if ("error" in containedSpec) {
    console.error(`${opusId}: no safe spec at ${specRel} — ${containedSpec.error}`);
    return { exitCode: 2 };
  }

  const sellaResult = resolveSella(values.get("--sella"), manifest, opusId, "ready");
  if (typeof sellaResult !== "string") {
    console.error(sellaResult.error);
    return { exitCode: 2 };
  }
  const sella = sellaResult;
  const hasSpecProbatio = manifest.probationes.some((p) => p.id === "spec");
  const currentFront = readFront<NativeRecord>(opusPath).data;
  const proposed: NativeRecord = {
    ...currentFront,
    spec: specRel,
    start: currentFront.start === undefined ? now.toISOString() : currentFront.start,
    builder_runtime: ISOLATED_BUILDER_RUNTIME,
  };
  if (refuseModel(opusId, nativePreflight(root, manifest, opusId, proposed, "ready"))) return { exitCode: 1 };

  // W-127: brief admission where the officina declares a limit; W-264: with none, a light brief is still read, with no count.
  const declared = readBriefLimit(manifest.brief_behaviour_limit);
  if ("error" in declared) {
    console.error(`${opusId}: brief.admission: ${declared.error}`);
    return { exitCode: 1 };
  }
  const limit = admissionLimit(declared.limit, containedSpec.bytes.toString("utf8"));
  if (limit !== undefined) {
    const admission = briefAdmissionProblems(root, manifest, opusId, containedSpec.bytes.toString("utf8"), limit);
    if (admission.length > 0) {
      console.error(admission.map((problem) => `${opusId}: brief.admission: ${specRel} ${problem}`).join("\n"));
      return { exitCode: 1 };
    }
    // W-166: a new opus in an officina with a limit carries the one-at-a-time red order; checked only once admission passes.
    // An opus already past ready is grandfathered (brief: "ready adds the requirement only on entry"): `runReady` alone writes
    // `builder_runtime` and `start`, so a halted record carrying either was past ready when it halted. Limit: a record halted
    // from greenlit, never ready, has neither and is held to the requirement.
    const pastReady = currentState === "halted" && (currentFront.builder_runtime !== undefined || currentFront.start !== undefined);
    const order = readRedOrder(containedSpec.bytes.toString("utf8"));
    const orderProblem = pastReady ? undefined : "error" in order ? order.error : order.declared ? undefined : 'declares no red order; add the line "Red order: one at a time"';
    if (orderProblem !== undefined) {
      console.error(`${opusId}: brief.admission: ${specRel} ${orderProblem}`);
      return { exitCode: 1 };
    }
    // W-473: a new opus declares each genuine red's failing assertion; an opus past ready is grandfathered, as above
    const undeclared = pastReady ? [] : declaredRedProblems(containedSpec.bytes.toString("utf8"), opusId);
    if (undeclared.length > 0) {
      console.error(undeclared.map((problem) => `${opusId}: brief.admission: ${specRel} ${problem}`).join("\n"));
      return { exitCode: 1 };
    }
  }

  // W-233: in a studio that requires step tickets, the last check before the write
  const ticket = requireTicket({ studio: root, manifest, opus: opusId, verb: "ready", action: "ready", round: 0 });
  if ("refusal" in ticket) {
    console.error(ticket.refusal);
    return { exitCode: 2 };
  }
  const badTickets = "line" in ticket ? ticketsProblem(currentFront.tickets) : undefined;
  if (badTickets !== undefined) {
    console.error(`${opusId}: ready refused: ${badTickets}`);
    return { exitCode: 2 };
  }
  const claim = claimPending(ticket);
  if ("refusal" in claim) {
    console.error(claim.refusal);
    return { exitCode: 2 };
  }

  editOpusFrontMatter(opusPath, (doc) => {
    doc.set("builder_runtime", ISOLATED_BUILDER_RUNTIME);
    doc.setIn(["spec"], specRel);
    if (hasSpecProbatio) {
      doc.setIn(["probationes", "spec", "sella"], sella);
      doc.setIn(["probationes", "spec", "status"], "passed");
      doc.setIn(["probationes", "spec", "evidence"], specRel);
      doc.setIn(["probationes", "spec", "at"], now.toISOString());
    }
    doc.setIn(["state"], "building");
    if (doc.get("start") === undefined) doc.set("start", now.toISOString());
    // A halt's exit conditions describe a state this opus is no longer in.
    for (const k of ["halted_at", "reason", "resume_when", "halted_by"]) doc.delete(k);
    if ("line" in ticket) recordTicket(doc, ticket.line);
    return undefined;
  });
  releaseClaim(claim);

  emitEvent(root, manifest, "workflow.state_changed", now, {
    [WF.ITEM_ID]: opusId,
    [WF.STATE_FROM]: currentState,
    [WF.STATE_TO]: "building",
    [WF.ACTOR_ROLE]: sella,
  });

  console.log(`${opusId}: spec=${specRel} state=building`);
  return { exitCode: 0 };
}

// ---------------------------------------------------------------------------
// 2. done — building|verifying|review -> done (scripts/opus-close.ts, plus the event)
// ---------------------------------------------------------------------------

const DONE_USAGE = "usage: bisellium done <opus> [--sella <id>] [--studio <dir>] [--now <iso>]";
const DONE_FROM_STATES = new Set(["building", "verifying", "review"]);

/** W-806: a queue.yml release planned before any write: nothing to do, a refusal, or the write and the lines it prints. */
export type QueueReleasePlan = { kind: "none" } | { kind: "refused"; why: string } | { kind: "edit"; lines: string[]; write: () => void };
/** W-806: the queue's release writer; the CLI passes queue-release.ts's planRelease. Absent, queue.yml is not edited (check's queue.released then refuses a line left behind). */
export type QueueRelease = (root: string, opusId: string, to: "done" | "halted") => QueueReleasePlan;

/** W-806: the plan's write, after the record's; a failed write is named, with the record already moved. */
function writeRelease(opusId: string, verb: string, plan: QueueReleasePlan | undefined): boolean {
  if (plan?.kind !== "edit") return true;
  try {
    plan.write();
  } catch (e) {
    console.error(`${opusId}: ${verb} is recorded, but queue.yml could not be written (${(e as Error).message.split("\n")[0]}): edit it by hand`);
    return false;
  }
  for (const line of plan.lines) console.log(line);
  return true;
}

export interface RunDoneOptions extends WriteOptions {
  /** W-123: the merge reader; the CLI passes hand-merge.ts's handMergeRefusal (W-787: it reads the manifest's switch). */
  mergeRefusal?: (repo: string, opusId: string, manifest?: unknown) => string | undefined;
  /** W-806: the queue's release writer (done removes the ranked line and clears the lane). */
  queueRelease?: QueueRelease;
}

export function runDone(args: string[], opts: RunDoneOptions = {}): WriteResult {
  const parsed = parseFlags(args, { valued: ["--sella", "--studio", "--now"] });
  if ("error" in parsed) {
    console.error(`${parsed.error}\n${DONE_USAGE}`);
    return { exitCode: 2 };
  }
  const { values, positionals } = parsed;
  const opusId = positionals[0];
  if (!opusId) {
    console.error(DONE_USAGE);
    return { exitCode: 2 };
  }

  const now = resolveExactNow(values.get("--now"), opts.now);
  if (!now) {
    console.error("--now must be an ISO date");
    return { exitCode: 2 };
  }

  const opened = openStudio(values.get("--studio"));
  if ("error" in opened) {
    console.error(opened.error);
    return { exitCode: 2 };
  }
  const { root, manifest } = opened;

  const opusPath = safeItemPath(join(root, "opera"), opusId);
  if (typeof opusPath !== "string" || !existsSync(opusPath)) {
    console.error(`unknown opus: ${opusId}`);
    return { exitCode: 2 };
  }
  // D-021 (W-033 round-1 A1): right after the record-existence check, before
  // any state/gate check, so a trunk caller gets the ownership message
  // rather than "not building, verifying or review" or a gate refusal.
  const unsafeDoneOpus = unsafeOpusProblem(root, opusId);
  if (unsafeDoneOpus) {
    console.error(`${opusId}: opus.reference: ${unsafeDoneOpus}`);
    return { exitCode: 2 };
  }
  const refusal = recordOwnerRefusal(root, opusId);
  if (refusal !== undefined) {
    console.error(refusal);
    return { exitCode: 2 };
  }

  // Read off disk with readFront, never a regex over raw YAML (that was
  // opus-close.ts's own shortcut, and the reason it's deleted).
  const front = readFront<OpusFront>(opusPath).data;
  const currentState = typeof front.state === "string" ? front.state : "";
  // Not one of the three states this write accepts from: same "any other
  // current state is a refusal" shape ready's greenlit/halted guard uses.
  if (!DONE_FROM_STATES.has(currentState)) {
    console.error(`${opusId} is not building, verifying or review (state: ${currentState || "?"})`);
    return { exitCode: 2 };
  }

  if (refuseModel(opusId, nativePreflight(root, manifest, opusId, front as NativeRecord))) return { exitCode: 1 };
  const proposedDone: NativeRecord = { ...(front as NativeRecord), state: "done", end: now.toISOString() };
  if (refuseModel(opusId, nativePreflight(root, manifest, opusId, proposedDone, "done"))) return { exitCode: 1 };
  const sourceProblem = uiSourceProblem(root, manifest, front as NativeRecord);
  if (sourceProblem) {
    console.error(`${opusId}: opus.ui.e2e: ${sourceProblem}`);
    return { exitCode: 1 };
  }
  // W-382: read before the write, on the record the policy above just passed
  const carried = uiRulingCarry(root, front as NativeRecord, opusId);

  const recorded = front.probationes ?? {};
  const missing: string[] = [];
  // Per-gate refusal detail (W-034): the first line ("gates not passed: …")
  // names every refused gate id; this carries the *why* for a waived one —
  // never for an ordinary unrecorded/pending/failed/stale gate, which the
  // first line already explains completely.
  const detail: string[] = [];
  // Honourable human-gate waivers `done` actually honours — named
  // permanently on stdout (never a silent pass): "done (waived: patron by
  // D-900)". A waiver is never rewritten into a `passed`.
  const honoured: { id: string; decision: string }[] = [];
  const effective = effectiveProbationes(front.kind, manifest.probationes);
  if (refuseModel(opusId, effective.problems)) return { exitCode: 1 };
  for (const p of effective.probationes) {
    const rec = recorded[p.id];
    const status = typeof rec?.status === "string" ? rec.status : undefined;
    const certifies = typeof rec?.certifies === "string" ? rec.certifies : undefined;
    if (p.kind === "automated") {
      if (status === "waived") {
        missing.push(p.id);
        detail.push(
          `${p.id}: probatio.waived.automated — no CLI verb writes a waived automated gate; ` +
            `revert the out-of-band write with git, then run "bisellium verify"`,
        );
      } else if (status !== "passed" || !certifies?.startsWith("tree:")) {
        missing.push(p.id);
      }
    } else if (p.kind === "agent") {
      if (status === "waived") {
        missing.push(p.id);
        detail.push(`${p.id}: probatio.waived.agent`);
      } else if (status !== "passed") {
        missing.push(p.id);
      }
    } else if (p.kind === "human") {
      // An unrecorded human gate is not demanded — same asymmetry
      // check.ts's state.done.probationes rule already has.
      if (rec === undefined || status === "passed") continue;
      if (status === "waived") {
        const reason = rec.reason;
        const reasonOk = typeof reason === "string" && reason.trim().length > 0;
        const problem = reasonOk ? patronDecisionProblem(root, manifest, rec.waived_by) : `gate "${p.id}" waived with no reason`;
        if (problem === undefined) honoured.push({ id: p.id, decision: rec.waived_by as string });
        else {
          missing.push(p.id);
          detail.push(`${p.id}: ${problem}`);
        }
      } else {
        missing.push(p.id);
      }
    }
  }
  if (missing.length) {
    console.error([`${opusId}: gates not passed: ${missing.join(", ")}`, ...detail].join("\n"));
    return { exitCode: 1 };
  }

  const doneSellaResult = resolveSella(values.get("--sella"), manifest, opusId, "done");
  if (typeof doneSellaResult !== "string") {
    console.error(doneSellaResult.error);
    return { exitCode: 2 };
  }
  const sella = doneSellaResult;

  // W-123: after every other refusal (L-054), an officina that lands through a PR
  // wants the opus's merge in the local trunk before `done` writes anything.
  if (manifest.integration?.pr?.required === true) {
    const repoRoot = findGitRoot(root);
    const why =
      repoRoot === undefined
        ? `${root} is not inside a git work tree`
        : opts.mergeRefusal === undefined
          ? "no merge reader was supplied"
          : opts.mergeRefusal(repoRoot, opusId, manifest);
    if (why !== undefined) {
      console.error(`${opusId}: done refused: ${why}`);
      console.error(`${opusId}: done needs the PR from opus/${opusId} merged and its merge commit in the local master; run: bisellium next ${opusId}`);
      return { exitCode: 1 };
    }
  }

  // W-806: the queue's release is planned before any write; a queue.yml it cannot edit refuses the done
  const release = opts.queueRelease?.(root, opusId, "done");
  if (release?.kind === "refused") {
    console.error(`${opusId}: done refused: ${release.why}`);
    return { exitCode: 1 };
  }

  // W-233: in a studio that requires step tickets, the last check before the write
  const ticket = requireTicket({ studio: root, manifest, opus: opusId, verb: "done", action: "done", round: 0 });
  if ("refusal" in ticket) {
    console.error(ticket.refusal);
    return { exitCode: 2 };
  }
  const badTickets = "line" in ticket ? ticketsProblem((front as Record<string, unknown>)["tickets"]) : undefined;
  if (badTickets !== undefined) {
    console.error(`${opusId}: done refused: ${badTickets}`);
    return { exitCode: 2 };
  }
  const claim = claimPending(ticket);
  if ("refusal" in claim) {
    console.error(claim.refusal);
    return { exitCode: 2 };
  }

  editOpusFrontMatter(opusPath, (doc) => {
    doc.setIn(["state"], "done");
    doc.setIn(["end"], now.toISOString());
    if ("line" in ticket) recordTicket(doc, ticket.line);
    return undefined;
  });
  releaseClaim(claim);

  emitEvent(root, manifest, "workflow.state_changed", now, {
    [WF.ITEM_ID]: opusId,
    [WF.STATE_FROM]: currentState,
    [WF.STATE_TO]: "done",
    [WF.ACTOR_ROLE]: sella,
  });

  const trace = honoured.length ? ` (waived: ${honoured.map((h) => `${h.id} by ${h.decision}`).join(", ")})` : "";
  console.log(`${opusId}: done${trace}`);
  if (!writeRelease(opusId, "done", release)) return { exitCode: 1 };
  // W-382: a Patron ruling carried from the tree it was given on is named, with the served UI both runs' logs name
  // W-712: a carry on the served bytes alone names those bytes, the served UI having moved only by tests or test scripts
  if (carried !== undefined) console.log(`${opusId}: ui ruling ${carried.ruling} carried from ${carried.from} to ${carried.to}: ${carried.servedBytes === undefined ? `served UI ${carried.servedUi}` : `served bytes ${carried.servedBytes}`} unchanged`);
  return { exitCode: 0 };
}

// ---------------------------------------------------------------------------
// 3. review — records a passed or failed review verdict (L-016)
// ---------------------------------------------------------------------------

const REVIEW_USAGE =
  "usage: bisellium review <opus> --pass|--fail --evidence <path> [--round <n>] [--sella <id>] [--model <id>] [--studio <dir>] [--now <iso>]";

export interface RunReviewOptions extends WriteOptions {
  /** Deterministic admission seam for command tests; production uses W-312's gate admission. */
  gateAdmission?: typeof admitCurrentGates;
}

export function runReview(args: string[], opts: RunReviewOptions = {}): WriteResult {
  const parsed = parseFlags(args, {
    valued: ["--evidence", "--round", "--sella", "--model", "--studio", "--now"],
    boolean: ["--pass", "--fail"],
  });
  if ("error" in parsed) {
    console.error(`${parsed.error}\n${REVIEW_USAGE}`);
    return { exitCode: 2 };
  }
  const { values, flags, positionals } = parsed;
  const opusId = positionals[0];
  if (!opusId) {
    console.error(REVIEW_USAGE);
    return { exitCode: 2 };
  }

  const pass = flags.has("--pass");
  const fail = flags.has("--fail");
  if (pass === fail) {
    console.error(`exactly one of --pass/--fail is required\n${REVIEW_USAGE}`);
    return { exitCode: 2 };
  }

  const evidence = values.get("--evidence");
  if (!evidence) {
    console.error(REVIEW_USAGE);
    return { exitCode: 2 };
  }

  // W-334: a supplied round is a positive integer of at most 15 digits; the evidence path's own round, when it names one, wins
  const roundFlag = values.get("--round");
  if (roundFlag !== undefined && !/^[1-9][0-9]{0,14}$/.test(roundFlag)) {
    console.error("--round must be a positive integer of at most 15 digits");
    return { exitCode: 2 };
  }

  const now = resolveExactNow(values.get("--now"), opts.now);
  if (!now) {
    console.error("--now must be an ISO date");
    return { exitCode: 2 };
  }

  const opened = openStudio(values.get("--studio"));
  if ("error" in opened) {
    console.error(opened.error);
    return { exitCode: 2 };
  }
  const { root, manifest } = opened;

  const opusPath = safeItemPath(join(root, "opera"), opusId);
  if (typeof opusPath !== "string" || !existsSync(opusPath)) {
    console.error(`unknown opus: ${opusId}`);
    return { exitCode: 2 };
  }

  const unsafeReviewOpus = unsafeOpusProblem(root, opusId);
  if (unsafeReviewOpus) {
    console.error(`${opusId}: opus.reference: ${unsafeReviewOpus}`);
    return { exitCode: 2 };
  }
  const refusal = recordOwnerRefusal(root, opusId);
  if (refusal !== undefined) {
    console.error(refusal);
    return { exitCode: 2 };
  }

  // W-125 migration boundary: legacy records retain the pre-W-125 path.
  // Marked records require the same producer-certified current source for
  // both verdicts, before evidence or any gate/event/lifecycle mutation.
  const obligation = builderRuntimeObligation(opusPath);
  if (obligation.kind === "invalid") {
    console.error(obligation.error);
    return { exitCode: 2 };
  }
  if (obligation.kind === "marked") {
    // W-610: the light gates at the current source tree admit the review too; the full gates follow a pass
    const runAdmission = (opts.gateAdmission ?? admitCurrentGates)(root, opusId);
    if (!runAdmission.ok && (opts.gateAdmission !== undefined || !admitLightGates(root, opusId).ok)) {
      console.error(runAdmission.error);
      return { exitCode: 2 };
    }
  }

  const containedEvidence = readContainedRegularFile(root, evidence, "ci");
  if ("error" in containedEvidence) {
    console.error(`${opusId}: --evidence "${evidence}" is unsafe or unreadable: ${containedEvidence.error}`);
    return { exitCode: 2 };
  }

  // W-126: a failure the verdict writer reconciled to passed is not a failed round; a new round must cite the brief.
  if (fail && parseVerdictHeader(containedEvidence.bytes.toString("utf8")).values.has("submitted_outcome")) {
    console.error(
      `${opusId}: review --fail: ${evidence} records outcome passed; every blocking finding was recorded as advisory (see its # converted line). Record a new verdict round whose blocking finding cites a brief line.`,
    );
    return { exitCode: 2 };
  }

  const currentState = readState(opusPath);
  if (typeof currentState !== "string") {
    console.error(currentState.error);
    return { exitCode: 2 };
  }

  const currentFront = readFront<NativeRecord>(opusPath).data;
  const reviewProbatioId = (manifest as unknown as { review_probatio?: string }).review_probatio ?? "review";
  const reviewSellaResult = resolveSella(values.get("--sella"), manifest, opusId, "review");
  if (typeof reviewSellaResult !== "string") {
    console.error(reviewSellaResult.error);
    return { exitCode: 2 };
  }
  const sella = reviewSellaResult;
  if (currentFront.kind === "ui") {
    const censor = censorSella(manifest);
    if (!censor) {
      console.error("UI review cannot identify the manifest QA magister censor");
      return { exitCode: 2 };
    }
    if (!sameSella(manifest, sella, censor)) {
      console.error(`UI review must be attributed to the censor ${censor}`);
      return { exitCode: 2 };
    }
    const evidenceHeader = parseVerdictHeader(containedEvidence.bytes.toString("utf8"));
    if (evidenceHeader.duplicates.includes("sella") || !sameSella(manifest, evidenceHeader.values.get("sella"), censor)) {
      console.error(`UI review evidence header sella must be the censor ${censor}`);
      return { exitCode: 2 };
    }
  }
  const status = pass ? "passed" : "failed";
  const model = values.get("--model");
  // W-704: the recorded model is one the seat's row declares (its model or a route), refused before any write
  const undeclared = modelRefusal(manifest, sella, model);
  if (undeclared !== undefined) {
    console.error(`${opusId}: review ${undeclared}`);
    return { exitCode: 2 };
  }
  const currentGates =
    typeof currentFront.probationes === "object" && currentFront.probationes !== null && !Array.isArray(currentFront.probationes)
      ? (currentFront.probationes as Record<string, unknown>)
      : {};
  // W-129: `verifying` joins `review`/`done` as a state a failed review reopens (verify now writes `verifying`).
  const reopens = fail && (currentState === "verifying" || currentState === "review" || currentState === "done");
  const proposedReview: NativeRecord = {
    ...currentFront,
    state: reopens ? "building" : currentState,
    ...(fail && currentState === "done" ? { end: undefined } : {}),
    probationes: {
      ...currentGates,
      [reviewProbatioId]: { status, evidence, sella, at: now.toISOString(), ...(model === undefined ? {} : { model }) },
    },
  };
  if (refuseModel(opusId, nativePreflight(root, manifest, opusId, proposedReview, pass ? "review" : "check"))) return { exitCode: 1 };
  if (pass) {
    const sourceProblem = uiSourceProblem(root, manifest, proposedReview);
    if (sourceProblem) {
      console.error(`${opusId}: opus.ui.e2e: ${sourceProblem}`);
      return { exitCode: 1 };
    }
  }

  // W-233: the round is the evidence file's own (`ci/<opus>-review-<n>.log`); another name has none
  // W-334: that round is trusted; a review log of this opus whose round is past 15 digits, or a --round that differs, refuses
  const evidenceRound = /^ci\/(.+)-review-([1-9][0-9]{0,14})\.log$/.exec(evidence);
  const own = evidenceRound !== null && evidenceRound[1] === opusId ? evidenceRound[2]! : undefined;
  if (own === undefined && evidence.startsWith(`ci/${opusId}-review-`) && /^[1-9][0-9]*\.log$/.test(evidence.slice(`ci/${opusId}-review-`.length))) {
    console.error(`${opusId}: review refused: ${evidence} names a round past 15 digits`);
    return { exitCode: 2 };
  }
  if (own !== undefined && roundFlag !== undefined && roundFlag !== own) {
    console.error(`${opusId}: review refused: --round ${roundFlag} differs from ${evidence}'s round ${own}`);
    return { exitCode: 2 };
  }
  const round = own ?? roundFlag;
  const ticket = requireTicket({ studio: root, manifest, opus: opusId, verb: "review", action: "review", round: own === undefined ? -1 : Number(own) });
  if ("refusal" in ticket) {
    console.error(ticket.refusal);
    return { exitCode: 2 };
  }
  const badTickets = "line" in ticket ? ticketsProblem(currentFront.tickets) : undefined;
  if (badTickets !== undefined) {
    console.error(`${opusId}: review refused: ${badTickets}`);
    return { exitCode: 2 };
  }
  const claim = claimPending(ticket);
  if ("refusal" in claim) {
    console.error(claim.refusal);
    return { exitCode: 2 };
  }

  editOpusFrontMatter(opusPath, (doc) => {
    doc.setIn(["probationes", reviewProbatioId, "sella"], sella);
    doc.setIn(["probationes", reviewProbatioId, "status"], status);
    doc.setIn(["probationes", reviewProbatioId, "evidence"], evidence);
    doc.setIn(["probationes", reviewProbatioId, "at"], now.toISOString());
    // The model that actually executed the gate (D-014, process.review_tier)
    // — never inferred from the sella id, which is a declaration and can
    // diverge from what really ran (W-028 round 2, A5). Overwritten fully
    // on every recorded round exactly like sella/status/evidence/at above:
    // a round that omits --model must not leave a stale model from a
    // previous round attached to its own verdict.
    if (model !== undefined) doc.setIn(["probationes", reviewProbatioId, "model"], model);
    else doc.deleteIn(["probationes", reviewProbatioId, "model"]);
    // The decree's own return edge: a failed review on an opus in
    // `verifying`, `review` OR `done` sends it back to `building` — no other
    // command can move it there, and without this a `done` opus with a failed
    // gate is stuck forever (state.done.probationes fires and nothing reopens
    // it — the gap cascade 6's round-2 review exposed, F5). An opus already in
    // `building` (or anywhere else) keeps its state; `review` performs no
    // forward transition, that's `done`'s job.
    if (reopens) {
      doc.setIn(["state"], "building");
      doc.delete("end");
    }
    if ("line" in ticket) recordTicket(doc, ticket.line);
    return undefined;
  });
  releaseClaim(claim);

  const attrs: Record<string, string | number | boolean> = {
    [WF.ITEM_ID]: opusId,
    [WF.GATE_ID]: reviewProbatioId,
    [WF.GATE_STATUS]: status,
    [WF.GATE_EVIDENCE]: evidence,
    [WF.ACTOR_ROLE]: sella,
  };
  if (round !== undefined) attrs[WF.REVIEW_ROUND] = Number(round);
  emitEvent(root, manifest, "workflow.gate_evaluated", now, attrs);
  if (reopens) {
    emitEvent(root, manifest, "workflow.state_changed", now, {
      [WF.ITEM_ID]: opusId,
      [WF.STATE_FROM]: currentState,
      [WF.STATE_TO]: "building",
      [WF.ACTOR_ROLE]: sella,
    });
  }

  console.log(`${opusId}: review ${status} (${evidence})`);
  return { exitCode: 0 };
}

// ---------------------------------------------------------------------------
// 4. red — the per-behaviour evidence store, the seam with W-021
// ---------------------------------------------------------------------------

const RED_USAGE =
  "usage: bisellium red <opus> --behaviour <n> [--sella <id>] [--studio <dir>] [--repo <dir>] [--cwd <dir>] [--now <iso>] -- <cmd…>";

function isGitRepo(dir: string): boolean {
  try {
    execFileSync("git", ["rev-parse", "--is-inside-work-tree"], {
      cwd: dir,
      stdio: ["ignore", "ignore", "ignore"],
      timeout: GIT_TIMEOUT_MS,
    });
    return true;
  } catch {
    return false;
  }
}

/** Walks up from `dir` to the git repo containing it (`git rev-parse
 *  --show-toplevel`), or `undefined` when `dir` is not inside a work tree.
 *  The repo a red's `# tree:` header certifies is the one the wrapped
 *  command actually ran in — never assumed from wherever `--studio` happens
 *  to live (cascade 6 round-3, W-021 B2: a red certified the officina's own
 *  repo while the command it wrapped ran against a different worktree). */
function findGitRoot(dir: string): string | undefined {
  try {
    return execFileSync("git", ["rev-parse", "--show-toplevel"], {
      cwd: dir,
      encoding: "utf8",
      timeout: GIT_TIMEOUT_MS,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return undefined;
  }
}

/** `git rev-parse --git-common-dir`, canonicalised: the same for every worktree of one repository. */
function gitCommonDir(dir: string): string | undefined {
  try {
    return realpathSync(
      execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], {
        cwd: dir,
        encoding: "utf8",
        timeout: GIT_TIMEOUT_MS,
        stdio: ["ignore", "pipe", "ignore"],
      }).trim(),
    );
  } catch {
    return undefined;
  }
}

/** The repository a red certifies: the Git root containing `execCwd`. A `--repo` that is a Git work tree must
 *  be that same root (both canonicalised); one that is not keeps today's "unknown", and a cwd outside any
 *  repository keeps today's "none" (with `--cwd`) or "unknown". */
function redRepository(
  execCwd: string,
  repoFlag: string | undefined,
  cwdGiven: boolean,
): { root: string } | { header: "unknown" | "none" } | { error: string } {
  const found = findGitRoot(execCwd);
  const root = found === undefined ? undefined : realpathSync(found);
  if (repoFlag !== undefined) {
    const repo = resolve(repoFlag);
    if (!isGitRepo(repo)) return { header: "unknown" };
    // the flag path itself, not any path inside the repository: a subdirectory is not the canonical root
    const repoRoot = realpathSync(repo);
    if (repoRoot !== root)
      return { error: `red: --repo ${repoRoot} is not the repository the command runs in (${root ?? "none"}); --repo may confirm it, never choose another` };
  }
  if (root === undefined) return { header: cwdGiven ? "none" : "unknown" };
  return { root };
}

/**
 * Same containment idiom as writes.ts's `safeItemPath`, applied to a
 * directory (`<studio>/ci/reds/<opus>/`) instead of an `<id>.md` file — an
 * opus id with a path separator or a `..` segment is rejected outright, and
 * `dirname(dir) !== resolvedBase` is defense in depth against `join()`'s own
 * normalization ever surprising us (resolved-path relation, never `startsWith`).
 */
function safeRedsDir(studioRoot: string, opusId: string): string | { error: string } {
  if (!opusId || /[\\/]/.test(opusId) || opusId === "." || opusId === "..") return { error: `invalid opus id "${opusId}"` };
  const base = resolve(join(studioRoot, "ci", "reds"));
  const dir = join(base, opusId);
  if (dirname(dir) !== base) return { error: `invalid opus id "${opusId}"` };
  return dir;
}

/** Runs `cmd` (cwd: `--cwd` when given, else the caller's own), collecting
 *  stdout+stderr in the order the OS actually delivers them — real
 *  chronological combination, which is why this (unlike ready/done/review)
 *  has to be async. `spawnError` is set when the executable never started
 *  (its `error` event); `exitCode` is then 1, as before. */
function runCapture(cmd: string[], cwd: string, env?: Record<string, string>): Promise<{ exitCode: number; output: string; spawnError?: string }> {
  return new Promise((done) => {
    const child = spawn(cmd[0]!, cmd.slice(1), { cwd, stdio: ["ignore", "pipe", "pipe"], ...(env === undefined ? {} : { env }) });
    let output = "";
    child.stdout.on("data", (chunk: Buffer) => (output += chunk.toString("utf8")));
    child.stderr.on("data", (chunk: Buffer) => (output += chunk.toString("utf8")));
    child.on("error", (err) =>
      done({ exitCode: 1, output: output + `\n[red] failed to run command: ${(err as Error).message}\n`, spawnError: (err as Error).message }),
    );
    child.on("close", (code) => done({ exitCode: code ?? 1, output }));
  });
}

/** exit 0 and output counting at least one passed test: node TAP or spec, or playwright. */
function prerequisitePassed(run: { exitCode: number; output: string }): boolean {
  return run.exitCode === 0 && (/^(?:# |ℹ )pass [1-9]/m.test(run.output) || /^\s*[1-9]\d* passed\b/m.test(run.output));
}

/** W-166: does this opus's brief opt in to the one-at-a-time red order? No contract when the record is absent
 *  or names no `spec`; otherwise the record and its brief are contained regular files and the brief's line
 *  (`readRedOrder`) decides. W-473: the brief's text rides along, for its declared failing assertions. */
function redOrderOptIn(root: string, opusId: string): { optedIn: boolean; brief?: string } | { error: string } {
  // the id already passed `safeRedsDir`; `readContainedRegularFile` contains the path (concatenated, not a template, so inventory B gains no key)
  const recordRel = "opera/" + opusId + ".md";
  const record = readContainedRegularFile(root, recordRel, "opera");
  if ("error" in record) return record.code === "ENOENT" ? { optedIn: false } : { error: `red: ${opusId}: ${recordRel}: ${record.error}` };
  let spec: unknown;
  try {
    spec = parseFrontMatter<{ spec?: unknown }>(record.bytes.toString("utf8"), recordRel).data.spec;
  } catch (e) {
    return { error: `red: ${opusId}: ${(e as Error).message}` };
  }
  if (spec === undefined) return { optedIn: false };
  const brief = typeof spec === "string" ? readContainedRegularFile(root, spec, "briefs") : { error: "spec must be a string" };
  if ("error" in brief) return { error: `red: ${opusId}: no safe spec at ${String(spec)} — ${brief.error}` };
  const text = brief.bytes.toString("utf8");
  const order = readRedOrder(text);
  if ("error" in order) return { error: `red: ${opusId}: ${spec}: ${order.error}` };
  return { optedIn: order.declared, brief: text };
}

/** Behaviours 1..n-1's recorded commands, each split on whitespace as the host replay does; every log must be
 *  present, contained and regular, with exactly one non-empty `# command:` header. */
function prerequisiteCommands(root: string, opusId: string, n: number): { commands: string[][] } | { error: string } {
  const commands: string[][] = [];
  for (let k = 1; k < n; k++) {
    const rel = `ci/reds/${opusId}/${String(k).padStart(2, "0")}.log`;
    const log = readContainedRegularFile(root, rel, "ci");
    if ("error" in log) return { error: `red: behaviour ${k} has no usable ${rel} — ${log.error}` };
    const header = log.bytes.toString("utf8").split(/\r?\n\r?\n/)[0]!.split(/\r?\n/);
    const named = header.filter((l) => l.startsWith("# command:"));
    const argv = (named[0] ?? "").slice("# command:".length).trim().split(/\s+/).filter((a) => a.length > 0);
    if (named.length !== 1 || argv.length === 0) return { error: `red: ${rel} must carry exactly one non-empty "# command:" header` };
    commands.push(argv);
  }
  return { commands };
}

export async function runRed(args: string[], opts: WriteOptions = {}): Promise<WriteResult> {
  if (args.length === 0) {
    console.error(RED_USAGE);
    return { exitCode: 2 };
  }
  const sepIdx = args.indexOf("--");
  if (sepIdx === -1) {
    console.error(`missing "--" separator before the command\n${RED_USAGE}`);
    return { exitCode: 2 };
  }
  const before = args.slice(0, sepIdx);
  const cmd = args.slice(sepIdx + 1);
  if (cmd.length === 0) {
    console.error(`empty command after "--"\n${RED_USAGE}`);
    return { exitCode: 2 };
  }

  const parsed = parseFlags(before, { valued: ["--behaviour", "--sella", "--studio", "--repo", "--cwd", "--now"] });
  if ("error" in parsed) {
    console.error(`${parsed.error}\n${RED_USAGE}`);
    return { exitCode: 2 };
  }
  const { values, positionals } = parsed;
  const opusId = positionals[0];
  if (!opusId) {
    console.error(RED_USAGE);
    return { exitCode: 2 };
  }

  const behaviourRaw = values.get("--behaviour");
  if (behaviourRaw === undefined || !/^\d+$/.test(behaviourRaw) || Number(behaviourRaw) < 1) {
    console.error(`--behaviour must be a positive integer\n${RED_USAGE}`);
    return { exitCode: 2 };
  }
  const behaviour = Number(behaviourRaw);

  const now = resolveExactNow(values.get("--now"), opts.now);
  if (!now) {
    console.error("--now must be an ISO date");
    return { exitCode: 2 };
  }

  const opened = openStudio(values.get("--studio"));
  if ("error" in opened) {
    console.error(opened.error);
    return { exitCode: 2 };
  }
  const { root, manifest } = opened;

  const redsDir = safeRedsDir(root, opusId);
  if (typeof redsDir !== "string") {
    console.error(redsDir.error);
    return { exitCode: 2 };
  }

  // W-039: refused here, after safeRedsDir and before the tree hash,
  // runCapture and mkdirSync — no command runs and nothing is written for
  // an unattributed red. --sella guest is accepted deliberately: the
  // refusal targets anonymity, not the name guest.
  const namedResult = namedSella(values.get("--sella"), manifest, opusId, "red");
  if (namedResult === undefined) {
    console.error("red: no sella — pass --sella <id> or set $BISELLIUM_SELLA (use --sella guest to record as guest deliberately)");
    return { exitCode: 2 };
  }
  if (typeof namedResult !== "string") {
    console.error(namedResult.error);
    return { exitCode: 2 };
  }
  const sella = namedResult;
  const excluded = readSourceExcludes(manifest);
  if ("error" in excluded) {
    console.error(`red: ${excluded.error}`);
    return { exitCode: 2 };
  }
  const sourceExcludes = excluded.excludes;
  const cwdFlag = values.get("--cwd");
  const execCwd = cwdFlag !== undefined ? resolve(cwdFlag) : process.cwd();

  // Same exclusion set verify.ts computes: the officina itself, .bisellium/,
  // and any manifest source_excludes — so red's own log write is never what
  // makes the tree it just certified "dirty". Applies whenever the hashed
  // repository and the officina belong to one repository (a linked worktree
  // of the studio's repository included, W-166); an unrelated repository
  // (the usual reason to pass --cwd at all) has nothing of the officina's to
  // exclude.
  function hashRepo(repoDir: string): string {
    try {
      const studioGit = findGitRoot(root);
      const same = studioGit !== undefined && gitCommonDir(repoDir) !== undefined && gitCommonDir(repoDir) === gitCommonDir(root);
      const excludeDirs = same
        ? [relative(studioGit, realpathSync(root)).split(sep).join("/"), ".bisellium", ...sourceExcludes]
        : [];
      const hash = sourceTreeHash(repoDir, excludeDirs, "HEAD");
      const dirty = isDirtyOutside(repoDir, excludeDirs);
      return `${dirty ? "dirty" : "tree"}:${hash}`;
    } catch {
      return "unknown";
    }
  }

  // The tree a red certifies is the repo containing the directory the
  // command actually runs in — never assumed from wherever `--studio` lives
  // (the round-3 false certificate, W-021 B2) and never chosen by `--repo`
  // (W-166): `--repo` may only confirm it.
  const repository = redRepository(execCwd, values.get("--repo"), cwdFlag !== undefined);
  if ("error" in repository) {
    console.error(repository.error);
    return { exitCode: 2 };
  }
  const treeHeader = "header" in repository ? repository.header : hashRepo(repository.root);

  // W-166: a brief that carries "Red order: one at a time" opts in. Everything below is refused (exit 2)
  // before any command runs; without the line the red behaves as it always did.
  const optIn = redOrderOptIn(root, opusId);
  if ("error" in optIn) {
    console.error(optIn.error);
    return { exitCode: 2 };
  }
  // W-473: the failing assertion behaviour k's genuine red declares, read before any command runs; a brief with none
  // (one signed before W-473, an opus with no record or spec) records as before
  const declared = optIn.brief === undefined ? [] : declaredReds(optIn.brief, behaviour);
  if (declared.length > 1) {
    console.error(`red: ${opusId}: behaviour ${behaviour}'s genuine red declares ${declared.length} failing assertions; one, or none — nothing run`);
    return { exitCode: 2 };
  }
  let prerequisites: string[][] = [];
  if (optIn.optedIn) {
    const refuse = (why: string): WriteResult => {
      console.error(`red: ${opusId} declares "Red order: one at a time": ${why}`);
      return { exitCode: 2 };
    };
    if (!("root" in repository) || !treeHeader.startsWith("tree:"))
      return refuse(`the red needs a clean "tree:" identity, not "${treeHeader}"; commit the tests first, then re-record`);
    if (realpathSync(execCwd) !== repository.root) return refuse(`run it from the repository root ${repository.root}, not ${execCwd}`);
    try {
      execFileSync("git", ["merge-base", "--is-ancestor", "HEAD", `refs/heads/opus/${opusId}`], {
        cwd: repository.root,
        timeout: GIT_TIMEOUT_MS,
        stdio: ["ignore", "ignore", "ignore"],
      });
    } catch {
      return refuse(`HEAD is not on refs/heads/opus/${opusId}; record it in that branch's worktree`);
    }
    if (cmd.some((a) => a.length === 0 || /\s/.test(a))) return refuse("every argument after \"--\" must be non-empty and free of whitespace, so the host replay re-splits it");
    const listed = prerequisiteCommands(root, opusId, behaviour);
    if ("error" in listed) {
      console.error(listed.error);
      return { exitCode: 2 };
    }
    prerequisites = listed.commands;
  }
  // W-233: in a studio that requires step tickets, after the red-order checks and before any command runs
  const ticket = requireTicket({ studio: root, manifest, opus: opusId, verb: "red", action: "red", round: behaviour });
  if ("refusal" in ticket) {
    console.error(ticket.refusal);
    return { exitCode: 2 };
  }

  // W-461: certify's replay builds the web bundle at the commit this red records on; a commit that does not build is refused here
  if (optIn.optedIn) {
    const at = (repository as { root: string }).root;
    const built = webBuild(at);
    if (built.carried && !built.ok) {
      let head = "HEAD";
      try {
        head = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: at, encoding: "utf8", timeout: GIT_TIMEOUT_MS }).trim();
      } catch {
        /* the name only */
      }
      console.error(`red: ${webBuildFailure(behaviour, built)} at ${head}: certify's replay builds the web bundle at this commit and would refuse this red — nothing recorded`);
      console.error(built.tail);
      return { exitCode: 1 };
    }
  }
  for (const [i, argv] of prerequisites.entries()) {
    console.error(`red: prerequisite behaviour ${i + 1}: ${argv.join(" ")}`);
    const ran = await runCapture(argv, execCwd);
    if (!prerequisitePassed(ran)) {
      console.error(`red: behaviour ${i + 1}'s recorded command did not pass (exit ${ran.exitCode}, at least one passed test required) — nothing recorded`);
      return { exitCode: 1 };
    }
  }

  const { exitCode: cmdExit, output, spawnError } = await runCapture(cmd, execCwd);

  if (spawnError !== undefined) {
    console.error(`red: failed to run command: ${spawnError} — nothing recorded`);
    return { exitCode: 2 };
  }

  if (cmdExit === 0) {
    console.error(`red: command exited 0 — that command passed, nothing recorded`);
    return { exitCode: 1 };
  }

  // W-473: a declared red is recorded only when its output fails at the declared assertion, not at another cause
  const pin = declared[0];
  if (pin !== undefined && !redFailsAt(output, pin)) {
    const got = firstFailure(output);
    console.error(`red: behaviour ${behaviour} did not fail at its declared assertion, pinned by \`${pin.row}\` "${pin.assertion}"; its first failure is ${got === undefined ? "no assertion" : JSON.stringify(got)} — nothing recorded`);
    return { exitCode: 1 };
  }

  // W-573: certify replays this red with an empty HOME and a fresh TMPDIR and accepts only what its classifier accepts; the
  // command is run once more in that environment, and a red certify would refuse, one failing at other tests there, or one
  // whose cell cannot be opened (a missing or unwritable TMPDIR) records nothing; the cell's removal is attempted whatever the result
  if (optIn.optedIn) {
    let cell: Cell | undefined;
    let refused: string | undefined;
    try {
      cell = openCell();
      const again = await runCapture(cmd, execCwd, cell.env);
      refused = again.spawnError !== undefined ? `could not be run in certify's replay cell: ${again.spawnError}` : cellRefusal({ exitCode: cmdExit, output }, again);
    } catch (e) {
      refused = `could not be run in certify's replay cell: ${(e as Error).message}`;
    } finally {
      cell?.close();
    }
    if (refused !== undefined) {
      console.error(`red: behaviour ${behaviour}'s command ${refused} — nothing recorded`);
      return { exitCode: 1 };
    }
  }

  // W-645: an output that fails in the tree (a module that did not load, a served row whose server never started or never
  // printed its port and token) is no behaviour's red, whatever assertion it declares; after the classifier's own refusals
  const wrongTree = wrongTreeRed(output);
  if (wrongTree !== undefined) {
    console.error(`red: behaviour ${behaviour}'s output ${wrongTree} — nothing recorded`);
    return { exitCode: 1 };
  }

  if (optIn.optedIn && hashRepo((repository as { root: string }).root) !== treeHeader) {
    console.error(`red: the commands changed the tree outside the exclusions (it was ${treeHeader}) — nothing recorded`);
    return { exitCode: 1 };
  }

  // W-233: the claim, after the exit-0 and tree checks and before anything is written
  const claim = claimPending(ticket);
  if ("refusal" in claim) {
    console.error(claim.refusal);
    return { exitCode: 2 };
  }
  let realRedsDir: string;
  try {
    realRedsDir = ensureRealDirectory(root, "ci", "reds", opusId);
  } catch (e) {
    console.error(`red: ${(e as Error).message}`);
    return { exitCode: 2 };
  }
  const nn = String(behaviour).padStart(2, "0");
  const logPath = join(realRedsDir, `${nn}.log`);
  const header = [
    `# behaviour: ${behaviour}`,
    `# command: ${cmd.join(" ")}`,
    `# exit: ${cmdExit}`,
    `# at: ${now.toISOString()}`,
    `# sella: ${sella}`,
    `# tree: ${treeHeader}`,
    ...("line" in ticket ? [`# ticket: ${ticket.line}`] : []),
  ].join("\n");
  writeFileSync(logPath, `${header}\n\n${output}`);
  releaseClaim(claim);

  console.log(`${opusId}: red recorded for behaviour ${behaviour} -> ci/reds/${opusId}/${nn}.log`);
  if (treeHeader.startsWith("dirty:"))
    console.error("red: warning: the working tree is dirty, so this red records a dirty: tree identity that the producer replay refuses; commit the tests first, then re-record");
  return { exitCode: 0 };
}

// ---------------------------------------------------------------------------
// 5. halt — any active state -> halted (W-042). Terminal ("abandon") is a
//    halt whose resume_when is "never" (see the brief's Intent): one verb,
//    one state id, no second terminal id to plumb through six readers.
// ---------------------------------------------------------------------------

const HALT_USAGE =
  "usage: bisellium halt <opus> --reason <text> --resume-when <text> --decision <id> [--sella <id>] [--studio <dir>] [--now <iso>]";

export interface RunHaltOptions extends WriteOptions {
  /** W-806: the queue's release writer (halt moves the ranked line to halted: and clears the lane). */
  queueRelease?: QueueRelease;
}

export function runHalt(args: string[], opts: RunHaltOptions = {}): WriteResult {
  const parsed = parseFlags(args, { valued: ["--reason", "--resume-when", "--decision", "--sella", "--studio", "--now"] });
  if ("error" in parsed) {
    console.error(`${parsed.error}\n${HALT_USAGE}`);
    return { exitCode: 2 };
  }
  const { values, positionals } = parsed;
  const opusId = positionals[0];
  if (!opusId) {
    console.error(HALT_USAGE);
    return { exitCode: 2 };
  }

  const reason = values.get("--reason");
  const resumeWhen = values.get("--resume-when");
  const decisionId = values.get("--decision");
  if (!reason || !resumeWhen || !decisionId) {
    console.error(HALT_USAGE);
    return { exitCode: 2 };
  }

  const now = resolveExactNow(values.get("--now"), opts.now);
  if (!now) {
    console.error("--now must be an ISO date");
    return { exitCode: 2 };
  }

  const opened = openStudio(values.get("--studio"));
  if ("error" in opened) {
    console.error(opened.error);
    return { exitCode: 2 };
  }
  const { root, manifest } = opened;

  const opusPath = safeItemPath(join(root, "opera"), opusId);
  if (typeof opusPath !== "string" || !existsSync(opusPath)) {
    console.error(`unknown opus: ${opusId}`);
    return { exitCode: 2 };
  }
  const unsafeHaltOpus = unsafeOpusProblem(root, opusId);
  if (unsafeHaltOpus) {
    console.error(`${opusId}: opus.reference: ${unsafeHaltOpus}`);
    return { exitCode: 2 };
  }

  // D-021 (W-033 round-1 A1): right after the record-existence check, before
  // any state check, so a trunk caller gets the ownership message rather
  // than "already halted"/"already done".
  const refusal = recordOwnerRefusal(root, opusId);
  if (refusal !== undefined) {
    console.error(refusal);
    return { exitCode: 2 };
  }

  const currentState = readState(opusPath);
  if (typeof currentState !== "string") {
    console.error(currentState.error);
    return { exitCode: 2 };
  }
  // Mirrors describeLifecycle's own transition table (every state but
  // `done` can reach `halted`), plus re-halting refused outright: it would
  // silently overwrite a recorded reason/decision with a new one, and
  // amending a halt in place is out of scope (see the brief).
  if (currentState === "done" || currentState === "halted") {
    console.error(`${opusId} is already ${currentState} — halt refused`);
    return { exitCode: 2 };
  }

  // D-008 containment via the shared helper — `--decision` is an id, not a
  // caller-supplied path, so this is safeItemPath (like --opus above), never
  // a fresh join() or ready's isContained (which is for paths).
  const decisionPath = safeItemPath(join(root, "decisions"), decisionId);
  if (typeof decisionPath !== "string" || !existsSync(decisionPath)) {
    console.error(`${opusId}: --decision "${decisionId}" not found under decisions/`);
    return { exitCode: 2 };
  }
  const containedDecision = readContainedRegularFile(root, `decisions/${decisionId}.md`, "decisions");
  if ("error" in containedDecision) {
    console.error(`${opusId}: --decision "${decisionId}" is unsafe: ${containedDecision.error}`);
    return { exitCode: 2 };
  }

  const haltSellaResult = resolveSella(values.get("--sella"), manifest, opusId, "halt");
  if (typeof haltSellaResult !== "string") {
    console.error(haltSellaResult.error);
    return { exitCode: 2 };
  }
  const sella = haltSellaResult;

  // W-806: the queue's release is planned before any write; a queue.yml it cannot edit refuses the halt
  const release = opts.queueRelease?.(root, opusId, "halted");
  if (release?.kind === "refused") {
    console.error(`${opusId}: halt refused: ${release.why}`);
    return { exitCode: 1 };
  }

  editOpusFrontMatter(opusPath, (doc) => {
    doc.setIn(["state"], "halted");
    doc.setIn(["halted_at"], now.toISOString());
    doc.setIn(["reason"], reason);
    doc.setIn(["resume_when"], resumeWhen);
    doc.setIn(["halted_by"], decisionId);
    return undefined;
  });

  emitEvent(root, manifest, "workflow.state_changed", now, {
    [WF.ITEM_ID]: opusId,
    [WF.STATE_FROM]: currentState,
    [WF.STATE_TO]: "halted",
    [WF.ACTOR_ROLE]: sella,
  });

  console.log(`${opusId}: state=halted by=${decisionId}`);
  if (!writeRelease(opusId, "halt", release)) return { exitCode: 1 };
  return { exitCode: 0 };
}

// ---------------------------------------------------------------------------
// 5b. lift — halted -> greenlit, or building for a record past ready (W-525). A halt names its decision; so does its lift.
// ---------------------------------------------------------------------------

const LIFT_USAGE = "usage: bisellium lift <opus> --reason <text> --decision <id> [--sella <id>] [--studio <dir>] [--now <iso>]";

/** W-525: `check` blocks a record out of `halted` with no declared milestone and value (`opus.milestone`), so a verb that moves one asks first. Inert with no milestones.yml, as the rule is. */
function milestoneProblem(root: string, front: Record<string, unknown>): string | undefined {
  if (!existsSync(join(root, "milestones.yml"))) return undefined;
  const m = front["milestone"];
  if (typeof m === "string" && declaredMilestoneIds(root).has(m) && MILESTONE_VALUES.includes(front["value"] as number)) return undefined;
  return "it has no declared milestone and value: run bisellium amend first (--milestone <id> --value <n> --reason <text>)";
}

export interface RunLiftOptions extends WriteOptions {
  /** The Queue's reader; the CLI passes queue.ts's liftQueueRefusal. */
  queueRefusal: (root: string, opusId: string) => string | undefined;
}

interface RuledRecord {
  values: Map<string, string>;
  opusId: string;
  decisionId: string;
  now: Date;
  root: string;
  manifest: Manifest;
  opusPath: string;
  front: Record<string, unknown>;
  refuse: (why: string) => WriteResult;
}

/** W-525: `openStudio` only parses, and both verbs resolve a seat from `sellae` and emit an event under `studio`, so a malformed one refuses here and never throws. */
function manifestProblem(manifest: unknown): string | undefined {
  if (typeof manifest !== "object" || manifest === null || Array.isArray(manifest)) return "it is not a mapping";
  const m = manifest as Record<string, unknown>;
  if (typeof m["studio"] !== "string" || m["studio"].trim() === "") return 'its "studio" is not a non-blank string';
  const seats = m["sellae"];
  if (!Array.isArray(seats) || seats.some((s: unknown) => typeof s !== "object" || s === null || typeof (s as { id?: unknown }).id !== "string")) return 'its "sellae" is not a list of seats with ids';
  return undefined;
}

/** W-525: what `lift` and `conclude` both do first; a WriteResult is a refusal already printed. */
function openRuledRecord(args: string[], valued: string[], usage: string, verb: string, opts: WriteOptions): RuledRecord | WriteResult {
  const stop = (message: string): WriteResult => {
    console.error(message);
    return { exitCode: 2 };
  };
  const parsed = parseFlags(args, { valued: [...valued, "--decision", "--sella", "--studio", "--now"] });
  if ("error" in parsed) return stop(`${parsed.error}\n${usage}`);
  const { values, positionals } = parsed;
  if (positionals.length > 1) return stop(`one opus id only, not "${positionals[1]}"\n${usage}`);
  const opusId = positionals[0];
  const decisionId = values.get("--decision");
  if (!opusId || !decisionId?.trim() || valued.some((k) => !values.get(k)?.trim())) return stop(usage);
  const now = resolveExactNow(values.get("--now"), opts.now);
  if (!now) return stop("--now must be an ISO date");
  const opened = openStudio(values.get("--studio"));
  if ("error" in opened) return stop(opened.error);
  const malformed = manifestProblem(opened.manifest);
  if (malformed !== undefined) return stop(`${join(opened.root, "bisellium.yml")}: ${malformed}`);
  const opusPath = safeItemPath(join(opened.root, "opera"), opusId);
  if (typeof opusPath !== "string" || !existsSync(opusPath)) return stop(`unknown opus: ${opusId}`);
  const refusal = unsafeOpusProblem(opened.root, opusId) ?? recordOwnerRefusal(opened.root, opusId);
  if (refusal !== undefined) return stop(refusal);
  let front: Record<string, unknown>;
  try {
    front = readFront<Record<string, unknown>>(opusPath).data;
  } catch (e) {
    return stop(`${opusId}: its record cannot be read: ${(e as Error).message.split("\n")[0]}`);
  }
  if (typeof front !== "object" || front === null || Array.isArray(front)) return stop(`${opusId}: its record is not a mapping`);
  return { values, opusId, decisionId, now, root: opened.root, manifest: opened.manifest, opusPath, front, refuse: (why) => stop(`${opusId}: ${verb} refused: ${why}`) };
}

export function runLift(args: string[], opts: RunLiftOptions): WriteResult {
  const open = openRuledRecord(args, ["--reason"], LIFT_USAGE, "lift", opts);
  if ("exitCode" in open) return open;
  const { values, opusId, decisionId, now, root, manifest, opusPath, front, refuse } = open;
  const reason = values.get("--reason")!;
  if (front["state"] !== "halted") return refuse(`it is not halted (state: ${String(front["state"] ?? "?")})`);
  if (terminalHalt(front["resume_when"])) return refuse(`its halt is terminal (resume when: ${String(front["resume_when"])}); file a new opus for the work`);
  const unliftable = unliftableHalt(front);
  if (unliftable !== undefined) return refuse(unliftable);
  const haltedAt = instant(front["halted_at"])!.getTime();
  const ruling = patronDecisionProblem(root, manifest, decisionId, { rulingNames: opusId, after: haltedAt, afterWhat: "the halt" });
  if (ruling !== undefined) return refuse(ruling);
  const unmapped = milestoneProblem(root, front);
  if (unmapped !== undefined) return refuse(unmapped);
  const unranked = opts.queueRefusal(root, opusId);
  if (unranked !== undefined) return refuse(unranked);
  // who lifted goes on the row, so nothing defaults to guest (namedSella, as amend and red read it)
  const sella = namedSella(values.get("--sella"), manifest, opusId, "lift");
  if (sella === undefined) return refuse("name who: --sella or $BISELLIUM_SELLA");
  if (typeof sella !== "string") return refuse(sella.error);
  const to = tookLadder(front) ? "building" : "greenlit";
  const superseded = `halted ${String(front["halted_at"])} by ${String(front["halted_by"])}: ${String(front["reason"])}; resume when: ${String(front["resume_when"])}`;
  editOpusFrontMatter(opusPath, (doc) => {
    if (doc.getIn(["amendments"], true) === undefined) doc.setIn(["amendments"], doc.createNode([]));
    doc.addIn(["amendments"], { at: now.toISOString(), sella, field: "halt", reason, decision: decisionId, superseded });
    doc.setIn(["state"], to);
    for (const k of ["halted_at", "reason", "resume_when", "halted_by"]) doc.delete(k);
    return undefined;
  });
  emitEvent(root, manifest, "workflow.state_changed", now, {
    [WF.ITEM_ID]: opusId,
    [WF.STATE_FROM]: "halted",
    [WF.STATE_TO]: to,
    [WF.ACTOR_ROLE]: sella,
  });
  console.log(`${opusId}: state=${to} lifted by=${decisionId}`);
  return { exitCode: 0 };
}

// ---------------------------------------------------------------------------
// 5c. conclude — backlog|greenlit -> done for a research record (W-525): research takes no build ladder, so no gate, branch or
//     ticket applies; the report it produced is the evidence, kept in acta/, and a Patron's decision names the opus.
// ---------------------------------------------------------------------------

const CONCLUDE_USAGE = "usage: bisellium conclude <opus> --from <report> --decision <id> --sella <id> [--studio <dir>] [--now <iso>]";

/** W-525: the one validator of a `concludedResearch` candidate, for `check` and `owedRetros`: its report in acta/, naming this opus, and its Patron's decision naming it too. */
export function conclusionProblem(root: string, manifest: Pick<Manifest, "patron">, id: string, record: Record<string, unknown>): string | undefined {
  const rel = record["report"];
  if (typeof rel !== "string" || rel.trim() === "") return `report ${JSON.stringify(rel)} is not a path under acta/`;
  const file = readContainedRegularFile(root, rel, "acta");
  if ("error" in file) return `report ${rel}: ${file.error}`;
  try {
    if (parseFrontMatter<Record<string, unknown>>(file.bytes.toString("utf8"), rel).data["opus"] !== id) return `report ${rel} does not name ${id} in its opus key`;
  } catch {
    return `report ${rel} could not be read`;
  }
  const by = record["concluded_by"];
  if (typeof by !== "string" || by.trim() === "") return `concluded_by ${JSON.stringify(by)} is not a decision id`;
  return patronDecisionProblem(root, manifest, by, { rulingNames: id });
}

export function runConclude(args: string[], opts: WriteOptions = {}): WriteResult {
  const open = openRuledRecord(args, ["--from", "--sella"], CONCLUDE_USAGE, "conclude", opts);
  if ("exitCode" in open) return open;
  const { values, opusId, decisionId, now, root, manifest, opusPath, front, refuse } = open;
  const from = values.get("--from")!;
  const sella = values.get("--sella")!;
  if (front["kind"] !== "research") return refuse(`its kind is ${String(front["kind"])}, not research`);
  const state = String(front["state"] ?? "?");
  if (state !== "backlog" && state !== "greenlit") return refuse(`it is ${state}, not backlog or greenlit${state === "halted" ? ": lift it first" : ""}`);
  if (tookLadder(front)) return refuse("it has taken the build ladder, so its gates apply");
  // acta.author asks for a declared sella or the Patron: no guest, and no minted instance
  // W-531: an old id is the seat it names; the acta records the canonical seat
  const concluded = resolveSeat(manifest, sella);
  if (concluded === undefined || concluded.instance !== undefined) return refuse(`--sella ${sella} is not a declared sella`);
  const ruling = patronDecisionProblem(root, manifest, decisionId, { rulingNames: opusId });
  if (ruling !== undefined) return refuse(ruling);
  const unmapped = milestoneProblem(root, front);
  if (unmapped !== undefined) return refuse(unmapped);
  let report: string;
  try {
    if (!lstatSync(from).isFile()) return refuse(`--from ${from} is not a regular file`);
    report = readFileSync(from, "utf8");
  } catch (e) {
    return refuse(`--from ${from} cannot be read: ${(e as Error).message.split("\n")[0]}`);
  }
  if (report.trim() === "") return refuse(`--from ${from} is empty`);
  const rel = `acta/${now.toISOString().slice(0, 10)}-report-${opusId}.md`;
  const head = `---\nauthor: ${JSON.stringify(concluded.seat.id)}\nkind: consultation\ntitle: ${JSON.stringify(`Report ${opusId}`)}\nat: ${JSON.stringify(now.toISOString())}\nopus: ${JSON.stringify(opusId)}\n---\n`;
  try {
    // "wx": never over an existing file or through a symlink at the final name
    writeFileSync(join(ensureRealDirectory(root, "acta"), basename(rel)), head + report, { flag: "wx" });
  } catch (e) {
    return refuse(`${rel} cannot be written: ${(e as Error).message.split("\n")[0]}`);
  }
  editOpusFrontMatter(opusPath, (doc) => {
    doc.setIn(["state"], "done");
    doc.setIn(["end"], now.toISOString());
    doc.setIn(["report"], rel);
    doc.setIn(["concluded_by"], decisionId);
    return undefined;
  });
  emitEvent(root, manifest, "workflow.state_changed", now, {
    [WF.ITEM_ID]: opusId,
    [WF.STATE_FROM]: state,
    [WF.STATE_TO]: "done",
    [WF.ACTOR_ROLE]: sella,
  });
  console.log(`${opusId}: done report=${rel} by=${decisionId}`);
  return { exitCode: 0 };
}

/** W-127: every problem that keeps this brief from admission under `limit`
 *  (`brief_behaviour_limit`), in order; empty when it is admitted. The one
 *  predicate `ready`, `check` and `next`'s spec-review order (W-196) share. */
export function briefAdmissionProblems(
  root: string,
  manifest: Pick<Manifest, "patron" | "collegia"> & SeatRoster,
  opusId: string,
  briefText: string,
  limit: number,
): string[] {
  // The Patron ruled (2026-10-05) that the design collegium's magister grants exceptions.
  // `collegia` is the caller's to validate, but a malformed one yields a problem, never a throw.
  const rows: unknown[] = Array.isArray(manifest.collegia) ? manifest.collegia : [];
  const design = rows.find((c) => typeof c === "object" && c !== null && (c as { id?: unknown }).id === "design") as
    | { magister?: unknown }
    | undefined;
  // W-704 (W-590): the exception's author is the seat that signs legacy specs (the design magister when the ruling was made),
  // spec_seats.legacy_signer when set, so moving the design magister does not move the exception authority; a bad one is a
  // problem before any fallback (the admission refuses, as next and verdict do)
  const legacy = readLegacySigner(manifest);
  const magister = legacy !== undefined && "signer" in legacy ? legacy.signer : typeof design?.magister === "string" && design.magister.length > 0 ? design.magister : undefined;
  const { problems, exception } = readBriefAdmission(briefText, limit);
  if (legacy !== undefined && "error" in legacy) return [legacy.error, ...problems];
  if (exception === undefined) return problems;
  const p = magister
    ? patronDecisionProblem(root, manifest, exception, { by: magister, mustName: opusId, roster: manifest })
    : "no design collegium declares a magister";
  // Where clause 2's problem sits: after clause 1's family problem (at most one), before everything else.
  // ponytail: the index reads clause 1's message prefix; a reworded family message moves it.
  if (p !== undefined) problems.splice(/^(declares |decree family )/.test(problems[0] ?? "") ? 1 : 0, 0, `behaviour limit exception: ${p}`);
  return problems;
}

const namesToken = (text: string, token: string): boolean =>
  new RegExp(`(?<![A-Za-z0-9_-])${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9_-])`).test(text);

/**
 * Whether `decisionId` names an honourable Patron decision: a non-empty
 * string that `safeItemPath` resolves under `<root>/decisions` to a file
 * that exists, whose front matter parses, and whose `by` equals
 * `manifest.patron ?? "patron"`. Never throws — every failure comes back as
 * a problem string naming the decision id (or "waived_by" when there is no
 * usable id at all). The one predicate `runWaive` (step 9) and `runDone`'s
 * human-gate branch both call (studio/briefs/W-034.md, "One predicate, two
 * callers") — never re-derived at either call site.
 */
export function patronDecisionProblem(
  root: string,
  manifest: Pick<Manifest, "patron">,
  decisionId: unknown,
  opts?: { by?: string; mustName?: string; rulingNames?: string; grantLine?: string; after?: number; afterWhat?: string; roster?: SeatRoster },
): string | undefined {
  if (typeof decisionId !== "string" || decisionId.trim().length === 0) return `waived_by is missing or not a string`;
  const decisionPath = safeItemPath(join(root, "decisions"), decisionId);
  if (typeof decisionPath !== "string" || !existsSync(decisionPath)) return `decision "${decisionId}" not found`;
  const contained = readContainedRegularFile(root, `decisions/${decisionId}.md`, "decisions");
  if ("error" in contained) return `decision "${decisionId}" is unsafe: ${contained.error}`;
  // One read: the contained bytes are the only thing parsed, so the path is never reopened after the check.
  const text = contained.bytes.toString("utf8");
  let data: Record<string, unknown>;
  try {
    data = parseFrontMatter<Record<string, unknown>>(text, decisionPath).data;
  } catch {
    return `decision "${decisionId}" could not be read`;
  }
  const by = data["by"];
  if (typeof by !== "string" || by.length === 0) return `decision "${decisionId}" has no "by"`;
  // W-127: `opts.by` swaps the expected author (a brief's exception is the architect's); no opts means the Patron.
  if (opts?.by !== undefined) {
    // W-730: with `opts.roster`, a by: naming an old id of the expected seat (sella_aliases) is that seat (sameSella)
    if (by !== opts.by && !(opts.roster !== undefined && sameSella(opts.roster, by, opts.by))) return `decision "${decisionId}" is by "${by}", not "${opts.by}"`;
  } else {
    const patronId = manifest.patron ?? "patron";
    if (by !== patronId) return `decision "${decisionId}" is by "${by}", not patron "${patronId}"`;
  }
  // `opts.mustName`: an exception must name the opus it lifts the limit for (the one contained read above).
  // as a whole token: W-12 is not named by a decision that only names W-127.
  if (opts?.mustName !== undefined && !namesToken(text, opts.mustName))
    return `decision "${decisionId}" does not name ${opts.mustName}`;
  // W-525: named in the ruling itself: every hand-written decision opens with a line naming W-157 above it.
  // The heading is a whole line, split at LF with one trailing CR dropped, then compared as a string: LF and CRLF files read alike, and a
  // lone CR or U+2028/U+2029 (line ends to a /m regex) never opens one.
  if (opts?.rulingNames !== undefined) {
    const lines = parseFrontMatter(text, decisionPath).body.split("\n");
    const at = lines.findIndex((line) => {
      const whole = line.endsWith("\r") ? line.slice(0, -1) : line;
      return whole === "## Ruling" || whole === "## Decree";
    });
    if (at === -1) return `decision "${decisionId}" holds no ## Ruling section`;
    if (!namesToken(lines.slice(at).join("\n"), opts.rulingNames)) return `decision "${decisionId}" does not name ${opts.rulingNames} in its ruling`;
  }
  // W-167: a ruling's own sentence on a line of its own, and a time strictly after the failure it rules on.
  if (opts?.grantLine !== undefined && !parseFrontMatter(text, decisionPath).body.split("\n").includes(opts.grantLine))
    return `decision "${decisionId}" holds no line "${opts.grantLine}"`;
  if (opts?.after !== undefined) {
    const at = data["at"];
    const problem = utcTimestampProblem(at);
    if (problem !== undefined) return `decision "${decisionId}" at ${problem}`;
    if (instant(at)!.getTime() <= opts.after) return `decision "${decisionId}" is dated ${at as string}, not after ${opts.afterWhat ?? "the failure it rules on"} (${new Date(opts.after).toISOString()})`;
  }
  return undefined;
}

/**
 * W-167: the one reader of `round_rulings` (D-046 §2). Absent is no rulings. Present, it is a non-empty list of distinct
 * decision ids, valid only once three failures count, each a decision by the manifest's `patron` (never defaulted) dated
 * strictly after the third counted failure and holding the exact grant line for this opus. One bad id rejects the list.
 */
export function readRoundRulings(
  root: string,
  manifest: Pick<Manifest, "patron">,
  rec: Record<string, unknown>,
  id: string,
  rounds: readonly BuildReviewRound[],
): { rulings: string[] } | { error: string } {
  const raw = rec["round_rulings"];
  if (raw === undefined) return { rulings: [] };
  const bad = (why: string): { error: string } => ({ error: `${id}: round_rulings: ${why}` });
  if (!Array.isArray(raw) || raw.length === 0 || !raw.every((v) => typeof v === "string" && v !== "")) return bad("must be a non-empty list of decision-id strings");
  if (new Set(raw).size !== raw.length) return bad("lists a decision id twice");
  const counted = countedFailures(rounds);
  if (counted.length < 3) return bad(`present with ${counted.length} counted failed build-review rounds; a ruling needs a third failure to postdate`);
  const patron = manifest.patron;
  if (typeof patron !== "string" || patron === "" || patron !== patron.trim()) return bad("bisellium.yml#patron must be a non-empty string equal to its own trim");
  const grantLine = `Grant: one more build-review round for ${id}.`;
  for (const decisionId of raw as string[]) {
    const problem = patronDecisionProblem(root, manifest, decisionId, { by: patron, grantLine, after: counted[2]!.at });
    if (problem !== undefined) return bad(problem);
  }
  return { rulings: raw as string[] };
}

// ---------------------------------------------------------------------------
// 6. waive — building|verifying|review: an honourable Patron waiver on a
//    kind: human gate only (W-034). The one writer of `status: waived`;
//    `runDone`'s human branch above is the one reader that trusts it.
// ---------------------------------------------------------------------------

const WAIVE_USAGE =
  "usage: bisellium waive <opus> --gate <id> --reason <text> --decision <id> [--sella <id>] [--studio <dir>] [--now <iso>]";

export function runWaive(args: string[], opts: WriteOptions = {}): WriteResult {
  const parsed = parseFlags(args, { valued: ["--gate", "--reason", "--decision", "--sella", "--studio", "--now"] });
  if ("error" in parsed) {
    console.error(`${parsed.error}\n${WAIVE_USAGE}`);
    return { exitCode: 2 };
  }
  const { values, positionals } = parsed;
  const opusId = positionals[0];
  const gateId = values.get("--gate");
  const reason = values.get("--reason");
  const decisionId = values.get("--decision");
  if (!opusId || !gateId || !reason || !reason.trim() || !decisionId) {
    console.error(WAIVE_USAGE);
    return { exitCode: 2 };
  }

  const now = resolveExactNow(values.get("--now"), opts.now);
  if (!now) {
    console.error("--now must be an ISO date");
    return { exitCode: 2 };
  }

  const opened = openStudio(values.get("--studio"));
  if ("error" in opened) {
    console.error(opened.error);
    return { exitCode: 2 };
  }
  const { root, manifest } = opened;

  const opusPath = safeItemPath(join(root, "opera"), opusId);
  if (typeof opusPath !== "string" || !existsSync(opusPath)) {
    console.error(`unknown opus: ${opusId}`);
    return { exitCode: 2 };
  }
  const unsafeWaiveOpus = unsafeOpusProblem(root, opusId);
  if (unsafeWaiveOpus) {
    console.error(`${opusId}: opus.reference: ${unsafeWaiveOpus}`);
    return { exitCode: 2 };
  }

  // D-021 (W-033 round-1 A1): right after the record-existence check, before
  // any state/gate/decision check, so a trunk caller gets the ownership
  // message rather than a deeper refusal (opus behaviour 7).
  const refusal = recordOwnerRefusal(root, opusId);
  if (refusal !== undefined) {
    console.error(refusal);
    return { exitCode: 2 };
  }

  const currentState = readState(opusPath);
  if (typeof currentState !== "string") {
    console.error(currentState.error);
    return { exitCode: 2 };
  }
  if (!DONE_FROM_STATES.has(currentState)) {
    console.error(`${opusId} is not building, verifying or review (state: ${currentState || "?"})`);
    return { exitCode: 2 };
  }

  const probatio = manifest.probationes.find((p) => p.id === gateId);
  if (!probatio) {
    console.error(`${opusId}: gate "${gateId}" not declared`);
    return { exitCode: 2 };
  }
  if (probatio.kind === "automated") {
    console.error(`${opusId}: gate "${gateId}" cannot be waived (probatio.waived.automated)`);
    return { exitCode: 2 };
  }
  if (probatio.kind === "agent") {
    console.error(`${opusId}: gate "${gateId}" cannot be waived (probatio.waived.agent)`);
    return { exitCode: 2 };
  }

  const front = readFront<OpusFront>(opusPath).data;
  const rec = (front.probationes ?? {})[gateId];
  const currentStatus = typeof rec?.status === "string" ? rec.status : undefined;
  if (currentStatus === "passed" || currentStatus === "failed" || currentStatus === "waived") {
    console.error(`${opusId}: gate "${gateId}" is already ${currentStatus}`);
    return { exitCode: 2 };
  }

  const problem = patronDecisionProblem(root, manifest, decisionId);
  if (problem !== undefined) {
    console.error(`${opusId}: ${problem}`);
    return { exitCode: 2 };
  }

  const waiveSellaResult = resolveSella(values.get("--sella"), manifest, opusId, "waive");
  if (typeof waiveSellaResult !== "string") {
    console.error(waiveSellaResult.error);
    return { exitCode: 2 };
  }
  const sella = waiveSellaResult;

  editOpusFrontMatter(opusPath, (doc) => {
    doc.setIn(["probationes", gateId, "status"], "waived");
    doc.setIn(["probationes", gateId, "reason"], reason);
    doc.setIn(["probationes", gateId, "waived_by"], decisionId);
    doc.setIn(["probationes", gateId, "sella"], sella);
    doc.setIn(["probationes", gateId, "at"], now.toISOString());
    return undefined;
  });

  emitEvent(root, manifest, "workflow.gate_evaluated", now, {
    [WF.ITEM_ID]: opusId,
    [WF.GATE_ID]: gateId,
    [WF.GATE_STATUS]: "waived",
    [WF.GATE_EVIDENCE]: `decisions/${decisionId}.md`,
    [WF.ACTOR_ROLE]: sella,
  });

  console.log(`${opusId}: ${gateId} waived by ${decisionId}`);
  return { exitCode: 0 };
}

// ---------------------------------------------------------------------------
// 7. amend — retitle or re-point an opus record's `spec:`, the one CLI path
//    for a descriptive field (W-062). Works in ANY state, done and halted
//    included: nothing here is a lifecycle transition, so there is no state
//    gate to weaken or duplicate. `state`/`probationes`/`traditio`/`id` are
//    evidence or identity, never amendable — refused by name below.
// ---------------------------------------------------------------------------

const AMEND_USAGE = "usage: bisellium amend <opus> [--title <text>] [--spec <path>] [--arc <id>] [--parent <id>] [--ui-ruling <decision-id>] [--round-ruling <decision-id>] [--milestone <id> --value <n>] --reason <text> [--sella <id>] [--studio <dir>] [--now <iso>]";

/** W-152: the scale an opus is scored on (D-038), and the milestone ids
 *  declared in `<officina>/milestones.yml` (empty when the file is absent or
 *  unreadable — `amend` then refuses any mapping). */
function declaredMilestoneIds(root: string): Set<string> {
  try {
    const doc: unknown = parseYaml(readFileSync(join(root, "milestones.yml"), "utf8"));
    const list = typeof doc === "object" && doc !== null ? (doc as { milestones?: unknown }).milestones : undefined;
    return new Set(
      (Array.isArray(list) ? list : []).flatMap((m: unknown) => (typeof m === "object" && m !== null && typeof (m as { id?: unknown }).id === "string" ? [(m as { id: string }).id] : [])),
    );
  } catch {
    return new Set();
  }
}

/** Never-amendable fields, refused by name before argv is even parsed (an
 *  exact-arg scan, so `--title "--state"` is also refused — harmless, since
 *  refusing a title that is literally a flag name costs nothing). Each names
 *  the verb that actually owns the field, so the refusal sends the caller
 *  somewhere real (D-016) rather than just closing a door. */
const NOT_AMENDABLE: [string, string][] = [
  ["--state", "state is lifecycle, not description — use greenlight/ready/done/halt, or review --fail to reopen"],
  ["--probationes", "a gate is evidence — it is produced by verify/review/waive, never amended"],
  ["--traditio", "a handoff records what happened at a moment — use handoff"],
  ["--id", "an id must equal its filename — that is a rename, not an amendment"],
];

/** Thrown only from inside the `editOpusFrontMatter` callback below, when a
 *  pre-existing `amendments:` key is not a YAML sequence (a scalar, a
 *  mapping, or an alias to something else — land 9, finding 11: the
 *  predicate runs on the Document node, not the parsed data, because an
 *  alias-backed sequence resolves through `parse()` to a real array while
 *  the Document keeps an unresolved `Alias` that `doc.addIn` rejects).
 *  Caught by name in `runAmend` alone and translated to exit 2; anything
 *  else the callback throws is a real bug and re-thrown untouched —
 *  `editOpusFrontMatter` only writes after the callback returns, so a throw
 *  from inside it leaves the file untouched either way. */
class AmendShapeError extends Error {}

export function runAmend(args: string[], opts: WriteOptions = {}): WriteResult {
  // Never-amendable fields, refused by name before argv is even parsed
  // (D-016 — the refusal is the point) and therefore before the D-021
  // ownership guard below: an exact-arg scan, so `--title "--state"` is also
  // refused (harmless). A never-amendable flag is wrong on every ref, so
  // sending a trunk caller to switch checkouts first would send them to do
  // work that changes nothing.
  for (const [flag, why] of NOT_AMENDABLE) {
    if (args.includes(flag)) {
      console.error(`amend: ${flag} is not amendable — ${why}`);
      return { exitCode: 2 };
    }
  }

  const parsed = parseFlags(args, { valued: ["--title", "--spec", "--arc", "--parent", "--ui-ruling", "--round-ruling", "--milestone", "--value", "--reason", "--sella", "--studio", "--now"] });
  if ("error" in parsed) {
    console.error(`${parsed.error}\n${AMEND_USAGE}`);
    return { exitCode: 2 };
  }
  const { values, positionals } = parsed;
  const opusId = positionals[0];
  if (!opusId) {
    console.error(AMEND_USAGE);
    return { exitCode: 2 };
  }

  const titleFlag = values.get("--title");
  const specFlag = values.get("--spec");
  const arcFlag = values.get("--arc");
  const parentFlag = values.get("--parent");
  const rulingFlag = values.get("--ui-ruling");
  const roundRulingFlag = values.get("--round-ruling");
  const milestoneFlag = values.get("--milestone");
  const valueFlag = values.get("--value");
  if (titleFlag === undefined && specFlag === undefined && arcFlag === undefined && parentFlag === undefined && rulingFlag === undefined && roundRulingFlag === undefined && milestoneFlag === undefined && valueFlag === undefined) {
    console.error(AMEND_USAGE);
    return { exitCode: 2 };
  }
  // W-152: a mapping is the pair, never half of it.
  if ((milestoneFlag === undefined) !== (valueFlag === undefined)) {
    console.error(`amend: --milestone and --value come together\n${AMEND_USAGE}`);
    return { exitCode: 2 };
  }
  const valueNum = valueFlag !== undefined && /^\d+$/.test(valueFlag) ? Number(valueFlag) : undefined;
  if (valueFlag !== undefined && (valueNum === undefined || !MILESTONE_VALUES.includes(valueNum))) {
    console.error(`amend: --value ${valueFlag} must be one of ${MILESTONE_VALUES.join(", ")}`);
    return { exitCode: 2 };
  }

  // W-040's rule, verbatim: the reason is the feature. Stored as given
  // (never trimmed) — only its emptiness is judged, the same asymmetry
  // --title gets below.
  const reason = values.get("--reason");
  if (reason === undefined || reason.trim() === "") {
    console.error(`amend: --reason is required and must be non-empty\n${AMEND_USAGE}`);
    return { exitCode: 2 };
  }

  // check.ts:432 requires a non-empty title — refused here at the source
  // rather than leaving it to a later opus.keys finding.
  // W-472: and a title of more than TITLE_MAX_WORDS words, before the record is read.
  const amendTitleProblem = titleFlag === undefined ? undefined : (titleProblem(titleFlag) ?? titleWordsProblem(titleFlag));
  if (amendTitleProblem) {
    console.error(`amend: --title ${amendTitleProblem}`);
    return { exitCode: 2 };
  }

  // Land 8: an explicit --sella that is empty or whitespace is an assertion
  // of anonymity, not an omission, and is refused outright — never silently
  // written as a blank id that path.id.unvalidated would then block.
  const sellaFlag = values.get("--sella");
  if (sellaFlag !== undefined && sellaFlag.trim() === "") {
    console.error(`amend: --sella must not be blank — omit it to fall back to $BISELLIUM_SELLA or "guest"`);
    return { exitCode: 2 };
  }

  const now = resolveExactNow(values.get("--now"), opts.now);
  if (!now) {
    console.error("--now must be an ISO date");
    return { exitCode: 2 };
  }

  const opened = openStudio(values.get("--studio"));
  if ("error" in opened) {
    console.error(opened.error);
    return { exitCode: 2 };
  }
  const { root, manifest } = opened;

  const opusPath = safeItemPath(join(root, "opera"), opusId);
  if (typeof opusPath !== "string" || !existsSync(opusPath)) {
    console.error(`unknown opus: ${opusId}`);
    return { exitCode: 2 };
  }
  const unsafeAmendOpus = unsafeOpusProblem(root, opusId);
  if (unsafeAmendOpus) {
    console.error(`${opusId}: opus.reference: ${unsafeAmendOpus}`);
    return { exitCode: 2 };
  }

  // D-021, right after the record-existence check — the five siblings' own
  // ordering (the never-amendable scan above already ran, deliberately
  // ahead of this: see its own comment).
  const refusal = recordOwnerRefusal(root, opusId);
  if (refusal !== undefined) {
    console.error(refusal);
    return { exitCode: 2 };
  }

  const current = readFront<OpusFront>(opusPath).data;
  const currentTitle = typeof current.title === "string" ? current.title : undefined;
  const currentSpec = typeof current.spec === "string" ? current.spec : undefined;
  const currentArc = typeof current.arc === "string" ? current.arc : undefined;
  const currentParent = typeof current.parent === "string" ? current.parent : undefined;
  const currentMilestone: unknown = (current as Record<string, unknown>)["milestone"];
  const currentValue: unknown = (current as Record<string, unknown>)["value"];
  const currentRulings = Array.isArray(current.ui_rulings) ? current.ui_rulings.filter((value): value is string => typeof value === "string") : [];

  let specRel: string | undefined;
  if (specFlag !== undefined) {
    // --spec is an officina-relative path, and only that (land 10): reject
    // absolute first (even one that happens to sit inside the officina —
    // isContained alone would pass it, since resolve(root, "/abs") returns
    // the absolute path unchanged), then containment (D-008), then
    // existence, then "realpath is the path" (rev 3, finding 12): anchored
    // on the officina's own realpath so a symlinked $TMPDIR/home doesn't
    // reject everything. This subsumes rev 2's escape check (a symlink
    // pointing outside the officina is refused for being a symlink, before
    // its target's containment is even a question) and additionally catches
    // a symlink anywhere earlier in the path, not just the final component.
    if (isAbsolute(specFlag)) {
      console.error(`${opusId}: --spec "${specFlag}" must be officina-relative, not absolute`);
      return { exitCode: 2 };
    }
    if (!isContained(root, specFlag)) {
      console.error(`${opusId}: --spec "${specFlag}" resolves outside the officina (D-008) — refused`);
      return { exitCode: 2 };
    }
    const abs = join(root, specFlag);
    if (!existsSync(abs)) {
      console.error(`${opusId}: no spec at ${specFlag} — not ready`);
      return { exitCode: 2 };
    }
    const rootReal = realpathSync(root);
    let real: string;
    try {
      real = realpathSync(abs);
    } catch (e) {
      console.error(`${opusId}: --spec "${specFlag}" could not be resolved: ${(e as Error).message}`);
      return { exitCode: 2 };
    }
    if (real !== join(rootReal, specFlag)) {
      console.error(`${opusId}: --spec "${specFlag}" reaches its target through a symlink — refused`);
      return { exitCode: 2 };
    }
    // Land 7: creating spec: from absent is not an amendment — "new
    // --spec"/"new --brief" and "ready" own the first value.
    if (currentSpec === undefined) {
      console.error(`amend: ${opusId} has no spec: to amend — the first pointer is written by "new --spec"/"new --brief" or by "ready"`);
      return { exitCode: 2 };
    }
    // Land 3: spec is compared by canonical resolved target, not string
    // equality — "briefs/W-1.md" and "./briefs/W-1.md" name one document,
    // and recording an amendment between them would fabricate a change that
    // never happened.
    if (resolve(root, specFlag) === resolve(root, currentSpec)) {
      console.error(`${opusId}: --spec "${specFlag}" names the same document as the current spec: — nothing to amend`);
      return { exitCode: 2 };
    }
    specRel = specFlag;
  }

  // Land 3: title is compared as an exact scalar — leading/trailing
  // whitespace is a real change to a displayed field.
  if (titleFlag !== undefined && currentTitle === titleFlag) {
    console.error(`${opusId}: --title is identical to the current title — nothing to amend`);
    return { exitCode: 2 };
  }
  if (arcFlag !== undefined && currentArc === arcFlag) {
    console.error(`${opusId}: --arc is identical to the current arc — nothing to amend`);
    return { exitCode: 2 };
  }
  if (parentFlag !== undefined && currentParent === parentFlag) {
    console.error(`${opusId}: --parent is identical to the current parent — nothing to amend`);
    return { exitCode: 2 };
  }
  if (rulingFlag !== undefined && currentRulings.includes(rulingFlag)) {
    console.error(`${opusId}: --ui-ruling ${rulingFlag} is already present — nothing to amend`);
    return { exitCode: 2 };
  }

  // W-167: a ruling attaches only when the review configuration and history read cleanly, the existing list passes,
  // and the list with the new id appended passes (a repeat id fails distinctness); every refusal precedes any write.
  let roundRulings: string[] | undefined;
  let currentRoundRulings: unknown;
  if (roundRulingFlag !== undefined) {
    const config = readBuildReviewConfig(manifest);
    if ("error" in config) {
      console.error(`${opusId}: --round-ruling: ${config.error}`);
      return { exitCode: 2 };
    }
    const history = readBuildRounds(root, opusId, config.config);
    if ("error" in history) {
      console.error(`${opusId}: --round-ruling: ${history.error}`);
      return { exitCode: 2 };
    }
    const existing = readRoundRulings(root, manifest, current as Record<string, unknown>, opusId, history.rounds);
    if ("error" in existing) {
      console.error(`amend: ${existing.error}`);
      return { exitCode: 2 };
    }
    const appended = readRoundRulings(root, manifest, { ...(current as Record<string, unknown>), round_rulings: [...existing.rulings, roundRulingFlag] }, opusId, history.rounds);
    if ("error" in appended) {
      console.error(`amend: --round-ruling ${roundRulingFlag}: ${appended.error}`);
      return { exitCode: 2 };
    }
    roundRulings = appended.rulings;
    currentRoundRulings = existing.rulings;
  }

  if (milestoneFlag !== undefined) {
    if (!declaredMilestoneIds(root).has(milestoneFlag)) {
      console.error(`${opusId}: --milestone ${milestoneFlag} is not declared in milestones.yml (or the file is absent) — refused`);
      return { exitCode: 2 };
    }
    if (currentMilestone === milestoneFlag && currentValue === valueNum) {
      console.error(`${opusId}: --milestone ${milestoneFlag} --value ${valueNum} is already the mapping — nothing to amend`);
      return { exitCode: 2 };
    }
  }

  const proposedAmend: NativeRecord = {
    ...(current as NativeRecord),
    ...(titleFlag === undefined ? {} : { title: titleFlag }),
    ...(specRel === undefined ? {} : { spec: specRel }),
    ...(arcFlag === undefined ? {} : { arc: arcFlag }),
    ...(parentFlag === undefined ? {} : { parent: parentFlag }),
    ...(rulingFlag === undefined ? {} : { ui_rulings: [...currentRulings, rulingFlag] }),
    ...(roundRulings === undefined ? {} : { round_rulings: roundRulings }),
    ...(milestoneFlag === undefined ? {} : { milestone: milestoneFlag, value: valueNum }),
  };
  if (refuseModel(opusId, nativePreflight(root, manifest, opusId, proposedAmend, "check", true))) return { exitCode: 1 };

  // Land 8: `namedSella` treats a blank $BISELLIUM_SELLA as unset (an
  // explicit blank --sella was already refused above), falling back to
  // "guest" here — the fallback chain the spec calls for, with no third
  // helper. W-089 behaviour 6: an explicitly-named but undeclared id is
  // still refused before any write.
  const amendNamedResult = namedSella(sellaFlag, manifest, opusId, "amend");
  if (typeof amendNamedResult !== "string" && amendNamedResult !== undefined) {
    console.error(amendNamedResult.error);
    return { exitCode: 2 };
  }
  const amendDefault = amendNamedResult ?? defaultSella(manifest);
  if (typeof amendDefault !== "string") {
    console.error(`amend: ${amendDefault.error}`);
    return { exitCode: 2 };
  }
  const sella = amendDefault;

  // Both flags in one call append one entry per changed field, title first,
  // then spec, regardless of flag order — the record is deterministic
  // regardless of argv order.
  const fields: { field: "title" | "spec" | "arc" | "parent" | "ui_rulings" | "round_rulings" | "milestone" | "value"; value: unknown; superseded: unknown }[] = [];
  if (titleFlag !== undefined) fields.push({ field: "title", value: titleFlag, superseded: currentTitle ?? "" });
  if (specRel !== undefined) fields.push({ field: "spec", value: specRel, superseded: currentSpec ?? "" });
  if (arcFlag !== undefined) fields.push({ field: "arc", value: arcFlag, superseded: currentArc ?? "" });
  if (parentFlag !== undefined) fields.push({ field: "parent", value: parentFlag, superseded: currentParent ?? "" });
  if (rulingFlag !== undefined) fields.push({ field: "ui_rulings", value: [...currentRulings, rulingFlag], superseded: currentRulings });
  if (roundRulings !== undefined) fields.push({ field: "round_rulings", value: roundRulings, superseded: currentRoundRulings });
  // Only a changed half is an amendment: the same milestone at a new value writes `value` alone.
  if (milestoneFlag !== undefined && currentMilestone !== milestoneFlag) fields.push({ field: "milestone", value: milestoneFlag, superseded: currentMilestone ?? "" });
  if (valueNum !== undefined && currentValue !== valueNum) fields.push({ field: "value", value: valueNum, superseded: currentValue ?? "" });

  try {
    editOpusFrontMatter(opusPath, (doc) => {
      // Land 9 (finding 11 in rev 3): the preflight inspects the Document
      // node, not the parsed data — `isSeq` is false for an Alias, a
      // Scalar and a YAMLMap alike, which is what a bare `Array.isArray`
      // check on the resolved view would miss for an alias-backed sequence.
      const node = doc.getIn(["amendments"], true);
      if (node !== undefined && !isSeq(node)) {
        const kind = node === null ? "null" : (node as { constructor?: { name?: string } }).constructor?.name ?? typeof node;
        throw new AmendShapeError(`amend: ${opusId} amendments: is a ${kind}, not a sequence — refused`);
      }
      // `doc.addIn` needs the sequence to already be there; created through
      // the Document API (never string-splicing the front matter) only on
      // the first amendment.
      if (node === undefined) doc.setIn(["amendments"], doc.createNode([]));

      for (const f of fields) {
        doc.setIn([f.field], f.value);
        doc.addIn(["amendments"], { at: now.toISOString(), sella, field: f.field, reason, superseded: f.superseded });
      }
      return undefined;
    });
  } catch (e) {
    if (e instanceof AmendShapeError) {
      console.error(e.message);
      return { exitCode: 2 };
    }
    throw e;
  }

  // One workflow.item_amended per amended field (bare "field"/"reason"
  // attrs, the precedent is greenlight's bare "reason" — writes.ts:808). No
  // workflow.state_changed: nothing changed state. Not appended to the
  // Patron timeline — an architect retitling an opus is not a Patron act,
  // and the record's own amendments list is the permanent, shared home.
  for (const f of fields) {
    emitEvent(root, manifest, "workflow.item_amended", now, {
      [WF.ITEM_ID]: opusId,
      [WF.ACTOR_ROLE]: sella,
      field: f.field,
      reason,
    });
  }

  console.log(`${opusId}: amended ${fields.map((f) => f.field).join(", ")}`);
  return { exitCode: 0 };
}
