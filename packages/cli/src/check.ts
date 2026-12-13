/**
 * `bisellium check` — the validator. A convention exists only if this can
 * fail it. Decided from files alone (hermetic, offline); git-, receipt- and
 * registry-based rules land with the harness shim and the docs registry.
 *
 * Contract: checkStudio never throws. Every distinct condition has its own
 * rule id so hooks, CI and tests can match on it. "block" fails the run;
 * "advise" is reported.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, isAbsolute, join, relative, resolve, sep } from "node:path";
import { parse as parseYaml } from "yaml";
import {
  ACTUM_KINDS,
  AUTONOMY_LEVELS,
  PROBATIO_KINDS,
  PROBATIO_STATUSES,
  PROVIDER_STATUSES,
  PETITIO_STATES,
  instant,
} from "@bisellium/schema";
import { aliasTable, listMd, readFront, resolveSeat, routesProblems, sellaNameProblem, STATES, type Manifest, preCutoverInFlight, readSellaAliases, strictInstant } from "@bisellium/adapter-native";
import { admissionLimit, readBriefLimit } from "@bisellium/commands/brief-admission.js";
import { briefAdmissionProblems } from "@bisellium/commands/lifecycle.js";
import { sourceTreeHash, hookReceiptStatuses, HOOK_DEAD_RECENT_RECEIPTS } from "@bisellium/shim";
import { owedRetros } from "./retro.js";
import { checkPipeExit, checkProcess, checkSessionHandoff, citesRepoPath, LESSON_FIX_KEY, readLessonFixFrom, repoStudio } from "./rules/process.js";
import { checkLex } from "./rules/lex.js";
import { checkInstructions } from "./rules/instructions.js";
import { checkDocs } from "./rules/docs.js";
import { checkMilestones } from "./rules/milestones.js";
import { checkQueue } from "./rules/queue.js";
import { readQueue } from "./queue.js";
import { checkReceipts } from "./rules/receipts.js";
import { checkEvidence } from "./rules/evidence.js";
import { checkPaths } from "./rules/paths.js";
import { checkDesign } from "./rules/design.js";
import { checkTests } from "./rules/tests.js";
import { checkPromptTemplates } from "./rules/prompts.js";
import { checkBriefStale } from "./rules/brief-stale.js";
import { checkLadderTicket } from "./rules/ladder-ticket.js";
import { checkHookGuard } from "./rules/hook-guard.js";
import { checkGuardImports } from "./rules/guard-fence.js";
import { checkDeltaReview, checkReviewCeiling } from "./rules/delta-review.js";
import { checkHandMerge } from "./rules/hand-merge.js";
import { diagnosticLabel } from "./reporting.js";
import { conclusionProblem } from "@bisellium/commands/lifecycle.js";
import { concludedResearch, effectiveProbationes, readContainedRegularFile, readRecordedFile, reviewFailedAtCertifiedTree, titleWordsProblem, validateStudioNativeModel } from "@bisellium/commands/opus-model.js";
import type { OpusModelProblem } from "@bisellium/commands/opus-model.js";
import { DEFAULT_OPEN_LESSONS } from "@bisellium/commands/context.js";

// An id is used verbatim to build filenames (acta/<date>-<id>-daily.md, and
// every id here can end up as a path component elsewhere) — reject anything
// containing a path separator or a ".." segment before it ever reaches a
// join(), rather than relying on every downstream writer to re-derive this
// on its own. Exported so manifest.id.format and rules/paths.ts (D-008)
// share one definition rather than a copy that can drift.
export const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export type Level = "block" | "advise";
export interface Finding {
  rule: string;
  level: Level;
  where: string;
  message: string;
}
/** Seam S2 — the one rule-module signature. `root` is the OFFICINA; `repo`
 *  (the repo root, only present when `check` is invoked with `--repo`) is
 *  how a rule that must read repo-root files (CLAUDE.md, docs/, …) reaches
 *  them — it must never be inferred as the officina's parent (for
 *  examples/sample-studio that parent is examples/, not the repo root).
 *  `manifest` is the already-parsed (and shape-checked) bisellium.yml. */
export interface RuleOpts {
  now: Date;
  repo?: string;
  manifest?: unknown;
}
export interface CheckResult {
  root: string;
  now: string;
  ok: boolean;
  /** true when the directory is not a studio at all (exit 2, not 1). */
  notAStudio: boolean;
  blocks: number;
  advisories: number;
  findings: Finding[];
}

const ACTIVE = new Set(["building", "verifying", "review"]);
/** The active states in the order the verbs move an opus through them (W-129). */
const STAGE_RANK = new Map([["building", 0], ["verifying", 1], ["review", 2]]);
/** WIP = items a sella is actively working: building + verifying. Review waits on someone else. */
const WIP_STATES = new Set(["building", "verifying"]);
const TRADITIO_KEYS = ["sella", "stage", "next", "blocked_on", "at"];

// Defaults table (dossier Part II); overridable via manifest.defaults.
const DEFAULTS = {
  handoff_stale_days: 3,
  halted_stale_days: 7,
  backlog_depth: 20,
  open_asks: 3,
  ask_stale_days: 2,
  daily_stale_days: 1,
  hot_doc_chars: 8000,
  sella_stale_minutes: 30,
  model_probe_stale_days: 7,
  context_open_lessons: DEFAULT_OPEN_LESSONS,
};

type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined);
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
/** Signed elapsed days from `a` to `b`, clamped at 0 — a future `a` (relative
 *  to `b`) reads as fresh (0 days old), never as stale via an absolute value. */
const days = (a: Date, b: Date): number => Math.max(0, (b.getTime() - a.getTime()) / 86_400_000);
/** Same clamp as `days`, in minutes — receipts are checked on a minutes timescale, not days. */
const minutes = (a: Date, b: Date): number => Math.max(0, (b.getTime() - a.getTime()) / 60_000);

/** A YAML mapping from file text; the officina's fixed-name root files read it through `safeYaml`. */
function safeYamlText(raw: string): { data: Dict | undefined; error?: string } {
  try {
    const text = raw.replace(/^﻿/, "");
    const v = parseYaml(text);
    if (v === null || v === undefined) return { data: undefined, error: "empty file" };
    if (!isDict(v)) return { data: undefined, error: "top level is not a mapping" };
    return { data: v };
  } catch (e) {
    return { data: undefined, error: (e as Error).message };
  }
}

function safeYaml(path: string): { data: Dict | undefined; error?: string } {
  try {
    return safeYamlText(readFileSync(path, "utf8"));
  } catch (e) {
    return { data: undefined, error: (e as Error).message };
  }
}

function safeFront(path: string): { data?: Dict; body: string; raw: string; error?: string } {
  try {
    const fm = readFront<unknown>(path);
    if (!isDict(fm.data)) return { body: fm.body, raw: fm.raw, error: "front matter is not a mapping" };
    return { data: fm.data, body: fm.body, raw: fm.raw };
  } catch (e) {
    return { body: "", raw: "", error: (e as Error).message };
  }
}

function safeList(dir: string): string[] {
  try {
    return listMd(dir);
  } catch {
    return [];
  }
}

export interface CheckOptions {
  /** Repo to resolve the current tree hash in, for `probatio.certifies.stale`.
   *  Omitted ⇒ that rule is skipped silently (check stays hermetic/offline
   *  by default); a bad or non-git `repo` also skips it silently — a
   *  staleness check is advisory, never a reason for check itself to fail. */
  repo?: string;
}

/** The SOURCE tree hash (see @bisellium/shim's sourceTreeHash) at HEAD in
 *  `repo`, excluding `studioRoot`, `.bisellium/`, and any manifest
 *  `source_excludes` (repo-root-relative) — or undefined if git/the repo
 *  isn't available. Excluding the studio's own bookkeeping means committing
 *  an opus/ci-log write never makes a certificate stale; `source_excludes`
 *  extends that to sibling paths a studio wants ignored too (e.g. a demo
 *  studio nested in the same monorepo as the studio being checked). */
function currentTreeHash(repo: string, studioRoot: string, extraExcludes: string[] = []): string | undefined {
  try {
    const excludeDirs = [relative(repo, studioRoot).split(sep).join("/"), ".bisellium", ...extraExcludes];
    return sourceTreeHash(repo, excludeDirs) || undefined;
  } catch {
    return undefined;
  }
}

export function checkStudio(root: string, now: Date = new Date(), opts: CheckOptions = {}): CheckResult {
  const findings: Finding[] = [];
  const add = (rule: string, level: Level, where: string, message: string) =>
    findings.push({ rule, level, where, message });
  const addModelProblem = (where: string, problem: OpusModelProblem): void => {
    const level = problem.level ?? "block";
    switch (problem.rule) {
      case "opus.kind": add("opus.kind", level, where, problem.message); break;
      case "opus.title": add("opus.title", level, where, problem.message); break;
      case "opus.arc": add("opus.arc", level, where, problem.message); break;
      case "opus.parent": add("opus.parent", level, where, problem.message); break;
      case "opus.dates": add("opus.dates", level, where, problem.message); break;
      case "opus.dates.order": add("opus.dates.order", level, where, problem.message); break;
      case "opus.reference": add("opus.reference", level, where, problem.message); break;
      case "opus.ui.route": add("opus.ui.route", level, where, problem.message); break;
      case "opus.ui.design": add("opus.ui.design", level, where, problem.message); break;
      case "opus.ui.e2e": add("opus.ui.e2e", level, where, problem.message); break;
      case "opus.ui.rulings": add("opus.ui.rulings", level, where, problem.message); break;
      case "opus.records_unchanged": add("opus.records_unchanged", level, where, problem.message); break;
    }
  };
  const rel = (p: string) => (isAbsolute(p) && p.startsWith(root) ? p.slice(root.length + 1).replace(/\\/g, "/") : p);
  const done = (notAStudio = false): CheckResult => {
    const blocks = findings.filter((f) => f.level === "block").length;
    return { root, now: now.toISOString(), ok: blocks === 0, notAStudio, blocks, advisories: findings.length - blocks, findings };
  };

  // ---- manifest -----------------------------------------------------------
  const manifestPath = join(root, "bisellium.yml");
  if (!existsSync(manifestPath)) {
    add("manifest.present", "block", "bisellium.yml", "manifest missing — not a Bisellium studio");
    return done(true);
  }
  const { data: m, error: mErr } = safeYaml(manifestPath);
  if (!m) {
    add("manifest.parse", "block", "bisellium.yml", `unparseable: ${mErr}`);
    return done(true);
  }

  // shape: validated at runtime, never blind-cast
  if (num(m["bisellium"]) !== 1)
    add("manifest.version", "block", "bisellium.yml", `contract version must be 1 (got ${JSON.stringify(m["bisellium"])})`);
  if (!str(m["studio"])) add("manifest.studio", "block", "bisellium.yml", "studio name missing");
  if (!str(m["patron"])) add("manifest.patron", "advise", "bisellium.yml", 'patron role id missing (defaults to "patron")');
  const patron = str(m["patron"]) ?? "patron";
  const reviewProbatioId = str(m["review_probatio"]) ?? "review";

  // source_excludes: optional list of repo-root-relative paths additionally
  // excluded from the SOURCE tree hash (on top of the studio dir and
  // .bisellium/, always excluded) — e.g. a studio nested in a monorepo
  // alongside unrelated sibling studios/fixtures whose churn shouldn't move
  // this studio's certificates.
  const sourceExcludesRaw = m["source_excludes"];
  let sourceExcludes: string[] = [];
  if (sourceExcludesRaw !== undefined) {
    if (!Array.isArray(sourceExcludesRaw) || !sourceExcludesRaw.every((x) => typeof x === "string" && x.length > 0)) {
      add("manifest.shape", "block", "bisellium.yml#source_excludes", "source_excludes must be a list of non-empty strings");
    } else {
      sourceExcludes = sourceExcludesRaw as string[];
    }
  }
  const treeHash = opts.repo ? currentTreeHash(opts.repo, root, sourceExcludes) : undefined;

  if (m["timezone"] !== undefined) {
    if (!str(m["timezone"])) add("manifest.timezone", "block", "bisellium.yml", "timezone must be a string");
    else {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: m["timezone"] as string });
      } catch {
        add("manifest.timezone", "block", "bisellium.yml", `timezone "${m["timezone"] as string}" is not a valid IANA zone`);
      }
    }
  }

  const listOf = (key: string): Dict[] => {
    const v = m[key];
    if (v === undefined) return [];
    if (!Array.isArray(v)) {
      add("manifest.shape", "block", `bisellium.yml#${key}`, `${key} must be a list`);
      return [];
    }
    return v.filter((x, i) => {
      if (!isDict(x)) add("manifest.shape", "block", `bisellium.yml#${key}[${i}]`, "entry is not a mapping");
      return isDict(x);
    }) as Dict[];
  };
  const collegia = listOf("collegia");
  const sellae = listOf("sellae");
  const probationes = listOf("probationes");

  // W-089 behaviour 2: `retired` is a declared, typed sella key — a
  // historical seat kept declared so every record naming it stays readable
  // (S3). Same precedent as integration.push above: shape-checked here,
  // never silently cast.
  sellae.forEach((s, i) => {
    if (s["retired"] !== undefined && typeof s["retired"] !== "boolean")
      add("manifest.shape", "block", `bisellium.yml#sellae[${i}].retired`, "retired must be a boolean");
  });
  // W-704 (D-243 item 2): a row's declared routes, the one reading readManifest refuses
  for (const p of routesProblems(sellae)) add("manifest.shape", "block", `bisellium.yml#${p.slice(0, p.indexOf(" "))}`, p);

  const uniq = (key: string, rows: Dict[]) => {
    const seen = new Set<string>();
    for (const r of rows) {
      const id = str(r["id"]);
      if (!id) { add("manifest.shape", "block", `bisellium.yml#${key}`, "entry has no string id"); continue; }
      if (!ID_RE.test(id) || id.includes(".."))
        add("manifest.id.format", "block", `bisellium.yml#${key}`, `id "${id}" must be alphanumeric (., _, - allowed) with no path separators`);
      if (seen.has(id)) add("manifest.unique", "block", `bisellium.yml#${key}`, `duplicate id "${id}"`);
      seen.add(id);
    }
    return seen;
  };
  const collegiumIds = uniq("collegia", collegia);
  const sellaIds = uniq("sellae", sellae);
  uniq("probationes", probationes);
  const sellaCollegium = new Map(sellae.map((s) => [str(s["id"]) ?? "", str(s["collegium"]) ?? ""] as const));
  // W-531 (D-241): the role contract. Declaring `sella_aliases` is the switch: its table is checked (manifest.aliases)
  // and every live row keeps the name rule (sella.name). A `from` is never a declared row and a `to` always a live
  // one, so no alias chains and the table is acyclic by construction.
  const aliasesRaw = m["sella_aliases"];
  if (aliasesRaw !== undefined) {
    const at = "bisellium.yml#sella_aliases";
    // the one reading of the table (readSellaAliases): every runtime reader refuses what this reports
    const aliasRoster = { sellae: sellae.map((s) => ({ id: str(s["id"]) ?? "", retired: s["retired"] === true })), sella_aliases: aliasesRaw };
    const read = readSellaAliases(aliasRoster);
    if ("error" in read) for (const e of read.error) add("manifest.aliases", "block", at, e);
    else {
    const untilMs = read.table?.live_until === undefined ? undefined : strictInstant(read.table.live_until);
    if (untilMs !== undefined && now.getTime() >= untilMs - 14 * 86_400_000) {
      const open = preCutoverInFlight(root, aliasRoster);
      if (open.length > 0)
        add("manifest.aliases.window", "advise", `${at}.live_until`, `old ids stay live past ${read.table!.live_until!} while these pre-cutover opera are open: ${open.join(", ")}`);
    }
    }
    {
      for (const s of sellae) {
        const id = str(s["id"]);
        if (id === undefined || s["retired"] === true) continue;
        const why = sellaNameProblem(id, str(s["collegium"]) ?? "");
        if (why !== undefined) add("sella.name", "block", "bisellium.yml#sellae", why);
      }
    }
  }
  // W-089 behaviour 7: `resolveSeat`'s own minimal row shape, built off the
  // same raw `sellae` this rule module already parsed — `traditio.sella`/
  // `opus.sella` route their membership test through it (S1) rather than
  // re-implementing "split on the first dot" here. `harness` rides along
  // too (round-2 finding B3): the receipts/ enumeration below resolves an
  // instance directory's harness off this same roster.
  const seatRoster = {
    sellae: sellae.map((s) => ({ id: str(s["id"]) ?? "", retired: s["retired"] === true, collegium: str(s["collegium"]) ?? "", harness: str(s["harness"]) })),
    // W-531: a record naming an old id resolves through the alias table, so history stays blocking-clean forever.
    sella_aliases: m["sella_aliases"],
  };
  const magisterOf = new Map(collegia.map((d) => [str(d["id"]) ?? "", str(d["magister"]) ?? ""] as const));
  // W-531: an old id a record names (a petitio party, an acta author) reads as its canonical seat; config keys do not.
  const aliasOf = aliasTable(seatRoster);
  const isOldId = (v: string): boolean => sellaIds.has(aliasOf.get(v) ?? "") && !sellaIds.has(v);
  const stateIds = new Set(STATES.map((s) => s.id));

  const defaults = { ...DEFAULTS };
  if (m["defaults"] !== undefined) {
    if (!isDict(m["defaults"])) add("manifest.defaults", "block", "bisellium.yml#defaults", "defaults must be a mapping");
    else
      for (const [k, v] of Object.entries(m["defaults"])) {
        if (k === LESSON_FIX_KEY) {
          // W-700: a date, not a number; rules/process.ts reads it for lesson.unfixed
          const fix = readLessonFixFrom(v);
          if ("problem" in fix) add("manifest.defaults", "block", "bisellium.yml#defaults", fix.problem);
        } else if (!(k in DEFAULTS)) add("manifest.defaults", "advise", "bisellium.yml#defaults", `unknown default "${k}"`);
        else if (num(v) === undefined) add("manifest.defaults", "block", "bisellium.yml#defaults", `"${k}" must be a number`);
        else (defaults as Record<string, number>)[k] = v as number;
      }
  }
  const wipLimit = m["wip_limit"] === undefined ? undefined : num(m["wip_limit"]);
  if (m["wip_limit"] !== undefined && wipLimit === undefined)
    add("manifest.shape", "block", "bisellium.yml#wip_limit", "wip_limit must be a number");
  // W-127: brief admission is opt-in; a present key must be a positive integer.
  const briefLimitRead = readBriefLimit(m["brief_behaviour_limit"]);
  const briefLimit = "limit" in briefLimitRead ? briefLimitRead.limit : undefined;
  // Only what admission reads, rebuilt from the raw manifest: a missing, null or non-list `collegia` is the
  // manifest.collegia rule's finding, and here just means no design magister.
  // W-730: spec_seats and the seat rows ride along raw, as next and ready pass them, so readLegacySigner names the exception's
  // author here as there (the manifest's own rules judge their shape)
  const admissionManifest: Pick<Manifest, "patron" | "collegia"> & { spec_seats?: unknown; sellae: { id: string }[]; sella_aliases?: unknown } = {
    ...(str(m["patron"]) === undefined ? {} : { patron: str(m["patron"])! }),
    collegia: (Array.isArray(m["collegia"]) ? m["collegia"] : []).filter(isDict).map((c) => ({
      id: str(c["id"]) ?? "",
      name: str(c["name"]) ?? "",
      magister: str(c["magister"]) ?? "",
    })),
    ...(m["spec_seats"] === undefined ? {} : { spec_seats: m["spec_seats"] }),
    sellae: sellae.map((s) => ({ ...s, id: str(s["id"]) ?? "" })),
    ...(m["sella_aliases"] === undefined ? {} : { sella_aliases: m["sella_aliases"] }),
  };
  if ("error" in briefLimitRead) add("manifest.shape", "block", "bisellium.yml#brief_behaviour_limit", briefLimitRead.error);
  // W-137: the `retro` setting is validated by its one reader, `owedRetros`; a refusal is a shape block.
  if (m["retro"] !== undefined) {
    const owed = owedRetros(root);
    if ("error" in owed) add("manifest.shape", "block", "bisellium.yml#retro", owed.error);
  }
  if (wipLimit === undefined) add("wip.declared", "advise", "bisellium.yml", "no wip_limit — WIP is unbounded");

  // integration: optional (D-015) — how an opus branch reaches the trunk is
  // a setting, not a fixed flow. Absent entirely means today's only
  // behaviour (fast-forward only, no push, no PR); `bisellium merge`
  // (packages/cli/src/branch.ts) is the reader, this is only shape/type
  // validation, same pattern as source_excludes/wip_limit above.
  const INTEGRATION_STRATEGIES = ["fast_forward", "rebase", "merge_commit"];
  if (m["integration"] !== undefined) {
    const integ = m["integration"];
    if (!isDict(integ)) {
      add("manifest.shape", "block", "bisellium.yml#integration", "integration must be a mapping");
    } else {
      if (integ["strategy"] !== undefined) {
        const strat = str(integ["strategy"]);
        if (!strat || !INTEGRATION_STRATEGIES.includes(strat))
          add(
            "manifest.shape",
            "block",
            "bisellium.yml#integration.strategy",
            `strategy "${String(integ["strategy"])}" must be one of ${INTEGRATION_STRATEGIES.join(", ")}`,
          );
      }
      if (integ["push"] !== undefined && typeof integ["push"] !== "boolean")
        add("manifest.shape", "block", "bisellium.yml#integration.push", "push must be a boolean");
      if (integ["pull_after_push"] !== undefined && typeof integ["pull_after_push"] !== "boolean")
        add("manifest.shape", "block", "bisellium.yml#integration.pull_after_push", "pull_after_push must be a boolean");
      if (integ["pr"] !== undefined) {
        const pr = integ["pr"];
        if (!isDict(pr)) {
          add("manifest.shape", "block", "bisellium.yml#integration.pr", "pr must be a mapping");
        } else {
          if (pr["required"] !== undefined && typeof pr["required"] !== "boolean")
            add("manifest.shape", "block", "bisellium.yml#integration.pr.required", "required must be a boolean");
          if (pr["reviewer"] !== undefined) {
            const reviewer = str(pr["reviewer"]);
            if (!reviewer) add("manifest.shape", "block", "bisellium.yml#integration.pr.reviewer", "reviewer must be a non-empty string");
            else if (!sellaIds.has(reviewer))
              add("integration.pr.reviewer", "block", "bisellium.yml#integration.pr.reviewer", `reviewer "${reviewer}" is not a declared sella`);
          }
        }
      }
    }
  }

  if (collegia.length === 0) add("manifest.collegia", "block", "bisellium.yml", "no collegia declared");
  for (const d of collegia) {
    const id = str(d["id"]) ?? "?";
    const magister = str(d["magister"]);
    if (!magister || !sellaIds.has(magister)) add("collegium.magister", "block", `bisellium.yml#${id}`, `magister "${magister ?? ""}" is not a declared sella`);
    const fb = str(d["fallback"]);
    if (d["fallback"] !== undefined && (!fb || !sellaIds.has(fb)))
      add("collegium.fallback", "block", `bisellium.yml#${id}`, `fallback "${fb ?? ""}" is not a declared sella`);
    if (d["autonomy"] !== undefined) {
      const a = str(d["autonomy"]);
      if (!a || !(AUTONOMY_LEVELS as readonly string[]).includes(a))
        add("collegium.autonomy", "block", `bisellium.yml#${id}`, `autonomy "${a ?? ""}" invalid (must be L0–L3)`);
    }
    const lex = str(d["lex"]);
    if (!lex) { add("lex.declared", "advise", `bisellium.yml#${id}`, "collegium has no lex"); continue; }
    const lexFile = readRecordedFile(root, lex);
    const text: string | undefined = "error" in lexFile ? undefined : lexFile.bytes.toString("utf8");
    if (text === undefined) { add("lex.present", "block", lex, `lex declared for ${id} but not a readable file`); continue; }
    for (const section of ["Decides alone", "Digests", "Asks"])
      if (!text.includes(section)) add("lex.sections", "advise", lex, `no "${section}" section`);
  }
  for (const s of sellae) {
    const id = str(s["id"]) ?? "?";
    const col = str(s["collegium"]);
    if (!col || !collegiumIds.has(col)) add("sella.collegium", "block", `bisellium.yml#${id}`, `sella collegium "${col ?? ""}" not declared`);
  }

  // D-023 §2 / W-065: tiers and munera are both optional — a manifest
  // declaring neither produces no finding. `uniq` already covers id
  // presence/format/uniqueness (manifest.shape/manifest.id.format/
  // manifest.unique); `munus.tier` is the one new rule, for the shape this
  // feature adds: a tier's required model, a munus's required tier, and a
  // munus naming a tier that isn't declared.
  const tiers = listOf("tiers");
  const munera = listOf("munera");
  const tierIds = uniq("tiers", tiers);
  uniq("munera", munera);
  for (const t of tiers) {
    const id = str(t["id"]) ?? "?";
    if (!str(t["model"])) add("munus.tier", "block", `bisellium.yml#${id}`, `tier "${id}" has no model`);
  }
  for (const mu of munera) {
    const id = str(mu["id"]) ?? "?";
    const tier = str(mu["tier"]);
    if (!tier) add("munus.tier", "block", `bisellium.yml#${id}`, `munus "${id}" has no tier`);
    else if (!tierIds.has(tier)) add("munus.tier", "block", `bisellium.yml#${id}`, `munus "${id}" references undeclared tier "${tier}"`);
  }

  if (probationes.length === 0) add("manifest.probationes", "advise", "bisellium.yml", "no probationes declared — nothing can be verified");
  for (const g of probationes) {
    const k = str(g["kind"]) ?? "";
    if (!(PROBATIO_KINDS as readonly string[]).includes(k)) add("probatio.kind", "block", `bisellium.yml#${str(g["id"]) ?? "?"}`, `gate kind "${k}" invalid`);
  }
  // Seam S3 — a manifest probatio may carry `since: <ISO datetime>`. It lets
  // state.review.automated/agent and state.done.probationes skip a gate for
  // an opus that handed off before the gate existed, without backfilling
  // evidence or writing briefs for done work. A non-string or unparseable
  // `since` is a manifest shape error, not silently ignored.
  const probatioSince = new Map<string, Date>();
  for (const g of probationes) {
    const gid = str(g["id"]);
    if (!gid || g["since"] === undefined) continue;
    if (typeof g["since"] !== "string") {
      add("manifest.shape", "block", `bisellium.yml#probationes`, `probatio "${gid}" since must be a string`);
      continue;
    }
    const since = instant(g["since"]);
    if (!since) { add("manifest.shape", "block", `bisellium.yml#probationes`, `probatio "${gid}" since "${g["since"]}" is not a parseable ISO datetime`); continue; }
    probatioSince.set(gid, since);
  }
  /** A gate is exempt for this opus only when it declares `since` AND the
   *  opus's own traditio.at is known and parseable AND precedes it — a
   *  missing/unparseable traditio.at fails closed (no exemption, the gate
   *  stays demanded), never the opposite. */
  const gateExempt = (gid: string, traditioAt: Date | undefined): boolean => {
    const since = probatioSince.get(gid);
    if (!since || !traditioAt) return false;
    return since.getTime() > traditioAt.getTime();
  };

  const checkLink = (rule: string, where: string, href: string, what: string) => {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(href)) return; // external URLs are not verified offline
    let ok = false;
    try { ok = existsSync(join(root, href)); } catch { ok = false; }
    if (!ok) add(rule, "block", where, `${what} "${href}" not found under studio (dead link)`);
  };

  // ---- opera ---------------------------------------------------------------
  const backlogByCollegium = new Map<string, number>();
  let wip = 0;
  const itemIds = new Set<string>();

  const checkTraditio = (where: string, h: unknown, state: string, required: boolean) => {
    if (h === undefined) { if (required) add("traditio.present", "block", where, `active item (${state}) has no handoff`); return; }
    if (!isDict(h)) { add("traditio.shape", "block", where, "handoff is not a mapping"); return; }
    for (const k of TRADITIO_KEYS) if (str(h[k]) === undefined && !(k === "at" && h[k] instanceof Date))
      add("traditio.keys", "block", where, `handoff missing or non-string "${k}"`);
    const sella = str(h["sella"]);
    if (sella && !resolveSeat(seatRoster, sella)) add("traditio.sella", "block", where, `handoff sella "${sella}" not declared`);
    const stage = str(h["stage"]);
    // W-129: the verbs move the state forward past the stage the handoff was written at, so a stage that trails the
    // state (rank at most the state's, within building < verifying < review) is honest; a stage ahead of it, a stage
    // against a non-active state and any unknown stage still advise.
    const stageRank = STAGE_RANK.get(stage ?? "");
    const stateRank = STAGE_RANK.get(state);
    if (stage && stage !== state && !(stageRank !== undefined && stateRank !== undefined && stageRank <= stateRank))
      add("traditio.stage", "advise", where, `handoff stage "${stage}" ≠ state "${state}"`);
    if (h["at"] !== undefined) {
      const at = instant(h["at"]);
      if (!at) add("traditio.at", "block", where, "handoff.at must be an ISO date");
      else if (ACTIVE.has(state) && days(at, now) > defaults.handoff_stale_days)
        add("traditio.stale", "advise", where, `handoff is ${days(at, now).toFixed(1)} days old`);
    }
  };

  for (const p of safeList(join(root, "opera"))) {
    const where = rel(p);
    // Do not let the legacy front-matter reader follow an opus symlink;
    // the model pass below emits opus.reference for the unsafe entry.
    if ("error" in readContainedRegularFile(root, where, "opera")) continue;
    const fm = safeFront(p);
    if (!fm.data) { add("opus.parse", "block", where, fm.error ?? "unreadable"); continue; }
    const d = fm.data;
    if (fm.raw.length > defaults.hot_doc_chars)
      add("cap.hot_doc", "advise", where, `${fm.raw.length} chars exceeds hot-tier cap ${defaults.hot_doc_chars}`);

    for (const k of ["id", "title", "kind", "collegium", "state"]) {
      if (d[k] === undefined) add("opus.keys", "block", where, `missing required key "${k}"`);
      else if (!str(d[k])) add("opus.keys.type", "block", where, `"${k}" must be a non-empty string`);
    }
    const id = str(d["id"]);
    if (id) {
      if (id !== basename(p, ".md")) add("opus.id.filename", "block", where, `id "${id}" does not match filename`);
      if (itemIds.has(id)) add("opus.id.duplicate", "block", where, `duplicate id "${id}"`);
      itemIds.add(id);
    }
    const state = str(d["state"]) ?? "";
    if (state && !stateIds.has(state)) add("opus.state", "block", where, `unknown state "${state}"`);
    // Used by the `since:` exemption below — read directly off the raw
    // traditio value (not through checkTraditio, which runs later and only
    // adds findings) so a missing/unparseable traditio.at can fail closed.
    const traditioAt = isDict(d["traditio"]) ? instant((d["traditio"] as Dict)["at"]) : undefined;
    const collegium = str(d["collegium"]);
    if (collegium && !collegiumIds.has(collegium)) add("opus.collegium", "block", where, `collegium "${collegium}" not declared`);
    const sellaId = str(d["sella"]);
    if (d["sella"] !== undefined) {
      const resolvedOpusSella = sellaId ? resolveSeat(seatRoster, sellaId) : undefined;
      if (!sellaId || !resolvedOpusSella) add("opus.sella", "block", where, `sella "${sellaId ?? ""}" is not a declared sella`);
      else if (collegium && resolvedOpusSella.seat.collegium !== collegium)
        add("opus.sella.collegium", "advise", where, `sella "${sellaId}" belongs to ${resolvedOpusSella.seat.collegium}, item is ${collegium}`);
    }
    if (d["tokens"] !== undefined && num(d["tokens"]) === undefined) add("opus.tokens", "advise", where, "tokens is not a number");

    // W-096: UI has one reserved effective automated gate without mutating
    // the manifest.  Every gate calculation below uses this per-opus view.
    const effective = effectiveProbationes(d["kind"], probationes as {
      id: string;
      name: string;
      kind: string;
      command?: string;
      since?: unknown;
    }[]);
    const itemProbatioIds = new Set(effective.probationes.map((gate) => gate.id));
    const itemProbatioKind = new Map(effective.probationes.map((gate) => [gate.id, gate.kind] as const));
    const itemAutomated = effective.probationes.filter((gate) => gate.kind === "automated").map((gate) => gate.id);
    const itemAgentGates = effective.probationes.filter((gate) => gate.kind === "agent").map((gate) => gate.id);
    const itemHumanGates = effective.probationes.filter((gate) => gate.kind === "human").map((gate) => gate.id);

    // gates
    const g = d["probationes"];
    const status = new Map<string, string>();
    const certifies = new Map<string, string>();
    if (g !== undefined && !isDict(g)) add("probatio.shape", "block", where, "gates must be a mapping");
    for (const [gid, gv] of Object.entries(isDict(g) ? g : {})) {
      if (!itemProbatioIds.has(gid)) { add("probatio.declared", "block", where, `gate "${gid}" not in manifest or the opus's effective gate set`); continue; }
      if (!isDict(gv)) { add("probatio.shape", "block", where, `gate "${gid}" is not a mapping`); continue; }
      const gs = str(gv["status"]) ?? "";
      if (!(PROBATIO_STATUSES as readonly string[]).includes(gs)) { add("probatio.status", "block", where, `gate "${gid}" status "${gs}" invalid`); continue; }
      status.set(gid, gs);
      const ev = gv["evidence"];
      if (gs === "passed" || gs === "failed") {
        if (!str(ev)) add("probatio.evidence", "block", where, `gate "${gid}" is ${gs} without evidence`);
        else {
          checkLink("link.dead", where, ev as string, `gate "${gid}" evidence`);
          const c = gv["certifies"];
          if (c === undefined) add("probatio.certifies", "advise", where, `gate "${gid}" evidence has no identity (certifies)`);
          else if (!str(c)) add("probatio.certifies.type", "block", where, `gate "${gid}" certifies must be a quoted string`);
          else {
            certifies.set(gid, c as string);
            const cs = c as string;
            // Certificate staleness/dirtiness/corroboration is a property of
            // ACTIVE opera only (building/verifying/review) — a done or
            // halted item's certificate is history: the work it attests to
            // already happened, and re-flagging it every time the tree
            // moves on would just be noise a done item can't act on anyway.
            if (ACTIVE.has(state)) {
              if (treeHash && itemProbatioKind.get(gid) === "automated" && cs.startsWith("tree:") && cs !== `tree:${treeHash}`)
                add("probatio.certifies.stale", "advise", where, `gate "${gid}" certifies ${cs}, current tree is tree:${treeHash}`);
              if (cs.startsWith("dirty:"))
                add("probatio.certifies.dirty", "advise", where, `gate "${gid}" certifies a dirty working tree (${cs}) — not what "--repo" resolves as committed`);
              // probatio.evidence.tree: an automated gate's log is supposed to
              // record the tree/dirty hash it certifies in its own header
              // (packages/pipeline writes it) — if the log doesn't mention it,
              // the certificate can't be corroborated from the evidence alone.
              const hashMatch = itemProbatioKind.get(gid) === "automated" ? /^(?:tree|dirty):(.+)$/.exec(cs) : null;
              if (hashMatch) {
                const hash = hashMatch[1]!;
                const logFile = readRecordedFile(root, ev as string);
                const logText: string | undefined = "error" in logFile ? undefined : logFile.bytes.toString("utf8");
                if (logText !== undefined && !logText.includes(hash))
                  add("probatio.evidence.tree", "advise", where, `gate "${gid}" evidence log does not mention the tree hash it certifies (${hash})`);
              }
            }
          }
        }
      }
      if (gs === "waived") {
        if (itemProbatioKind.get(gid) === "automated") add("probatio.waived.automated", "block", where, `automated gate "${gid}" cannot be waived`);
        if (itemProbatioKind.get(gid) === "agent") add("probatio.waived.agent", "block", where, `agent gate "${gid}" cannot be waived`);
        if (!str(gv["reason"])) add("probatio.waived.reason", "block", where, `gate "${gid}" waived without a reason`);
      }
    }
    // Seam S3: a gate exempt via `since` for this opus is dropped from the
    // "not passed" set entirely — it is not demanded, so it can't block.
    const notPassed = (ids: string[]) =>
      ids.filter((x) => status.get(x) !== "passed" && status.get(x) !== "waived" && !gateExempt(x, traditioAt));

    // state vs evidence: the asserted state must be supportable
    if (state === "review") {
      const a = notPassed(itemAutomated);
      if (a.length) add("state.review.automated", "block", where, `state "review" but automated gates not passed: ${a.join(", ")}`);
      const q = notPassed(itemAgentGates.filter((x) => x !== reviewProbatioId));
      if (q.length) add("state.review.agent", "block", where, `state "review" but agent gates not passed: ${q.join(", ")}`);
      if (status.get(reviewProbatioId) === "failed" && reviewFailedAtCertifiedTree(root, d, { reviewId: reviewProbatioId, automatedIds: itemAutomated }))
        add("state.review.failed", "block", where, `state "review" with a failed review — item belongs back in building`);
    }
    // W-525: a research record closed by `conclude` took no build ladder, so no gate is asked; its report and ruling are, here
    if (concludedResearch(d)) {
      const problem = conclusionProblem(root, admissionManifest, basename(p, ".md"), d);
      if (problem) add("research.report", "block", where, problem);
    } else if (state === "done") {
      const missing = [
        ...notPassed(itemAutomated),
        ...notPassed(itemAgentGates),
        ...itemHumanGates.filter((x) => status.has(x) && !["passed", "waived"].includes(status.get(x)!) && !gateExempt(x, traditioAt)),
      ];
      if (missing.length) add("state.done.probationes", "block", where, `state "done" but gates not passed: ${missing.join(", ")}`);
    }
    if (state === "verifying" && !itemAutomated.some((x) => status.has(x)))
      add("state.verifying.none", "advise", where, `state "verifying" with no automated gate recorded`);

    // Seam S4 — state.building.spec fires ONLY when the manifest declares a
    // probatio with id "spec" (so the six bad-* fixtures, which declare no
    // such probatio, are untouched). Active states only: done/halted are
    // history, never gated retroactively.
    if (itemProbatioIds.has("spec") && ACTIVE.has(state)) {
      const specPath = str(d["spec"]);
      if (!specPath || status.get("spec") !== "passed")
        add("state.building.spec", "block", where, `active opus needs a spec: key and a passed "spec" gate`);

      // W-062 land 1/12: an active opus's spec: pointer and its passed
      // gate's evidence must name the same document — otherwise `amend
      // --spec` (or any hand edit, land 1's actual target) can re-point a
      // building opus at a shorter brief and erase an opus.red_evidence
      // finding while the old passed gate — certifying a document the opus
      // is no longer built against — survives untouched. Same rule id as
      // above (one clause of "an active opus's spec is real and
      // certified"), a second message. Purely lexical (`resolve()` only,
      // never realpathSync/existsSync) — this is a blocking rule that runs
      // on every check, and a filesystem call inside it is the
      // false-positive risk that stops every cascade (a symlinked pointer
      // is instead refused outright by amend itself, see lifecycle.ts).
      const specGate = isDict(g) ? g["spec"] : undefined;
      const specEvidence = isDict(specGate) ? str(specGate["evidence"]) : undefined;
      if (specPath && specEvidence && resolve(root, specPath) !== resolve(root, specEvidence))
        add("state.building.spec", "block", where, `spec "${specPath}" disagrees with its passed gate's evidence "${specEvidence}"`);
    }

    // probatio.certifies.mismatch: ACTIVE opera only, same reasoning as the
    // stale/dirty/evidence.tree gate above — a done/halted item's gates
    // certifying different trees is history, not something to keep flagging.
    if (ACTIVE.has(state)) {
      const ids = new Set(certifies.values());
      if (ids.size > 1) add("probatio.certifies.mismatch", "advise", where, `gates certify different trees: ${[...ids].join(", ")}`);
    }

    // W-127: an active opus's brief must pass the same admission `ready` applies (done briefs are never re-read).
    // A brief it cannot read (no spec, or an unreadable one) is outside admission's domain, so it blocks (W-161).
    // W-264: with no limit declared, a named spec is still read (an unreadable one blocks, as it may be light), and only a
    // light brief is admitted, with no count; a missing spec: is not asked for. A malformed limit is manifest.shape's alone.
    const specRel = str(d["spec"]);
    if ("limit" in briefLimitRead && ACTIVE.has(state) && (briefLimit !== undefined || specRel)) {
      const brief = specRel ? readContainedRegularFile(root, specRel, "briefs") : undefined;
      if (!specRel || brief === undefined) add("brief.admission", "block", where, "active opus names no spec: brief");
      else if ("error" in brief) add("brief.admission", "block", where, `${specRel} unreadable: ${brief.error}`);
      else {
        const text = brief.bytes.toString("utf8");
        const limit = admissionLimit(briefLimit, text);
        if (limit !== undefined)
          for (const problem of briefAdmissionProblems(root, admissionManifest, id ?? basename(p, ".md"), text, limit))
            add("brief.admission", "block", where, `${specRel} ${problem}`);
      }
    }

    checkTraditio(where, d["traditio"], state, ACTIVE.has(state));

    // W-472: writers refuse a title over the word cap; a record filed before it is advised until it is done (a done
    // record's title is history), never blocked
    const longTitle = state === "done" ? undefined : titleWordsProblem(d["title"]);
    if (longTitle) add("opus.title.words", "advise", where, `${longTitle} (W-472): shorten it with bisellium amend --title`);

    if (state === "halted") {
      for (const k of ["reason", "resume_when"]) if (!str(d[k])) add("halted.exit", "block", where, `halted item missing "${k}"`);
      const at = instant(d["halted_at"]) ?? (isDict(d["traditio"]) ? instant((d["traditio"] as Dict)["at"]) : undefined);
      if (!at) add("halted.at", "block", where, "halted item has no halted_at (age cannot be tracked)");
      else if (days(at, now) > defaults.halted_stale_days) add("halted.stale", "advise", where, `halted for ${days(at, now).toFixed(0)} days`);
    }
    if (WIP_STATES.has(state)) wip++;
    if (state === "backlog" && collegium) backlogByCollegium.set(collegium, (backlogByCollegium.get(collegium) ?? 0) + 1);
  }
  if (wipLimit !== undefined && wip > wipLimit) add("wip.cap", "block", "opera/", `${wip} items in progress, WIP cap is ${wipLimit}`);
  for (const [collegium, n] of backlogByCollegium)
    if (n > defaults.backlog_depth) add("backlog.depth", "advise", `opera/#${collegium}`, `${n} backlog items (cap ${defaults.backlog_depth})`);

  // W-096 native model: disk-level validation is deliberately separate
  // from writer validation so hand edits cannot bypass it.
  for (const { where, problem } of validateStudioNativeModel(
    root,
    m as unknown as Pick<import("@bisellium/adapter-native").Manifest, "collegia" | "sellae" | "probationes">,
  ))
    addModelProblem(where, problem);

  // ---- petitiones -----------------------------------------------------------
  const openByCollegium = new Map<string, number>();
  const petitioIds = new Set<string>();
  for (const p of safeList(join(root, "petitiones"))) {
    const where = rel(p);
    const fm = safeFront(p);
    if (!fm.data) { add("petitio.parse", "block", where, fm.error ?? "unreadable"); continue; }
    const d = fm.data;
    for (const k of ["id", "from", "to", "state"]) {
      if (d[k] === undefined) add("petitio.keys", "block", where, `missing "${k}"`);
      else if (!str(d[k])) add("petitio.keys.type", "block", where, `"${k}" must be a non-empty string`);
    }
    const id = str(d["id"]);
    if (id) {
      if (id !== basename(p, ".md")) add("petitio.id.filename", "block", where, `id "${id}" does not match filename`);
      if (petitioIds.has(id)) add("petitio.id.duplicate", "block", where, `duplicate id "${id}"`);
      petitioIds.add(id);
    }
    const s = str(d["state"]) ?? "";
    if (!(PETITIO_STATES as readonly string[]).includes(s)) add("petitio.state", "block", where, `state "${s}" invalid`);
    // W-076: `subject:` is required for new petitiones (enforced by the CLI
    // writer once W-038 lands, not here — nothing writes a petitio today).
    // Present-and-invalid (blank, whitespace-only, or a non-string — YAML
    // hands you a number, a date, a list) blocks and is never rescued by
    // the legacy derivation; absent is advisory, so the twelve pre-existing
    // petitiones are visible without being blocking debt. petitio.opened's
    // exact two-level shape (:625/:628 above) — no new pattern.
    if (d["subject"] !== undefined) {
      const subj = d["subject"];
      if (typeof subj !== "string" || subj.trim().length === 0) add("petitio.subject", "block", where, "subject must be a non-blank string");
    } else add("petitio.subject", "advise", where, "no subject (falls back to the derived legacy subject)");
    const from = str(d["from"]);
    const to = str(d["to"]);
    for (const [k, v] of [["from", from], ["to", to]] as const)
      if (v && v !== patron && !sellaIds.has(v) && !isOldId(v)) add("petitio.party", "block", where, `${k} "${v}" is neither a sella nor the patron`);
    if (s === "needs_you" && to && to !== patron) add("petitio.direction", "block", where, `needs_you must be addressed to the patron (to: ${to})`);
    if (s === "awaiting_reply" && from && from !== patron) add("petitio.direction", "block", where, `awaiting_reply means the patron asked (from: ${from})`);
    if (d["opus"] !== undefined) {
      const w = str(d["opus"]);
      if (!w || !itemIds.has(w)) add("petitio.opus", "block", where, `opus "${w ?? ""}" does not exist`);
    }
    if (s !== "resolved") {
      const collegium = from ? sellaCollegium.get(from) ?? sellaCollegium.get(aliasOf.get(from) ?? "") : undefined;
      if (collegium) openByCollegium.set(collegium, (openByCollegium.get(collegium) ?? 0) + 1);
      if (d["opened"] !== undefined) {
        const opened = instant(d["opened"]);
        if (!opened) add("petitio.opened", "block", where, "opened must be an ISO date");
        else if (s === "needs_you" && days(opened, now) > defaults.ask_stale_days)
          add("petitio.age", "advise", where, `needs you for ${days(opened, now).toFixed(1)} days`);
      } else add("petitio.opened", "advise", where, "no opened date (age cannot be tracked)");
    }
  }
  for (const [collegium, n] of openByCollegium)
    if (n > defaults.open_asks) add("petitio.cap", "advise", `petitiones/#${collegium}`, `${n} open asks from ${collegium} (cap ${defaults.open_asks})`);

  // ---- acta -----------------------------------------------------------------
  const latestDaily = new Map<string, Date>();
  for (const p of safeList(join(root, "acta"))) {
    const where = rel(p);
    const fm = safeFront(p);
    if (!fm.data) { add("acta.parse", "block", where, fm.error ?? "unreadable"); continue; }
    const d = fm.data;
    for (const k of ["author", "kind", "title", "at"]) if (d[k] === undefined) add("acta.keys", "block", where, `missing "${k}"`);
    const a = str(d["author"]);
    if (d["author"] !== undefined && (!a || (!sellaIds.has(a) && !isOldId(a) && a !== patron))) add("acta.author", "block", where, `author "${a ?? ""}" not a sella`);
    const k = str(d["kind"]) ?? "";
    if (!(ACTUM_KINDS as readonly string[]).includes(k)) add("acta.kind", "block", where, `kind "${k}" invalid`);
    const at = instant(d["at"]);
    if (d["at"] !== undefined && !at) add("acta.at", "block", where, "at must be an ISO date");
    if (at && k === "daily" && a) {
      const prev = latestDaily.get(a);
      if (!prev || at > prev) latestDaily.set(a, at);
    }
    const ev = d["evidence"];
    if (ev !== undefined) {
      if (!Array.isArray(ev)) add("acta.evidence", "block", where, "evidence must be a list");
      else for (const e of ev) {
        const href = isDict(e) ? str(e["href"]) : undefined;
        if (!href) add("acta.evidence", "block", where, "evidence entry has no href");
        else checkLink("link.dead", where, href, "digest evidence");
      }
    }
  }
  for (const [collegium, magister] of magisterOf) {
    const last = latestDaily.get(magister);
    if (!last) add("acta.daily", "advise", `acta/#${collegium}`, `magister "${magister}" has no daily acta`);
    else if (days(last, now) > defaults.daily_stale_days) add("acta.daily", "advise", `acta/#${collegium}`, `magister "${magister}" last daily ${days(last, now).toFixed(1)} days ago`);
  }

  // ---- receipts (bisellium run; W-008) -------------------------------------
  // One JSON file per run session at receipts/<sella>/<sessionId>.json,
  // written by @bisellium/shim. Not markdown, not front-matter — read raw.
  const receiptsDir = join(root, "receipts");
  let receiptSellaDirs: string[] = [];
  try { receiptSellaDirs = existsSync(receiptsDir) ? readdirSync(receiptsDir) : []; } catch { receiptSellaDirs = []; }
  const latestOpenBySella = new Map<string, { startedAt: Date; endedAt?: Date }>();
  for (const sellaDirName of receiptSellaDirs) {
    const sellaDirPath = join(receiptsDir, sellaDirName);
    let isDir = false;
    try { isDir = statSync(sellaDirPath).isDirectory(); } catch { isDir = false; }
    if (!isDir) continue;
    let files: string[] = [];
    try { files = readdirSync(sellaDirPath).filter((f) => f.endsWith(".json")); } catch { files = []; }
    for (const f of files) {
      const p = join(sellaDirPath, f);
      const where = rel(p);
      const receiptFile = readContainedRegularFile(root, `receipts/${sellaDirName}/${f}`, "receipts");
      if ("error" in receiptFile) { add("receipt.shape", "block", where, "unreadable"); continue; }
      const raw = receiptFile.bytes.toString("utf8");
      let data: unknown;
      try { data = JSON.parse(raw); } catch { add("receipt.shape", "block", where, "not valid JSON"); continue; }
      if (!isDict(data) || !str(data["sella"]) || !str(data["startedAt"])) {
        add("receipt.shape", "block", where, "receipt missing sella/startedAt");
        continue;
      }
      const sellaId = str(data["sella"])!;
      const startedAt = instant(data["startedAt"]);
      if (!startedAt) continue; // shape passed (non-empty string) but not a real date — nothing to age
      const endedAt = data["endedAt"] !== undefined ? instant(data["endedAt"]) : undefined;
      const prev = latestOpenBySella.get(sellaId);
      if (!prev || startedAt > prev.startedAt) latestOpenBySella.set(sellaId, { startedAt, endedAt });
    }
  }
  for (const [sellaId, rec] of latestOpenBySella) {
    if (rec.endedAt) continue;
    const mins = minutes(rec.startedAt, now);
    if (mins > defaults.sella_stale_minutes)
      add("sella.stale", "advise", `receipts/${sellaId}`, `sella "${sellaId}" has been running ${mins.toFixed(0)} min with no receipt end`);
  }

  // ---- hooks: harness-native receipt liveness (W-015) ----------------------
  // A sella's effective harness defaults to "claude-code" (adapter-native's
  // Manifest.sellae[].harness comment) — advisory only, same shared logic
  // `bisellium hooks check` reports: this can't tell "hooks never wired"
  // apart from "no session run yet today". Gated on receipts/ existing at
  // all: a freshly `init`ed studio has never run anything through ANY
  // harness (run/talk/tick/hooks) yet, so nothing to call dead versus alive
  // — the moment the studio has run something (receipts/ exists), a sella
  // still missing a hook receipt among its recent history is worth a nudge.
  for (const s of existsSync(join(root, "receipts"))
    ? hookReceiptStatuses(
        root,
        sellae.map((row) => ({ id: str(row["id"]) ?? "", harness: str(row["harness"]) })).filter((row) => row.id),
        // Round-2 finding B3: the same resolved-mapping seam `hooks check`
        // uses (S1's escape clause — the grammar stays here, the shim only
        // sees the result) so the two surfaces can never disagree on what a
        // receipts/ directory name means.
        (dirName) => {
          const resolved = resolveSeat(seatRoster, dirName);
          return resolved ? { harness: resolved.seat.harness } : undefined;
        },
      )
    : []) {
    const label = diagnosticLabel(s.sella);
    if (s.unknown) {
      add("hook.unknown", "advise", `receipts/${label}`, `receipts/${label} does not resolve to any declared seat (template, retired tombstone, or instance) — no hook wiring can be inferred for it`);
      continue;
    }
    if (s.dead)
      add(
        "hook.dead",
        "advise",
        `receipts/${label}`,
        `sella "${label}" (harness ${s.harness}) has no hook receipt in its last ${HOOK_DEAD_RECENT_RECEIPTS} session(s) — .claude/settings.json hooks may not be wired`,
      );
  }

  // ---- aerarium: allowances only -------------------------------------------
  const aerariumDir = join(root, "aerarium");
  let aerariumFiles: string[] = [];
  try { aerariumFiles = existsSync(aerariumDir) ? readdirSync(aerariumDir).filter((f) => f.endsWith(".yml")).sort() : []; } catch { aerariumFiles = []; }
  if (aerariumFiles.length === 0) add("aerarium.present", "advise", "aerarium/", "no aerarium — postures will be unknown");
  for (const f of aerariumFiles) {
    const where = `aerarium/${f}`;
    const aerariumFile = readContainedRegularFile(root, `aerarium/${f}`, "aerarium");
    const { data: b, error } = "error" in aerariumFile ? { data: undefined, error: aerariumFile.error } : safeYamlText(aerariumFile.bytes.toString("utf8"));
    if (!b) { add("aerarium.parse", "block", where, error ?? "unreadable"); continue; }
    const period = str(b["period"]) ?? (num(b["period"]) !== undefined ? String(b["period"]) : undefined);
    if (!period) add("aerarium.period", "block", where, "period missing");
    else if (period !== basename(f, ".yml")) add("aerarium.period.filename", "advise", where, `period "${period}" ≠ filename`);
    const cs = b["collegia"];
    if (!isDict(cs)) { add("aerarium.shape", "block", where, "collegia must be a mapping"); continue; }
    for (const [collegium, v] of Object.entries(cs)) {
      if (!collegiumIds.has(collegium)) add("aerarium.collegium", "block", where, `collegium "${collegium}" not declared`);
      if (!isDict(v)) { add("aerarium.shape", "block", where, `${collegium}: entry must be a mapping`); continue; }
      if (Object.keys(v).some((k) => k.startsWith("burn")))
        add("aerarium.mirror", "block", where, `${collegium}: burn is derived, never written (derive, never mirror)`);
      if (num(v["stipendium_tokens"]) === undefined && num(v["stipendium_hours"]) === undefined)
        add("aerarium.stipendium", "advise", where, `${collegium}: no allowance set (posture will be unknown)`);
    }
    for (const collegium of collegiumIds) if (!(collegium in cs)) add("aerarium.missing", "advise", where, `collegium "${collegium}" has no allowance this period`);
  }

  // ---- usage --------------------------------------------------------------
  const usagePath = join(root, "usage.yml");
  if (existsSync(usagePath)) {
    const { data: u, error } = safeYaml(usagePath);
    if (!u) add("usage.parse", "block", "usage.yml", error ?? "unreadable");
    else {
      const ps = u["providers"];
      if (!Array.isArray(ps)) add("usage.shape", "block", "usage.yml", "providers must be a list");
      else for (const p of ps) {
        if (!isDict(p)) { add("usage.shape", "block", "usage.yml", "provider entry is not a mapping"); continue; }
        const pid = str(p["id"]) ?? "?";
        const s = str(p["status"]);
        if (s && !(PROVIDER_STATUSES as readonly string[]).includes(s)) add("usage.status", "block", "usage.yml", `provider ${pid} status "${s}" invalid`);
        const pct = num(p["usage_pct"]);
        if (p["usage_pct"] !== undefined && (pct === undefined || pct < 0 || pct > 100)) add("usage.pct", "block", "usage.yml", `provider ${pid} usage_pct must be 0–100`);
      }
    }
  }

  // ---- stray files in convention dirs -------------------------------------
  for (const dir of ["opera", "petitiones", "acta"]) {
    const full = join(root, dir);
    try {
      if (!existsSync(full)) continue;
      for (const f of readdirSync(full))
        if (f !== ".gitkeep" && !f.endsWith(".md") && statSync(join(full, f)).isFile())
          add("stray.file", "advise", `${dir}/${f}`, "not a markdown file; ignored by every reader");
    } catch { /* unreadable dir: nothing to report beyond what listMd found */ }
  }

  // ---- --repo's valid domain (W-555: repo.studio) -----------------------------
  // a Git repository holding the officina, as lesson.evidence's tracked half and queue.lanes read it; judged once, and
  // only when one of them has input (leads' meet 3135): a queue.yml that is not absent, or a lesson citing a non-URL path.
  // A refusal is one block, before any rule module runs, and checkQueue (queue.lanes) gets no --repo. lesson.evidence's
  // tracked half reads the same judge (rules/process.ts). Every other --repo reader keeps it as a source repository.
  const readsRepo = (): boolean => readQueue(root).kind !== "absent" || citesRepoPath(root);
  const repoAt = opts.repo === undefined || !readsRepo() ? undefined : repoStudio(root, opts.repo);
  if (repoAt !== undefined && "why" in repoAt) add("repo.studio", "block", "--repo", `--repo ${opts.repo} is not a Git repository holding this officina: ${repoAt.why}; lesson.evidence's tracked half and queue.lanes are not judged (pass the repository the officina is in)`);

  // ---- rule modules (Seam S2) -----------------------------------------------
  const ruleOpts: RuleOpts = { now, repo: opts.repo, manifest: m };
  findings.push(...checkProcess(root, ruleOpts));
  findings.push(...checkLex(root, ruleOpts));
  findings.push(...checkInstructions(root, ruleOpts));
  findings.push(...checkDocs(root, ruleOpts));
  findings.push(...checkEvidence(root, ruleOpts));
  findings.push(...checkPaths(root, ruleOpts));
  findings.push(...checkDesign(root, ruleOpts));
  findings.push(...checkTests(root, ruleOpts));
  findings.push(...checkMilestones(root, ruleOpts));
  findings.push(...checkQueue(root, repoAt !== undefined && "why" in repoAt ? { ...ruleOpts, repo: undefined } : ruleOpts));
  findings.push(...checkReceipts(root, ruleOpts));
  findings.push(...checkSessionHandoff(root, ruleOpts));
  findings.push(...checkPipeExit(root, ruleOpts));
  findings.push(...checkPromptTemplates(root, ruleOpts));
  findings.push(...checkBriefStale(root, ruleOpts));
  findings.push(...checkLadderTicket(root, ruleOpts));
  findings.push(...checkHookGuard(root, ruleOpts));
  findings.push(...checkGuardImports(root, ruleOpts));
  findings.push(...checkDeltaReview(root, ruleOpts));
  findings.push(...checkReviewCeiling(root, ruleOpts));
  findings.push(...checkHandMerge(root, ruleOpts));

  return done();
}

export function formatReport(r: CheckResult, level?: Level): string {
  const lines: string[] = [`check ${r.root}  (now ${r.now})`];
  for (const lv of ["block", "advise"] as const) {
    if (level && lv !== level) continue;
    const fs = r.findings.filter((f) => f.level === lv);
    if (!fs.length) continue;
    lines.push(lv === "block" ? `\nBLOCKING (${fs.length})` : `\nadvisories (${fs.length})`);
    for (const f of fs) lines.push(`  ${f.rule.padEnd(26)} ${f.where.padEnd(30)} ${f.message}`);
  }
  lines.push(`\n${r.ok ? "PASS" : "FAIL"} — ${r.blocks} blocking, ${r.advisories} advisory`);
  return lines.join("\n");
}
