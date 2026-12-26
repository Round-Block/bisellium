/**
 * packages/cli/src/rules/process.ts — W-018 (2/4): decisions and lessons as
 * data. `decisions/D-nnn.md` and `lessons/L-nnn.md` are markdown with front
 * matter, same discipline as `opera/` and `petitiones/`. Contract for both
 * shapes lives in docs/ADOPTION.md.
 *
 * Seam S2: `checkProcess(root, opts)` never throws and returns `[]` for a
 * directory that isn't a Bisellium officina at all (no `bisellium.yml`) —
 * `root` is always the OFFICINA, never the repo root.
 */
import { execSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, realpathSync } from "node:fs";
import { basename, isAbsolute, join, relative, resolve, sep } from "node:path";
import { listMd, parseFrontMatter, readFront, STATES } from "@bisellium/adapter-native";
import { unlandedRecords } from "@bisellium/commands/ci.js";
import { lessonDisposition } from "@bisellium/commands/lessons.js";
import { haltRowsProblem, readContainedRegularFile } from "@bisellium/commands/opus-model.js";
import { instant } from "@bisellium/schema";
import { parse as parseYaml } from "yaml";
import type { Finding, Level, RuleOpts } from "../check.js";
import { DAILY_TRACKER, dailyProposalsOwed, dailyRetroOwed, owedRetros } from "../retro.js";
import { RULE_IDS } from "./ids.js";

type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined);

// W-120: `killed_by` may only point into these officina directories.
const KILL_RECORD_DIRS = ["acta", "ci", "decisions", "lessons", "opera", "petitiones"];

const PROVENANCE = ["stated", "observed", "inferred", "suggested"] as const;

type AddressedKind = "opus" | "rule" | "decision";

/** W-700: the switch under `defaults` in bisellium.yml from whose UTC day on a lesson with no fix blocks. */
export const LESSON_FIX_KEY = "lesson_fix_required_from";
/** W-700: the switch's day, a real `YYYY-MM-DD` string, as its UTC midnight; `absent` or a `problem` otherwise. */
export function readLessonFixFrom(v: unknown): { from: Date } | { absent: true } | { problem: string } {
  if (v === undefined) return { absent: true };
  const d = typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? instant(`${v}T00:00:00Z`) : undefined;
  if (d === undefined || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) return { problem: `"${LESSON_FIX_KEY}" must be a date YYYY-MM-DD (got ${JSON.stringify(v)})` };
  return { from: d };
}

function safeFront(path: string): Dict | undefined {
  try {
    const fm = readFront<unknown>(path);
    return isDict(fm.data) ? fm.data : undefined;
  } catch {
    return undefined;
  }
}

function safeList(dir: string): string[] {
  try {
    return listMd(dir);
  } catch {
    return [];
  }
}

const isExternal = (href: string): boolean => /^[a-z][a-z0-9+.-]*:\/\//i.test(href);

/**
 * W-555 (Sol spec round 2, finding 1): `--repo`'s valid domain. It is a Git repository holding the officina: both paths
 * resolve, the officina's real path is inside `repo`'s, and the work tree git finds at the officina
 * (`git rev-parse --show-toplevel`, 30 s) is `repo` or above it, so the officina is that repository's and not a nested
 * one's or a linked worktree's. Anything else is a `why`: `checkStudio` gives one blocking `repo.studio` finding before
 * any rule module runs, lesson.evidence's tracked half is inert, and checkQueue gets no `--repo` (queue.lanes inert).
 * Judged only when one of those two readers has input (leads' meet 3135): see `citesRepoPath` and check.ts.
 */
export function repoStudio(root: string, repo: string): { repo: string; officina: string } | { why: string } {
  let realRepo: string, officina: string;
  try {
    realRepo = realpathSync(repo);
    officina = realpathSync(root);
  } catch (e) {
    return { why: `${repo} or the officina cannot be resolved (${(e as Error).message})` };
  }
  const inside = relative(realRepo, officina);
  if (isAbsolute(inside) || inside.split(sep)[0] === "..") return { why: `the officina ${officina} is not inside ${realRepo}` };
  const r = spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd: officina, encoding: "utf8", timeout: 30_000 });
  if (r.error !== undefined || r.status !== 0) return { why: `git cannot read a repository at the officina ${officina} (${r.error?.message ?? ((r.stderr ?? "").trim().split("\n")[0] || `exit ${r.status}`)})` };
  let top: string;
  try {
    top = realpathSync(r.stdout.trim());
  } catch {
    return { why: `git names ${r.stdout.trim()} as the officina's work tree, which cannot be resolved` };
  }
  const under = relative(top, realRepo);
  if (isAbsolute(under) || under.split(sep)[0] === "..") return { why: `the officina is in the repository ${top}, not in ${realRepo}` };
  return { repo: realRepo, officina };
}

/**
 * W-555 (leads' meet 3135): whether a lesson's evidence names a non-empty entry that is not an external URL, the input
 * lesson.evidence's tracked half reads `--repo` for; with none, `checkStudio` does not judge `repoStudio` for it.
 */
export function citesRepoPath(root: string): boolean {
  return safeList(join(root, "lessons")).some((p) => {
    const ev = safeFront(p)?.["evidence"];
    return Array.isArray(ev) && ev.some((href) => typeof href === "string" && href.length > 0 && !isExternal(href));
  });
}

/**
 * W-806: the paths git tracks in `repo` (`git ls-files -z`, its index: the committed tree plus what is staged), with the
 * officina's real path, for lesson.evidence's tracked half. Inert (undefined) with no `--repo`, and when `repoStudio`
 * refuses it (`checkStudio` gives the one `repo.studio` block for that); a git failure is a `why`, which refuses each
 * cited path (fail closed).
 */
function trackedPaths(root: string, repo: string | undefined): { repo: string; officina: string; tracked: Set<string> } | { why: string } | undefined {
  if (repo === undefined) return undefined;
  const at = repoStudio(root, repo);
  if ("why" in at) return undefined;
  const { repo: realRepo, officina } = at;
  const r = spawnSync("git", ["ls-files", "-z"], { cwd: realRepo, encoding: "utf8", timeout: 30_000, maxBuffer: 256 * 1024 * 1024 });
  if (r.error !== undefined || r.status !== 0) return { why: `git ls-files failed in ${repo} (${r.error?.message ?? ((r.stderr ?? "").trim().split("\n")[0] || `exit ${r.status}`)})` };
  return { repo: realRepo, officina, tracked: new Set(r.stdout.split("\0").filter((p) => p.length > 0)) };
}

const isSource = (f: string): boolean => /\.(tsx?|jsx?)$/.test(f) && !f.endsWith(".test.ts") && !f.endsWith(".test.tsx") && !/\.css$/.test(f);
const isTest = (f: string): boolean => /\.test\.(tsx?|jsx?)$/.test(f);

export function tddViolation(files: string[]): boolean {
  const hasSource = files.some(isSource);
  const hasTest = files.some(isTest);
  return hasSource && !hasTest;
}

const isOpera = (f: string): boolean => /opera\//.test(f);
const isCheckpoint = (f: string): boolean => f === "docs/SESSION-HANDOFF.md" || f.includes("dossier/progress-body.html") || f.includes("dossier/body.html");

export function checkpointStale(files: string[]): boolean {
  return files.some(isOpera) && !files.some(isCheckpoint);
}

function gateField(probationes: unknown, gate: string, key: string): string | undefined {
  if (!isDict(probationes)) return undefined;
  const g = probationes[gate];
  return isDict(g) ? str(g[key]) : undefined;
}

function gateSella(probationes: unknown, gate: string): string | undefined {
  return gateField(probationes, gate, "sella");
}

/** process.cascade (advise): the same sella recorded for both the "spec"
 *  (builder's job) and "review" (censor's job) gates on one opus — one
 *  context built and reviewed its own work, the cascade model D-014 warns
 *  against (Sonnet 5 builds, Opus 5 for opus-tier roles). */
export function sameSellaBuiltAndReviewed(probationes: unknown): boolean {
  const spec = gateSella(probationes, "spec");
  const review = gateSella(probationes, "review");
  return spec !== undefined && review !== undefined && spec === review;
}

const isOpusTier = (model: string): boolean => /opus/i.test(model);

/** process.review_tier (advise): D-014 requires opus-tier models on review
 *  gates. Reads the `model` field `bisellium review --model <id>` writes
 *  onto the review gate itself — the model that actually ran the gate —
 *  rather than the sella id recorded there. A sella id is a declaration;
 *  checking it against `bisellium.yml`'s own declared binding (the previous
 *  shape of this rule) is a declaration checked against a declaration, and
 *  it was silent on the incident it was written for: the gate recorded
 *  `sella: eng-lead` (bound to claude-opus-5) while the review actually ran
 *  on the `censor` subagent under Sonnet 5 — a sella not even declared in
 *  the manifest. `model:` records what ran, so it is checkable directly.
 *
 *  Absent `model:` (every review gate recorded before this field existed)
 *  ADVISES rather than staying silent. The alternative — silent until each
 *  old gate is individually re-recorded — reproduces exactly the failure
 *  this rule exists to end: D-014 was already being violated with zero
 *  findings on the live officina, and a silent default would keep every
 *  pre-existing under-tier review invisible indefinitely. Advisory level
 *  (never blocking) keeps the cost of surfacing them to noise, not a stuck
 *  gate. */
export function reviewTierAdvisory(probationes: unknown): string | undefined {
  const sella = gateSella(probationes, "review");
  if (!sella) return undefined;
  const model = gateField(probationes, "review", "model");
  if (model === undefined) {
    return `review gate (sella "${sella}") has no recorded model — re-record with "bisellium review --model <id>" to verify tier`;
  }
  if (isOpusTier(model)) return undefined;
  return `review sella "${sella}" ran on ${model}, not an opus-tier model`;
}

export function checkProcess(root: string, _opts: RuleOpts): Finding[] {
  const findings: Finding[] = [];
  const add = (rule: string, level: Level, where: string, message: string) => findings.push({ rule, level, where, message });

  // Never throws, and a non-officina yields no findings at all — same
  // contract as checkStudio itself, just scoped to this rule module.
  if (!existsSync(join(root, "bisellium.yml"))) return findings;

  const rel = (p: string) => (p.startsWith(root) ? p.slice(root.length + 1).replace(/\\/g, "/") : p);

  // ---- decisions/D-nnn.md --------------------------------------------------
  // decisionIds: hoisted here (not a new directory read) so lesson.addressed_by
  // and lesson.recurrent, evaluated later, can resolve a decision target —
  // existence on disk is what counts, so a decision is registered even when
  // its own shape is otherwise invalid.
  const decisionIds = new Set<string>();
  // W-120: decisions whose recorded kill is well-formed, for decision.invoked_after_kill.
  const killed = new Map<string, { at: Date; by: string }>();
  for (const p of safeList(join(root, "decisions"))) {
    const where = rel(p);
    decisionIds.add(basename(p, ".md"));
    const data = safeFront(p);
    if (!data) { add("decision.shape", "block", where, "unreadable, or front matter is not a mapping"); continue; }

    for (const k of ["id", "title", "at", "provenance", "by", "kill_when"]) {
      if (data[k] === undefined) add("decision.shape", "block", where, `missing required key "${k}"`);
    }
    const id = str(data["id"]);
    if (id && id !== basename(p, ".md")) add("decision.shape", "block", where, `id "${id}" does not match filename`);
    if (id !== undefined && data["id"] !== undefined && !str(data["id"]))
      add("decision.shape", "block", where, `"id" must be a non-empty string`);

    if (data["provenance"] !== undefined) {
      const provenance = data["provenance"];
      if (!str(provenance) || !(PROVENANCE as readonly string[]).includes(provenance as string))
        add("decision.shape", "block", where, `unknown provenance "${String(provenance)}"`);
    }
    if (data["at"] !== undefined && !str(data["at"]) && !(data["at"] instanceof Date))
      add("decision.shape", "block", where, `"at" must be an ISO date`);
    if (data["title"] !== undefined && !str(data["title"])) add("decision.shape", "block", where, `"title" must be a non-empty string`);
    if (data["by"] !== undefined && !str(data["by"])) add("decision.shape", "block", where, `"by" must be a non-empty string`);
    if (data["supersedes"] !== undefined && !str(data["supersedes"]))
      add("decision.shape", "block", where, `"supersedes" must be a non-empty string`);

    // W-120: killed_at / killed_by, both optional, judged together.
    const killedAt = data["killed_at"];
    const killedBy = data["killed_by"];
    if (killedAt !== undefined || killedBy !== undefined) {
      if (killedAt === undefined || killedBy === undefined) {
        add("decision.shape", "block", where, `"${killedAt === undefined ? "killed_at" : "killed_by"}" is missing — killed_at and killed_by are written together`);
      } else {
        let ok = true;
        const at = instant(killedAt);
        if (!at) { ok = false; add("decision.shape", "block", where, `"killed_at" must be an ISO date`); }
        const decided = instant(data["at"]);
        if (at && !decided) { ok = false; add("decision.shape", "block", where, `"at" is not a readable date, so "killed_at" cannot be judged against it`); }
        if (at && decided && at < decided) { ok = false; add("decision.shape", "block", where, `"killed_at" is earlier than the decision's own "at"`); }
        const first = typeof killedBy === "string" ? killedBy.split(/[\\/]/)[0] ?? "" : "";
        if (typeof killedBy !== "string" || !KILL_RECORD_DIRS.includes(first) || "error" in readContainedRegularFile(root, killedBy, first)) {
          ok = false;
          add("decision.shape", "block", where, `"killed_by" must name an existing officina file under ${KILL_RECORD_DIRS.join(", ")}`);
        }
        if (ok && at && typeof killedBy === "string") killed.set(basename(p, ".md"), { at, by: killedBy });
      }
    }

    // decision.kill: a decision with no kill condition is a belief.
    const killWhen = data["kill_when"];
    if (data["kill_when"] !== undefined) {
      if (!str(killWhen)) add("decision.kill", "block", where, `"kill_when" must be a non-empty string`);
    } else if (data["id"] !== undefined) {
      // missing entirely is already reported once by decision.shape above;
      // decision.kill still fires so the empty-belief condition is caught
      // by its own, dedicated rule id regardless of what else is wrong.
      add("decision.kill", "block", where, `kill_when missing — a decision with no kill condition is a belief`);
    }
  }

  // ---- lessons/L-nnn.md -----------------------------------------------------
  // class -> cascade number -> set of lesson ids that reported it, for
  // lesson.recurrent below.
  const byClassCascade = new Map<string, Map<number, Set<string>>>();

  // addressedClaims: one entry per lesson whose front matter has
  // addressed_by !== undefined, for lesson.addressed_by below. claimsByClass:
  // class -> the non-empty string addressed_by values, in lesson-file order,
  // for lesson.recurrent's three-way resolution. This loop only collects —
  // it runs before the opera loop, which is what resolveAddressedBy needs
  // for an "opus" target, so both new behaviours are evaluated after it.
  const addressedClaims: { where: string; value: unknown }[] = [];
  const claimsByClass = new Map<string, string[]>();
  // W-700: the switch; absent or malformed, every lesson with no fix blocks (malformed is also manifest.defaults's block)
  const fixDefaults = isDict(_opts.manifest) && isDict(_opts.manifest["defaults"]) ? _opts.manifest["defaults"] : undefined;
  const fixFrom = readLessonFixFrom(fixDefaults?.[LESSON_FIX_KEY]);

  const lessonFiles = safeList(join(root, "lessons"));
  const tracked = lessonFiles.length > 0 ? trackedPaths(root, _opts.repo) : undefined;
  for (const p of lessonFiles) {
    const where = rel(p);
    const data = safeFront(p);
    if (!data) { add("lesson.shape", "block", where, "unreadable, or front matter is not a mapping"); continue; }

    for (const k of ["id", "at", "class", "evidence"]) {
      if (data[k] === undefined) add("lesson.shape", "block", where, `missing required key "${k}"`);
    }
    const id = str(data["id"]);
    if (id && id !== basename(p, ".md")) add("lesson.shape", "block", where, `id "${id}" does not match filename`);
    if (data["class"] !== undefined && !str(data["class"])) add("lesson.shape", "block", where, `"class" must be a non-empty string`);
    if (data["at"] !== undefined && !str(data["at"]) && !(data["at"] instanceof Date))
      add("lesson.shape", "block", where, `"at" must be an ISO date`);

    // lesson.evidence: required and non-empty (also the exact contract
    // draftRetro enforces before it will ever write a lesson stub).
    const ev = data["evidence"];
    if (ev === undefined) {
      add("lesson.evidence", "block", where, `evidence missing — an empty or dead evidence list is never enough`);
    } else if (!Array.isArray(ev) || ev.length === 0) {
      add("lesson.evidence", "block", where, `evidence must be a non-empty list`);
    } else {
      for (const href of ev) {
        if (typeof href !== "string" || href.length === 0) {
          add("lesson.evidence", "block", where, "evidence entry must be a non-empty string href");
          continue;
        }
        if (isExternal(href)) continue; // external URLs are not verified offline
        let ok = false;
        try { ok = existsSync(join(root, href)); } catch { ok = false; }
        if (!ok) add("lesson.evidence", "block", where, `evidence "${href}" not found under studio (dead link)`);
        // W-806: the committed tree, not the working tree: a cited path git does not track leaves with the next branch rung
        else if (tracked !== undefined) {
          if ("why" in tracked) add("lesson.evidence", "block", where, `evidence "${href}" cannot be judged against the committed tree: ${tracked.why}`);
          else {
            const at = relative(tracked.repo, resolve(tracked.officina, href)).split(sep).join("/");
            if (!tracked.tracked.has(at)) add("lesson.evidence", "block", where, `evidence "${href}" is not a file git tracks (${at}, git ls-files): a lesson cites only committed evidence; stage the cited file before check`);
          }
        }
      }
    }

    if (data["addressed_by"] !== undefined) addressedClaims.push({ where, value: data["addressed_by"] });
    // lesson.unfixed (D-039 §3): every lesson names its fix. W-700: it blocks from the switch's day on (an unreadable
    // `at` fails closed), advises before it, and blocks every lesson while the switch is absent or malformed.
    else {
      const unfixed = `${basename(p, ".md")} names no fix (addressed_by)`;
      const at = instant(data["at"]);
      if ("from" in fixFrom && at !== undefined && at < fixFrom.from) add("lesson.unfixed", "advise", where, unfixed);
      else if ("from" in fixFrom) add("lesson.unfixed", "block", where, `${unfixed}: a lesson from ${fixFrom.from.toISOString().slice(0, 10)} on (bisellium.yml#defaults.${LESSON_FIX_KEY}) names a fix, or prose:<reason>`);
      else add("lesson.unfixed", "block", where, `${unfixed}: bisellium.yml#defaults.${LESSON_FIX_KEY} is ${"absent" in fixFrom ? "absent" : "malformed"}, so every lesson must name a fix, or prose:<reason>`);
    }

    const cls = str(data["class"]);
    const ab = str(data["addressed_by"]);
    if (cls && ab) {
      if (!claimsByClass.has(cls)) claimsByClass.set(cls, []);
      claimsByClass.get(cls)!.push(ab);
    }

    const cascade = data["cascade"];
    if (cls && typeof cascade === "number" && Number.isFinite(cascade)) {
      if (!byClassCascade.has(cls)) byClassCascade.set(cls, new Map());
      const byCascade = byClassCascade.get(cls)!;
      if (!byCascade.has(cascade)) byCascade.set(cascade, new Set());
      byCascade.get(cascade)!.add(id ?? where);
    }
  }

  // ---- opera/*.md probationes (process.cascade, process.review_tier) ------
  // Shape errors (bad gate mappings etc.) are check.ts's job; these rules
  // only ask whether a readable opus's recorded review gate looks right.
  // operaStates: hoisted here (state, keyed by the canonical filename id) so
  // resolveAddressedBy below can recognise an "opus" target — the lessons
  // loop above only collects, since it runs before this one.
  const operaStates = new Map<string, string | undefined>();
  const opusEnds = new Map<string, { where: string; end: unknown }>();
  for (const p of safeList(join(root, "opera"))) {
    const where = rel(p);
    const data = safeFront(p);
    if (!data) continue;
    operaStates.set(basename(p, ".md"), str(data["state"]));
    opusEnds.set(basename(p, ".md"), { where, end: data["end"] });
    if (sameSellaBuiltAndReviewed(data["probationes"])) {
      const sella = gateSella(data["probationes"], "spec");
      add("process.cascade", "advise", where, `sella "${sella}" recorded for both spec and review — one context built and reviewed its own work`);
    }
    const tierMsg = reviewTierAdvisory(data["probationes"]);
    if (tierMsg) add("process.review_tier", "advise", where, tierMsg);

    // W-120 decision.invoked_after_kill: a halt or a gate waiver citing a decision at or after its recorded kill.
    const invoke = (label: string, cited: unknown, at: unknown) => {
      if (cited === undefined) return; // only an absent key is silent; an explicit null is malformed
      if (!str(cited)) {
        // fail closed: a citation that is not a decision id string could be any decision
        add("decision.invoked_after_kill", "block", where, `${label} is not a decision id string (${JSON.stringify(cited)}); a malformed citation cannot be shown to avoid a killed decision`);
        return;
      }
      const id = cited as string;
      const k = killed.get(id);
      if (!k) return;
      const t = instant(at);
      if (t && t < k.at) return;
      add("decision.invoked_after_kill", "block", where, `${label} ${id} at ${t ? t.toISOString() : "(no time)"} invokes a decision killed at ${k.at.toISOString()} (${k.by}); a fired clause is not an excuse`);
    };
    invoke("halted_by", data["halted_by"], data["halted_at"]);
    invoke("concluded_by", data["concluded_by"], data["end"]);
    // W-525: a lift cites its decision in the row it writes, as a halt does in halted_by; a row or list of another shape is never skipped
    const malformedRows = haltRowsProblem(data["amendments"]);
    if (malformedRows !== undefined) add("decision.invoked_after_kill", "block", where, `${malformedRows}; a malformed lift row cannot be shown to avoid a killed decision`);
    if (Array.isArray(data["amendments"])) for (const a of data["amendments"]) if (isDict(a) && a["field"] === "halt" && str(a["decision"])) invoke("lifted by", a["decision"], a["at"]);
    if (isDict(data["probationes"])) {
      for (const [gate, g] of Object.entries(data["probationes"])) {
        if (isDict(g)) invoke(`gate "${gate}" waived_by`, g["waived_by"], g["at"]);
      }
    }
  }

  // retro.overdue (advise, D-039 §1): a done opus owes its retro. `owedRetros` is the one reader of the setting and
  // of retro-filed status; its error is check.ts's manifest.shape block, so here it adds nothing.
  const owed = owedRetros(root);
  if ("owed" in owed)
    for (const id of owed.owed) {
      const at = opusEnds.get(id);
      if (at) add("retro.overdue", "advise", at.where, `${id} is done (${String(at.end)}) and its retro is not filed: bisellium retro --opus ${id} --from <triage.json>`);
    }

  // retro.daily.missing (W-459, D-076 F): an officina that keeps the daily tracker has no entry for the previous UTC
  // day. Advise, not block: an opus branch carries the tracker as of its base, so a block would fail every in-flight
  // opus's gates at UTC midnight; `next` holds the start of a new spec on the same reader instead (W-530). Unreadable blocks (fail closed).
  const daily = dailyRetroOwed(root, _opts.now);
  if ("error" in daily) add("retro.daily.missing", "block", DAILY_TRACKER, daily.error);
  else if (daily.owed !== undefined) add("retro.daily.missing", "advise", DAILY_TRACKER, `no daily retro for ${daily.owed}: bisellium retro --daily`);
  // retro.daily.proposals (W-530, D-188): a warning that holds no work. Its own id, since the entry exists: the two are different owners' steps.
  const proposals = dailyProposalsOwed(root, _opts.now);
  if (proposals !== undefined) add("retro.daily.proposals", "advise", DAILY_TRACKER, `the ${proposals} entry has nothing under "Proposed improvements": the qa-lead writes each proposal (the change, its evidence and an owner), or "none, because"`);

  // resolveAddressedBy: first match wins, in that fixed order. The three id
  // spaces are disjoint in practice (bisellium new / draftRetro allocate
  // W-nnn/D-nnn/L-nnn/P-nnn, and every rule id contains a "."), so there is
  // no ambiguity to detect or report — a second finding for one condition.
  function resolveAddressedBy(v: string): AddressedKind | undefined {
    if (operaStates.has(v)) return "opus";
    if (RULE_IDS.has(v)) return "rule";
    if (decisionIds.has(v)) return "decision";
    return undefined;
  }

  // lesson.addressed_by (block): validates whenever the key is present,
  // regardless of whether the lesson's class is recurrent — a key that does
  // not resolve is wrong on a one-off class too.
  for (const { where, value } of addressedClaims) {
    if (typeof value !== "string" || value.length === 0) {
      add("lesson.addressed_by", "block", where, `"addressed_by" must be a non-empty string`);
      continue;
    }
    // W-700: prose:<reason> and closed:<sha>; a closed sha must be a commit in HEAD's history when check has --repo
    const disposition = lessonDisposition(value);
    if (disposition !== undefined) {
      if ("problem" in disposition) add("lesson.addressed_by", "block", where, disposition.problem);
      else if (disposition.kind === "closed" && _opts.repo !== undefined) {
        const r = spawnSync("git", ["merge-base", "--is-ancestor", disposition.sha, "HEAD"], { cwd: _opts.repo, encoding: "utf8", timeout: 30_000 });
        if (r.status !== 0) add("lesson.addressed_by", "block", where, `addressed_by "${value}" names no commit in HEAD's history`);
      }
      continue;
    }
    if (resolveAddressedBy(value) === undefined) {
      add("lesson.addressed_by", "block", where, `addressed_by "${value}" names no opus, rule id, or decision`);
    }
  }

  // lesson.recurrent (advise): a class appearing in >=2 distinct cascade
  // values across >=2 distinct lesson entries — a single lesson can't be
  // "recurrent" on its own, and a class re-filed twice in the same cascade
  // isn't recurrence, it's duplication. Three-way: silent once some claim
  // for the class resolves to a rule, a decision, or a done opus; otherwise
  // in-flight (naming the lexicographically smallest not-done opus) or
  // unaddressed. A value that does not resolve at all counts as addressing
  // nothing — a typo must not be able to buy silence.
  for (const [cls, byCascade] of byClassCascade) {
    if (byCascade.size < 2) continue;
    const entries = new Set<string>();
    for (const s of byCascade.values()) for (const x of s) entries.add(x);
    if (entries.size < 2) continue;

    let silent = false;
    let inflightOpus: string | undefined;
    for (const v of claimsByClass.get(cls) ?? []) {
      const disposition = lessonDisposition(v);
      if (disposition !== undefined && "kind" in disposition && disposition.kind === "closed") { silent = true; break; }
      const kind = resolveAddressedBy(v);
      if (kind === "rule" || kind === "decision") { silent = true; break; }
      if (kind === "opus") {
        if (operaStates.get(v) === "done") { silent = true; break; }
        if (inflightOpus === undefined || v < inflightOpus) inflightOpus = v;
      }
    }
    if (silent) continue;

    const prefix = `class "${cls}" recurs across ${byCascade.size} cascades (${[...entries].sort().join(", ")})`;
    if (inflightOpus !== undefined) {
      add("lesson.recurrent", "advise", "lessons/", `${prefix} — addressed by ${inflightOpus} (${operaStates.get(inflightOpus) ?? "unknown"}), not yet done`);
    } else {
      add("lesson.recurrent", "advise", "lessons/", `${prefix} — no lesson names what addresses it`);
    }
  }

  // records.unlanded (advise; `bisellium ci` refuses the same list): a record git does not track never reaches master.
  if (_opts.repo) {
    const studioRel = relative(resolve(_opts.repo), resolve(root)).split("\\").join("/");
    const unlanded = unlandedRecords(_opts.repo, studioRel);
    if ("error" in unlanded) add("records.unlanded", "advise", "bisellium.yml", `cannot list the officina's untracked records: ${unlanded.error}`);
    else for (const path of unlanded.paths) add("records.unlanded", "advise", studioRel === "" ? path : path.slice(studioRel.length + 1), `${path} is not tracked by git: land it (bisellium land ${path} ...)`);
  }

  if (_opts.repo) {
    try {
      const raw = execSync("git diff --name-only HEAD~1 HEAD", {
        cwd: _opts.repo,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
      const files = raw.trim().split("\n").filter(Boolean);
      if (tddViolation(files)) {
        add("process.tdd", "advise", "HEAD", "last commit changed source code without a corresponding test change");
      }
      if (checkpointStale(files)) {
        add("process.checkpoint", "advise", "HEAD", "last commit changed opera without updating SESSION-HANDOFF.md or dossier progress");
      }
    } catch {
      // no git, shallow clone, or initial commit — process.tdd and
      // process.checkpoint can't be evaluated; say so instead of swallowing
      // it (this used to leak the underlying `git` fatal to inherited
      // stderr in CI, since execSync default-inherits stdio — now piped and
      // discarded above).
      add(
        "process.history",
        "advise",
        "HEAD",
        "git history unavailable (shallow clone or no git) — process.tdd and process.checkpoint not evaluated",
      );
    }
  }

  return findings;
}

// ---- W-186: the session handoff ---------------------------------------------
const HANDOFF_REL = "docs/SESSION-HANDOFF.md";
const STATE_IDS: ReadonlySet<string> = new Set(STATES.map((s) => s.id));
const ID_TOKEN = /\bW-\d+\b/g;
// W-490: a Known traps line's marker, and the retirement words no line may hold after it
const TRAP_MARK = /^- (?:Standing|Until (W-\d+)): \S/;
const TRAP_UNTIL = /(?<![\p{L}\p{M}\p{N}])until (?:W-\d+|filed)(?![\p{L}\p{M}\p{N}])/iu;
const TRAPS_CAP = 12;

export interface HandoffOpus {
  state: string;
  end?: unknown;
}
export type HandoffInputs = { kind: "error"; reason: string } | { kind: "absent"; opera: Map<string, HandoffOpus> } | { kind: "ok"; text: string; opera: Map<string, HandoffOpus> };

/** W-186: every <studio>/opera/*.md, then <repo>/docs/SESSION-HANDOFF.md, read fail-closed; never throws. */
export function handoffInputs(repo: string, studio: string): HandoffInputs {
  const opera = new Map<string, HandoffOpus>();
  let names: string[];
  try {
    names = readdirSync(join(studio, "opera"));
  } catch (e) {
    return { kind: "error", reason: `opera/ cannot be listed: ${(e as Error).message}` };
  }
  for (const name of names.filter((n) => n.endsWith(".md")).sort()) {
    const file = `opera/${name}`;
    const read = readContainedRegularFile(studio, file, "opera");
    if ("error" in read) return { kind: "error", reason: `${file} cannot be read: ${read.error}` };
    let data: unknown;
    try {
      data = parseFrontMatter<unknown>(read.bytes.toString("utf8"), file).data;
    } catch (e) {
      return { kind: "error", reason: `${file} does not parse: ${(e as Error).message}` };
    }
    if (!isDict(data)) return { kind: "error", reason: `${file}: front matter is not a mapping` };
    const state = data["state"];
    if (typeof state !== "string" || !STATE_IDS.has(state)) return { kind: "error", reason: `${file}: state is not a lifecycle state` };
    opera.set(name.slice(0, -3), { state, end: data["end"] });
  }
  const read = readContainedRegularFile(repo, HANDOFF_REL, "docs");
  if ("error" in read) return read.code === "ENOENT" ? { kind: "absent", opera } : { kind: "error", reason: `${HANDOFF_REL} cannot be read: ${read.error}` };
  return { kind: "ok", text: read.bytes.toString("utf8"), opera };
}

/** The lines (0-based) strictly between the heading at `from` and the next line starting `## `. */
function sectionOf(lines: string[], from: number): number[] {
  const out: number[] = [];
  for (let i = from + 1; i < lines.length && !lines[i]!.startsWith("## "); i++) out.push(i);
  return out;
}

/** W-490: the non-blank lines (0-based) after the Known traps item at `from`, up to the next numbered item or heading. */
function trapLines(lines: string[], from: number): number[] {
  const out: number[] = [];
  for (let i = from + 1; i < lines.length && !/^(\d+\.\s|#)/.test(lines[i]!); i++) if (lines[i]!.trim() !== "") out.push(i);
  return out;
}

/** W-186, W-299: every `block` finding for one handoff text against the opera, keyed by filename id. Pure; never throws. */
export function sessionHandoffFindings(text: string, opera: ReadonlyMap<string, HandoffOpus>): Finding[] {
  const findings: Finding[] = [];
  const add = (rule: string, line: number | undefined, message: string): void => {
    findings.push({ rule, level: "block", where: line === undefined ? HANDOFF_REL : `${HANDOFF_REL}:${line}`, message });
  };
  const lines = text.split("\n");
  const headings = (re: RegExp): number[] => lines.flatMap((l, i) => (re.test(l) ? [i] : []));
  const queueAt = headings(/^## Queue\s*$/);

  // W-299 (D-077 B): work state is the opus records, read by `next --all`; the handoff keeps no Resume point
  for (const i of headings(/^## Resume point/)) add("process.handoff.resume", i + 1, "the handoff keeps no Resume point: work state is the opus records, read by next --all (D-077 B)");

  if (queueAt.length !== 1) {
    add("process.handoff.input", queueAt[1] === undefined ? undefined : queueAt[1] + 1, queueAt.length === 0 ? "no ## Queue heading" : "more than one ## Queue heading");
  } else {
    // Queue: every id token names a record and every greenlit opus is named; W-299: a done or halted id is no finding,
    // so making an opus done asks no handoff edit (the Queue moves to studio/queue.yml in W-299 part 2)
    const queued = new Set<string>();
    for (const i of sectionOf(lines, queueAt[0]!)) {
      for (const id of lines[i]!.match(ID_TOKEN) ?? []) {
        if (queued.has(id)) continue;
        queued.add(id);
        if (!opera.has(id)) add("process.handoff.input", i + 1, `${id} has no record`);
      }
    }
    for (const id of [...opera.keys()].sort()) if (opera.get(id)!.state === "greenlit" && !queued.has(id)) add("process.handoff.queue", undefined, `${id} is greenlit and the Queue does not name it`);
  }

  // W-490: the Boot list's Known traps item: each line opens `- Standing: ` or `- Until W-<n>: `, the one opus that retires
  // it, and holds no other retirement; the named opus has a record and is not done; at most TRAPS_CAP lines
  const trapsAt = headings(/^\d+\.\s+Known traps(?![\p{L}\p{M}\p{N}])/u);
  if (trapsAt.length > 1) add("process.handoff.input", trapsAt[1]! + 1, "more than one Known traps item");
  else if (trapsAt[0] !== undefined) {
    const block = trapLines(lines, trapsAt[0]);
    for (const i of block) {
      const mark = TRAP_MARK.exec(lines[i]!);
      const id = mark?.[1];
      if (mark === null || TRAP_UNTIL.test(lines[i]!.slice(mark[0].length - 1)))
        add("process.handoff.trap", i + 1, "a Known traps line opens `- Standing: ` or `- Until W-<n>: `, naming the one opus that retires it, and holds no other `until`");
      else if (id !== undefined && !opera.has(id)) add("process.handoff.input", i + 1, `${id} has no record`);
      else if (id !== undefined && opera.get(id)!.state === "done") add("process.handoff.trap", i + 1, `${id} is done: remove the trap it retired, or re-mark what still stands`);
    }
    if (block.length > TRAPS_CAP) add("process.handoff.traps", trapsAt[0] + 1, `the Known traps item holds ${block.length} lines; the cap is ${TRAPS_CAP}`);
  }

  // Whole file: relative references and the line cap
  lines.forEach((l, i) => {
    if (/\bthis (one|PR)\b|\babove\)/i.test(l)) add("process.handoff.reference", i + 1, "a relative reference (this one, this PR, above) is stale once the file moves on");
  });
  if (lines.length > 100) add("process.handoff.lines", undefined, `${lines.length} lines; the cap is 100`);
  return findings;
}

/** W-186: an S2 rule module: [] unless `opts.repo` is set and `resolve(root) === resolve(opts.repo, "studio")`. */
export function checkSessionHandoff(root: string, opts: RuleOpts): Finding[] {
  if (opts.repo === undefined || resolve(root) !== resolve(opts.repo, "studio")) return [];
  const read = handoffInputs(opts.repo, root);
  if (read.kind === "error") return [{ rule: "process.handoff.input", level: "block", where: HANDOFF_REL, message: read.reason }];
  return read.kind === "absent" ? [] : sessionHandoffFindings(read.text, read.opera);
}

// ---- W-221: a pipe never hides a gate's exit ----------------------------------
/** 1-based line of the first `|` outside quotes and comments that is not half of `||` (D-059: no redirection is modelled), or undefined. */
export function shellPipeLine(text: string): number | undefined {
  let i = 0;
  let line = 1;
  /** The index of the first character at or after `j` that is not part of a backslash-newline continuation (which Bash removes). */
  const past = (j: number): number => {
    while (text[j] === "\\" && text[j + 1] === "\n") j += 2;
    return j;
  };
  /** Move `i` forward to `j`, counting the newlines passed. */
  const jump = (j: number): void => {
    for (; i < j; i++) if (text[i] === "\n") line++;
  };
  // ponytail: no redirection, `$'…'`, heredoc, `case` or arithmetic awareness: every unquoted `|` that is not half of `||` is a pipeline,
  // so `>|`, `<>|`, `&>|`, a `case` pattern `a|b)`, `=~ a|b` and a heredoc body are false alarms (rewrite the line); `$'…'` is read as `'…'`
  // and an unpaired quote in a heredoc body shifts the quoting after it, either can hide a later pipe (W-221 census §3)
  /** At an opening quote: skip the string; the opening line if it never closes, a pipe line from a substitution in "…". */
  const quoted = (q: string): number | undefined => {
    const opened = line;
    i++;
    while (i < text.length) {
      const c = text[i]!;
      if (c === q) {
        i++;
        return undefined;
      }
      if (q === '"' && c === "\\") {
        if (text[i + 1] === "\n") line++;
        i += 2;
      } else if (q === '"' && (c === "`" || (c === "$" && text[past(i + 1)] === "("))) {
        const at = line;
        if (c === "$") {
          jump(past(i + 1));
          i--; // code() skips two characters: the `$` and the `(`
        }
        const hit = code(c === "`" ? "`" : ")", at);
        if (hit !== undefined) return hit;
      } else {
        if (c === "\n") line++;
        i++;
      }
    }
    return opened;
  };
  /** Top-level code until `close` (`)` or a backtick, or "" for the whole text): the first pipeline line, or the opening line if unterminated. */
  const code = (close: string, opened = line): number | undefined => {
    i += close === "" ? 0 : close === "`" ? 1 : 2;
    let depth = 0;
    // explicit lexical state, never read back from the preceding raw byte: `start` is true where a word may begin
    // (a `#` there is a comment)
    let start = true;
    while (i < text.length) {
      const c = text[i]!;
      if (c === close && depth === 0) {
        i++;
        return undefined;
      }
      if (c === "\\") {
        // a continuation is invisible: start stays as it was
        if (text[i + 1] === "\n") line++;
        else start = false;
        i += 2;
      } else if (c === "'" || c === '"') {
        const hit = quoted(c);
        if (hit !== undefined) return hit;
        start = false;
      } else if (c === "`" || (c === "$" && text[past(i + 1)] === "(")) {
        const at = line;
        if (c === "$") {
          jump(past(i + 1));
          i--; // code() skips two characters: the `$` and the `(`
        }
        const hit = code(c === "`" ? "`" : ")", at);
        if (hit !== undefined) return hit;
        start = false;
      } else if (c === "#" && start) {
        while (i < text.length && text[i] !== "\n") i++;
      } else if (c === "|" && text[past(i + 1)] === "|") {
        jump(past(i + 1) + 1);
        start = true;
      } else if (c === "|") {
        return line;
      } else {
        start = /[\s;&()<>]/.test(c);
        if (c === "(") depth++;
        else if (c === ")") depth--;
        else if (c === "\n") line++;
        i++;
      }
    }
    return close === "" ? undefined : opened;
  };
  return code("");
}

const pipeBlock = (where: string, message: string): Finding => ({ rule: "process.pipe_exit", level: "block", where, message });
// a constant, not a literal call argument: rules/lex.test.ts harvests dotted literals as rule ids
const PACKAGE_JSON = "package.json";
const PIPE_HINT = "a pipeline's status is its last member's; wrap it as `bash -o pipefail -c '…'`";

/** One `scripts/<name>` file: its first command line must be `set -euo pipefail`, and nothing may switch pipefail off. */
function scriptPipeFinding(repo: string, name: string): Finding[] {
  const where = `scripts/${name}`;
  const read = readContainedRegularFile(repo, where, "scripts");
  if ("error" in read) return [pipeBlock(where, `cannot be read: ${read.error}`)];
  const lines = read.bytes.toString("utf8").split("\n");
  const first = lines.findIndex((l) => l.trim() !== "" && !l.trimStart().startsWith("#"));
  if (first === -1) return [pipeBlock(where, "has no command line; the first must be `set -euo pipefail`")];
  if (lines[first]!.trim() !== "set -euo pipefail") return [pipeBlock(`${where}:${first + 1}`, "the first command line must be exactly `set -euo pipefail`")];
  // a backslash-newline continuation joins lines for Bash, so each line is tested with its continuations, reported at its first line
  const joined = lines.map((l, n) => {
    let t = l;
    // only an odd run of trailing backslashes escapes the newline
    for (let k = n + 1; (/\\+$/.exec(t)?.[0].length ?? 0) % 2 === 1 && k < lines.length; k++) t = t.slice(0, -1) + lines[k]!;
    return t;
  });
  const off = joined.findIndex((t) => /\+[A-Za-z]*o[ \t]+pipefail/.test(t));
  return off === -1 ? [] : [pipeBlock(`${where}:${off + 1}`, "turns pipefail off")];
}

/** The names in a directory passing `ok`, sorted; [] when it is absent, or one finding when it cannot be listed. */
function listed(repo: string, dir: string, ok: (name: string) => boolean): { names: string[]; findings: Finding[] } {
  try {
    return { names: readdirSync(join(repo, dir)).filter(ok).sort(), findings: [] };
  } catch (e) {
    const absent = (e as NodeJS.ErrnoException).code === "ENOENT";
    return { names: [], findings: absent ? [] : [pipeBlock(dir, `cannot be listed: ${(e as Error).message}`)] };
  }
}

/** One workflow file: each step `run:` holding a pipeline needs the effective shell to be exactly `bash`. */
function workflowPipeFindings(repo: string, name: string): Finding[] {
  const file = `.github/workflows/${name}`;
  const read = readContainedRegularFile(repo, file, ".github");
  if ("error" in read) return [pipeBlock(file, `cannot be read: ${read.error}`)];
  let doc: unknown;
  try {
    doc = parseYaml(read.bytes.toString("utf8"));
  } catch (e) {
    return [pipeBlock(file, `does not parse: ${(e as Error).message}`)];
  }
  if (!isDict(doc)) return [pipeBlock(file, "is not a YAML mapping")];
  const shellOf = (d: unknown): unknown => (isDict(d) && isDict(d["defaults"]) && isDict(d["defaults"]["run"]) ? d["defaults"]["run"]["shell"] : undefined);
  const findings: Finding[] = [];
  for (const [id, job] of Object.entries(isDict(doc["jobs"]) ? doc["jobs"] : {})) {
    if (!isDict(job) || !Array.isArray(job["steps"])) continue;
    job["steps"].forEach((step: unknown, i) => {
      if (!isDict(step) || typeof step["run"] !== "string" || shellPipeLine(step["run"]) === undefined) return;
      if ((step["shell"] ?? shellOf(job) ?? shellOf(doc)) !== "bash") findings.push(pipeBlock(`${file}#jobs.${id}.steps[${i}]`, `a piped run step needs \`shell: bash\` (GitHub then adds -o pipefail); ${PIPE_HINT}`));
    });
  }
  return findings;
}

/** process.pipe_exit findings for <repo>'s scripts/*.sh, .github/workflows/*.{yml,yaml} and package.json. Never throws. */
export function repoPipeFindings(repo: string): Finding[] {
  const findings: Finding[] = [];
  const scripts = listed(repo, "scripts", (n) => n.endsWith(".sh"));
  findings.push(...scripts.findings, ...scripts.names.flatMap((n) => scriptPipeFinding(repo, n)));
  const workflows = listed(repo, ".github/workflows", (n) => /\.ya?ml$/.test(n));
  findings.push(...workflows.findings, ...workflows.names.flatMap((n) => workflowPipeFindings(repo, n)));
  const pkg = readContainedRegularFile(repo, PACKAGE_JSON, "");
  if ("error" in pkg) {
    if (pkg.code !== "ENOENT") findings.push(pipeBlock(PACKAGE_JSON, `cannot be read: ${pkg.error}`));
    return findings;
  }
  try {
    const scriptsOf = (JSON.parse(pkg.bytes.toString("utf8")) as Dict)["scripts"];
    for (const [name, cmd] of Object.entries(isDict(scriptsOf) ? scriptsOf : {}))
      if (typeof cmd === "string" && shellPipeLine(cmd) !== undefined) findings.push(pipeBlock(`package.json#scripts.${name}`, `npm runs scripts with sh; ${PIPE_HINT}`));
  } catch (e) {
    findings.push(pipeBlock(PACKAGE_JSON, `does not parse: ${(e as Error).message}`));
  }
  return findings;
}

/** W-221: an S2 rule module: manifest automated commands for any officina; the repository surfaces only in `<repo>/studio`. */
export function checkPipeExit(root: string, opts: RuleOpts): Finding[] {
  const findings: Finding[] = [];
  const probationes = isDict(opts.manifest) ? opts.manifest["probationes"] : undefined;
  for (const g of Array.isArray(probationes) ? probationes : []) {
    if (!isDict(g) || g["kind"] !== "automated" || g["command"] === undefined) continue;
    const where = `bisellium.yml#${str(g["id"]) ?? "?"}`;
    if (typeof g["command"] !== "string") findings.push(pipeBlock(where, "an automated command must be a string"));
    else if (shellPipeLine(g["command"]) !== undefined) findings.push(pipeBlock(where, `the automated command holds a pipeline (it runs under /bin/sh); ${PIPE_HINT}`));
  }
  if (opts.repo !== undefined && resolve(root) === resolve(opts.repo, "studio")) findings.push(...repoPipeFindings(opts.repo));
  return findings;
}
