/**
 * packages/cli/src/retro.ts — W-018 (4/4): `bisellium retro`. A cascade
 * ends with a retrospective that files lessons, not a hallway conversation
 * that evaporates. `draftRetro` is the pure(-ish) core: it validates the
 * input FIRST — `lesson.evidence` is a block rule, so evidence is required
 * and non-empty on every finding here too — and writes nothing at all if
 * that fails. Only once every finding's evidence is real does it write the
 * acta entry, one lesson stub per distinct finding class, and a petitio for
 * any class serious enough to need the Patron's attention.
 *
 * `runRetro` (Seam S1) is the self-parsing CLI entry point the integrator
 * wires in main.ts before the generic flag parser, same as
 * run/verify/talk/tick/new today.
 */
import { closeSync, constants, existsSync, lstatSync, openSync, readFileSync, readdirSync, realpathSync, writeFileSync, writeSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { parse as parseYaml } from "yaml";
import { isoWeek, parseFrontMatter, readManifest, rosterAt, sameSella } from "@bisellium/adapter-native";
import { EVENTS_LOG_REL } from "@bisellium/core";
import { WF, instant } from "@bisellium/schema";
import { readGateStatus } from "@bisellium/pipeline";
import { createNextRecord, ensureRealDirectory, existingRealDirectory, requireRealDirectory } from "@bisellium/commands/ids.js";
import { editOpusFrontMatter } from "@bisellium/commands/frontmatter.js";
import { conclusionProblem, patronDecisionProblem } from "@bisellium/commands/lifecycle.js";
import { concludedResearch, readContainedRegularFile, titleProblem, titleWordsProblem, utcTimestampProblem } from "@bisellium/commands/opus-model.js";
import { readLegacySigner, readSpecSeats, type SpecLogSource } from "@bisellium/commands/spec-seats.js";
import { LOG_MAX_BYTES, parseVerdictLog, readUiSpecPairing, type RecordedFinding } from "@bisellium/commands/verdict.js";
import { emitEvent, recordOwnerRefusal, safeItemPath } from "@bisellium/commands/writes.js";
import { newItem } from "./new.js";
import { mainWriter } from "./meanwhile.js";
import { RULE_IDS } from "./rules/ids.js";

export interface RetroFinding {
  class: string;
  where: string;
  /** Required, non-empty — same contract lesson.evidence enforces. */
  evidence: string[];
}
export interface RetroUsageAgent {
  label: string;
  /** Free-text role, e.g. "builder", "reviewer", "verifier" — matched by
   *  substring (case-insensitive) against /build/ and /review|verify|censor/
   *  to split "checking" tokens from "building" tokens. Not one of the
   *  manifest's fixed sella `kind`s on purpose: a retro's usage input comes
   *  from the cascade orchestrator, not from re-deriving it off the
   *  manifest. */
  role: string;
  model: string;
  tokens: number;
  minutes: number;
}
export interface RetroUsage {
  agents: RetroUsageAgent[];
  totalTokens: number;
  byModel: Record<string, number>;
  byRole: Record<string, number>;
  waste: { reruns: number; refused: number; fixRounds: number };
  /** Provider quota snapshot, passed straight through if given (W-007's
   *  provider status shape) — informational only, no computation depends
   *  on it today. */
  quota?: { id: string; usagePct?: number | null; status?: string }[];
}
export interface RetroInput {
  verifierIssues: number;
  reviewFindings: RetroFinding[];
  agents: { label: string; model: string; tokens: number; minutes: number }[];
  tests: number;
  fixRounds: number;
  mutationsCaught: number;
  /** Optional: when present, draftRetro adds a "## Usage" section (totals,
   *  checking/building ratio, tokens per opus, trend vs the previous
   *  retro, posture from the current aerarium). Absent entirely for a
   *  caller that doesn't track usage — no section, no behaviour change. */
  usage?: RetroUsage;
}
export interface RetroDraft {
  path: string;
  markdown: string;
  lessons: { path: string; markdown: string }[];
  /** Officina-relative paths of any petitiones filed to the Patron. */
  petitiones: string[];
}

const isExternal = (href: string): boolean => /^[a-z][a-z0-9+.-]*:\/\//i.test(href);

/** All existing lessons on disk, keyed by class, mapping to the (cascade,
 *  lesson-id, addressedBy) entries already filed — used for the recurrence
 *  computation so it sees history, not just this run's new lessons, and for
 *  the "## Addressed" section's target lookup. Never throws. */
function existingLessonsByClass(studioRoot: string): Map<string, { cascade: number; id: string; addressedBy?: string }[]> {
  const out = new Map<string, { cascade: number; id: string; addressedBy?: string }[]>();
  const dir = join(studioRoot, "lessons");
  let files: string[] = [];
  try {
    files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".md")) : [];
  } catch {
    files = [];
  }
  for (const f of files) {
    const lessonFile = readContainedRegularFile(studioRoot, `lessons/${f}`, "lessons");
    if ("error" in lessonFile) continue;
    const raw = lessonFile.bytes.toString("utf8");
    const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(raw);
    if (!m) continue;
    const classMatch = /^class:\s*"?([^"\n]+)"?\s*$/m.exec(m[1]!);
    const idMatch = /^id:\s*"?([^"\n]+)"?\s*$/m.exec(m[1]!);
    const cascadeMatch = /^cascade:\s*(\d{1,15})\s*$/m.exec(m[1]!);
    const addressedByMatch = /^addressed_by:\s*"?([^"\n]+)"?\s*$/m.exec(m[1]!);
    if (!classMatch || !cascadeMatch) continue;
    const cls = classMatch[1]!.trim();
    const cascade = Number(cascadeMatch[1]);
    const id = idMatch ? idMatch[1]!.trim() : f.replace(/\.md$/, "");
    const addressedBy = addressedByMatch ? addressedByMatch[1]!.trim() : undefined;
    if (!out.has(cls)) out.set(cls, []);
    out.get(cls)!.push({ cascade, id, ...(addressedBy ? { addressedBy } : {}) });
  }
  return out;
}

/** The first non-empty `addressedBy` among a class's existing (on-disk)
 *  lessons, in `existingLessonsByClass` insertion order — undefined when no
 *  existing lesson of that class names one. Never validates the value: a
 *  typo or a dangling id is `lesson.addressed_by`'s job (rules/process.ts),
 *  which blocks before a retro would ever read it. */
function addressedTarget(existingByClass: Map<string, { cascade: number; id: string; addressedBy?: string }[]>, cls: string): string | undefined {
  for (const entry of existingByClass.get(cls) ?? []) if (entry.addressedBy) return entry.addressedBy;
  return undefined;
}

/** Classifies an `addressed_by` target: an opus or a decision by what exists
 *  on disk, a rule by `RULE_IDS` (W-060: a typo or a deleted opus is no rule,
 *  it is `"unresolvable"`), and, for an opus target, reads its `state:` with
 *  the same regex style `existingLessonsByClass` already uses.
 *
 *  `target` is a raw front-matter capture (`[^"\n]+`), never validated —
 *  P-007's containment-helper decree applies: both lookups go through
 *  `safeItemPath` (packages/commands/src/writes.ts), so a `../` (or any
 *  other id `safeItemPath` rejects) never reaches a filesystem read outside
 *  `studioRoot` and classifies as `"unresolvable"` — the caller treats that
 *  exactly like "no target at all" (still unaddressed, still files its
 *  petitio). Never throws. */
function classifyAddressedTarget(studioRoot: string, target: string): { kind: "opus" | "decision" | "rule" | "unresolvable"; state?: string } {
  const opusPath = safeItemPath(join(studioRoot, "opera"), target);
  const decisionPath = safeItemPath(join(studioRoot, "decisions"), target);
  if (typeof opusPath !== "string" || typeof decisionPath !== "string") return { kind: "unresolvable" };
  // physical containment too (W-137 round 1): a symlinked record is no record, so it is read through the contained reader
  const opus = readContainedRegularFile(studioRoot, relative(studioRoot, opusPath).split(sep).join("/"), "opera");
  if (!("error" in opus)) {
    const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(opus.bytes.toString("utf8"));
    const stateMatch = m ? /^state:\s*"?([^"\n]+)"?\s*$/m.exec(m[1]!) : null;
    return { kind: "opus", state: stateMatch ? stateMatch[1]!.trim() : "unknown" };
  }
  if (!("error" in readContainedRegularFile(studioRoot, relative(studioRoot, decisionPath).split(sep).join("/"), "decisions"))) return { kind: "decision" };
  return RULE_IDS.has(target) ? { kind: "rule" } : { kind: "unresolvable" };
}

/** Case-insensitive substring match of a finding class inside a decision's
 *  `kill_when` text — the pruning-candidate heuristic documented in
 *  docs/ADOPTION.md next to draftRetro. Decisions are read only, never
 *  edited: pruning candidates are listed for the Patron to act on. */
function pruningCandidates(studioRoot: string, classes: string[]): { id: string; path: string; killWhen: string }[] {
  const out: { id: string; path: string; killWhen: string }[] = [];
  const dir = join(studioRoot, "decisions");
  let files: string[] = [];
  try {
    files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".md")).sort() : [];
  } catch {
    files = [];
  }
  for (const f of files) {
    const decisionFile = readContainedRegularFile(studioRoot, `decisions/${f}`, "decisions");
    if ("error" in decisionFile) continue;
    const raw = decisionFile.bytes.toString("utf8");
    const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(raw);
    if (!m) continue;
    const idMatch = /^id:\s*"?([^"\n]+)"?\s*$/m.exec(m[1]!);
    const killMatch = /^kill_when:\s*"?([^\n]*?)"?\s*$/m.exec(m[1]!);
    if (!idMatch || !killMatch) continue;
    const killWhen = killMatch[1]!.trim();
    if (!killWhen) continue;
    const lower = killWhen.toLowerCase();
    if (classes.some((c) => lower.includes(c.toLowerCase())))
      out.push({ id: idMatch[1]!.trim(), path: `decisions/${f}`, killWhen });
  }
  return out;
}

/** Same 4-band thresholds adapters/native/src/index.ts's own (unexported)
 *  `posture()` uses — duplicated here rather than importing a private
 *  helper across a package boundary; kept in sync by inspection since both
 *  are tiny and stable. */
function posture(allowance: number | undefined, burn: number | undefined): "ok" | "conserve" | "closeout" | "limited" | "unknown" {
  if (allowance === undefined || burn === undefined) return "unknown";
  const r = burn / allowance;
  if (r >= 1) return "limited";
  if (r >= 0.85) return "closeout";
  if (r >= 0.6) return "conserve";
  return "ok";
}

/** Reads aerarium/<isoWeek(now)>.yml (never throws) and reports, for every
 *  collegium it declares an allowance for, this cascade's own usage.totalTokens
 *  against that allowance — a simple, honestly-labelled approximation (this
 *  cascade's spend vs. the period's per-collegium allowance), not the
 *  cumulative all-time burn `bisellium budget`/adapters/native compute from
 *  the full event log, which draftRetro has no index/store handle to query. */
function posturesFromCurrentAerarium(studioRoot: string, now: Date, totalTokens: number): { collegium: string; posture: string; allowance: number; period: string }[] {
  const period = isoWeek(now);
  const path = join(studioRoot, "aerarium", `${period}.yml`);
  let doc: unknown;
  try {
    if (!existsSync(path)) return [];
    const aerariumFile = readContainedRegularFile(studioRoot, `aerarium/${period}.yml`, "aerarium");
    if ("error" in aerariumFile) return [];
    doc = parseYaml(aerariumFile.bytes.toString("utf8"));
  } catch {
    return [];
  }
  if (typeof doc !== "object" || doc === null) return [];
  const collegia = (doc as Record<string, unknown>)["collegia"];
  if (typeof collegia !== "object" || collegia === null) return [];
  const out: { collegium: string; posture: string; allowance: number; period: string }[] = [];
  for (const [id, v] of Object.entries(collegia as Record<string, unknown>)) {
    if (typeof v !== "object" || v === null) continue;
    const allowance = (v as Record<string, unknown>)["stipendium_tokens"];
    if (typeof allowance !== "number") continue;
    out.push({ collegium: id, posture: posture(allowance, totalTokens), allowance, period });
  }
  return out.sort((a, b) => a.collegium.localeCompare(b.collegium));
}

/** Finds the highest-numbered retro acta strictly before `cascade` (by
 *  filename, `acta/<date>-retro-<N>.md`) and pulls its "Total tokens: N"
 *  line back out of its own Usage section — the only signal a prior
 *  retro's markdown carries forward, deliberately not a second data store. */
function previousRetroTotalTokens(studioRoot: string, cascade: number): { cascadeNumber: number; totalTokens: number } | undefined {
  const dir = join(studioRoot, "acta");
  let files: string[] = [];
  try {
    files = existsSync(dir) ? readdirSync(dir) : [];
  } catch {
    files = [];
  }
  let best: { cascadeNumber: number; file: string } | undefined;
  const re = /-retro-(\d{1,15})\.md$/;
  for (const f of files) {
    const m = re.exec(f);
    if (!m) continue;
    const n = Number(m[1]);
    if (n < cascade && (best === undefined || n > best.cascadeNumber)) best = { cascadeNumber: n, file: f };
  }
  if (!best) return undefined;
  const retroFile = readContainedRegularFile(studioRoot, `acta/${best.file}`, "acta");
  if ("error" in retroFile) return undefined;
  const raw = retroFile.bytes.toString("utf8");
  // W-334: the complete generated `- Total tokens: <n>` line, n of 1 to 15 digits: `Total tokens: 12x` is absent, never 12
  const m = /^- Total tokens: (\d{1,15})[ \t\r]*$/m.exec(raw);
  if (!m) return undefined;
  return { cascadeNumber: best.cascadeNumber, totalTokens: Number(m[1]) };
}

/** Builds the "## Usage" section's lines, or [] when `usage` is absent —
 *  the caller (draftRetro) splices this in only when non-empty, so an
 *  existing caller that never supplies usage sees byte-identical output
 *  to before this field existed. */
function usageSection(studioRoot: string, cascade: number, usage: RetroUsage | undefined, now: Date): string[] {
  if (!usage) return [];

  const byModelLine = Object.entries(usage.byModel).sort(([a], [b]) => a.localeCompare(b)).map(([m, t]) => `${m}: ${t}`).join(", ") || "(none)";
  const byRoleLine = Object.entries(usage.byRole).sort(([a], [b]) => a.localeCompare(b)).map(([r, t]) => `${r}: ${t}`).join(", ") || "(none)";

  // Checking/building ratio: Opus verify+review tokens ÷ builder tokens —
  // "checking" and "building" are read off each agent's role (substring
  // match, case-insensitive), not off the model name, since a builder can
  // run on Opus too (studio/bisellium.yml's producer/eng-lead/architect do).
  const checkingTokens = usage.agents.filter((a) => /review|verify|censor/i.test(a.role)).reduce((s, a) => s + a.tokens, 0);
  const buildingAgents = usage.agents.filter((a) => /build/i.test(a.role));
  const buildingTokens = buildingAgents.reduce((s, a) => s + a.tokens, 0);
  const ratioLine = buildingTokens > 0 ? (checkingTokens / buildingTokens).toFixed(2) : "n/a (no building-role tokens)";

  // Tokens per opus: this cascade model runs one builder per opus (D-012),
  // so the building-role agent count is the opus count; falls back to the
  // total agent count if no agent's role reads as "building" at all.
  const opusCount = buildingAgents.length > 0 ? buildingAgents.length : Math.max(1, usage.agents.length);
  const tokensPerOpus = Math.round(usage.totalTokens / opusCount);

  const prev = previousRetroTotalTokens(studioRoot, cascade);
  const trendLine =
    prev === undefined
      ? "no prior retro found for comparison"
      : prev.totalTokens === 0
        ? `cascade ${prev.cascadeNumber} reported 0 tokens — no percentage trend`
        : (() => {
            const pct = ((usage.totalTokens - prev.totalTokens) / prev.totalTokens) * 100;
            const sign = pct >= 0 ? "+" : "";
            return `${sign}${pct.toFixed(1)}% vs cascade ${prev.cascadeNumber} (${prev.totalTokens} → ${usage.totalTokens})`;
          })();

  const postures = posturesFromCurrentAerarium(studioRoot, now, usage.totalTokens);
  const postureLines = postures.length
    ? postures.map((p) => `${p.collegium}: ${p.posture} (this cascade ${usage.totalTokens} / ${p.allowance} tokens, ${p.period})`)
    : ["(no aerarium on record for the current period)"];

  return [
    "## Usage",
    "",
    `- Total tokens: ${usage.totalTokens}`,
    `- By model: ${byModelLine}`,
    `- By role: ${byRoleLine}`,
    `- Checking/building ratio: ${ratioLine}`,
    `- Tokens per opus: ${tokensPerOpus} (opera basis: ${opusCount})`,
    `- Waste: ${usage.waste.reruns} rerun(s), ${usage.waste.refused} refusal(s), ${usage.waste.fixRounds} fix round(s)`,
    `- Trend vs previous retro: ${trendLine}`,
    "- Posture:",
    ...postureLines.map((l) => `  - ${l}`),
    "",
  ];
}

/** W-700: a finding's `where` as its lesson line: each run of control characters read as one space, trimmed. */
const findingText = (where: string): string => where.replace(/[\u0000-\u001f\u007f-\u009f]+/g, " ").trim();

/**
 * Validates `input`, then writes the retro's acta entry, one lesson per
 * distinct finding class carrying each finding's text (W-700), and a petitio per class serious enough to
 * need the Patron. Throws (nothing written) if any finding's `where` is
 * absent, not a string or blank (W-700), or its evidence is
 * empty or points at a href that doesn't exist under `studioRoot` — naming
 * the offending class, exactly the shape `lesson.evidence` itself blocks.
 */
export function draftRetro(studioRoot: string, cascade: number, input: RetroInput, now: Date): RetroDraft {
  // ---- validate first: nothing is written until every finding passes -----
  for (const f of input.reviewFindings) {
    // W-700: the finding's text is what its lesson carries, so an absent, non-string or blank `where` refuses the draft
    if (typeof f.where !== "string" || findingText(f.where) === "")
      throw new Error(`retro: finding class "${f.class}" has no where text — refusing to file a lesson with no finding in it`);
    if (!Array.isArray(f.evidence) || f.evidence.length === 0)
      throw new Error(`retro: finding class "${f.class}" has empty evidence — refusing to file a lesson with no evidence`);
    for (const href of f.evidence) {
      if (isExternal(href)) continue;
      let ok = false;
      try {
        ok = existsSync(join(studioRoot, href));
      } catch {
        ok = false;
      }
      if (!ok) throw new Error(`retro: finding class "${f.class}" evidence "${href}" not found under the officina (dead link)`);
    }
  }

  // ---- group findings by class, deterministically (sorted) ---------------
  const classesInOrder = [...new Set(input.reviewFindings.map((f) => f.class))].sort();
  const findingsByClass = new Map<string, RetroFinding[]>();
  for (const f of input.reviewFindings) {
    if (!findingsByClass.has(f.class)) findingsByClass.set(f.class, []);
    findingsByClass.get(f.class)!.push(f);
  }

  const dateStr = now.toISOString().slice(0, 10);

  // ---- lessons: one stub per distinct class, evidence = union of hrefs ----
  const existingByClass = existingLessonsByClass(studioRoot);
  const lessons: { path: string; markdown: string; id: string; class: string }[] = [];
  for (const cls of classesInOrder) {
    const findings = findingsByClass.get(cls)!;
    const evidence = [...new Set(findings.flatMap((f) => f.evidence))];
    let markdown = "";
    const { id } = createNextRecord(studioRoot, "lessons", "L", (candidate) => {
      markdown = [
        "---",
        `id: ${JSON.stringify(candidate)}`,
        `at: ${now.toISOString()}`,
        `class: ${JSON.stringify(cls)}`,
        `evidence: ${JSON.stringify(evidence)}`,
        `cascade: ${cascade}`,
        "---",
        `Filed by \`bisellium retro --cascade ${cascade}\`. ${findings.length} finding(s) in this cascade.`,
        "",
        // W-700: the finding text itself, one line each, control characters as spaces
        ...findings.map((f) => `- ${findingText(f.where)}`),
        "",
      ].join("\n");
      return markdown;
    });
    lessons.push({ path: `lessons/${id}.md`, markdown, id, class: cls });
  }

  // ---- recurrence: same class, >=2 distinct cascades, >=2 distinct lessons
  // (existing history + what this run is about to file).
  const recurrence: { class: string; cascades: number[] }[] = [];
  for (const cls of classesInOrder) {
    const history = [...(existingByClass.get(cls) ?? []), { cascade, id: lessons.find((l) => l.class === cls)!.id }];
    const distinctCascades = [...new Set(history.map((h) => h.cascade))];
    const distinctIds = new Set(history.map((h) => h.id));
    if (distinctCascades.length >= 2 && distinctIds.size >= 2) recurrence.push({ class: cls, cascades: distinctCascades.sort((a, b) => a - b) });
  }
  const recurrentClasses = new Set(recurrence.map((r) => r.class));

  // ---- proposals: a recurring class not yet addressed is a blocking-rule/
  // lex-wording proposal (files a petitio); a one-off is advisory, adopted
  // alone. A recurring class that already names what addresses it (any
  // existing lesson's `addressed_by`) files no petitio at all — re-filing
  // one for work already open, accepted or ruled-on is the duplication this
  // opus exists to end. It appears under "## Addressed" instead.
  const petitiones: string[] = [];
  const proposals: { class: string; kind: "adopt-alone" | "petitio"; petitioPath?: string }[] = [];
  for (const cls of classesInOrder) {
    if (recurrentClasses.has(cls)) {
      const targetForProposal = addressedTarget(existingByClass, cls);
      // An unresolvable (e.g. path-traversal) target is never "addressed":
      // the class still needs the Patron's attention, so it still files.
      if (targetForProposal !== undefined && classifyAddressedTarget(studioRoot, targetForProposal).kind !== "unresolvable") continue;
      const { id: pid } = createNextRecord(studioRoot, "petitiones", "P", (candidate) =>
        [
          "---",
          `id: ${JSON.stringify(candidate)}`,
          "from: qa-lead",
          "to: patron",
          "state: needs_you",
          `opened: ${now.toISOString()}`,
          "---",
          `Recurring finding class "${cls}" (cascade ${cascade} retro). Proposing a blocking rule or lex amendment — see the retro for detail.`,
          "",
        ].join("\n"),
      );
      const ppath = `petitiones/${pid}.md`;
      petitiones.push(ppath);
      proposals.push({ class: cls, kind: "petitio", petitioPath: ppath });
    } else if (classesInOrder.length > 0) {
      proposals.push({ class: cls, kind: "adopt-alone" });
    }
  }

  // ---- addressed: every recurrent class this cascade saw, its target (if
  // any) and, for an opus target, its current state — the periodic
  // exception review a class accepted in one cascade gets read aloud again
  // in the next.
  const addressedLines: string[] = recurrence.length
    ? recurrence.map(({ class: cls }) => {
        const target = addressedTarget(existingByClass, cls);
        if (target === undefined) return `- "${cls}" → nothing yet`;
        const { kind, state } = classifyAddressedTarget(studioRoot, target);
        if (kind === "unresolvable") return `- "${cls}" → nothing yet`;
        return kind === "opus" ? `- "${cls}" → ${target} (opus, ${state})` : `- "${cls}" → ${target} (${kind})`;
      })
    : ["- (none — no class recurs across two or more cascades yet)"];

  // ---- pruning candidates: decisions whose kill_when mentions a class
  // this cascade actually saw — listed, never edited.
  const pruning = pruningCandidates(studioRoot, classesInOrder);

  // ---- the retro doc itself ------------------------------------------------
  const title = `Retrospectio ${cascade}`;
  const lines: string[] = [
    "---",
    `author: qa-lead`,
    `kind: decision`,
    `title: ${JSON.stringify(title)}`,
    `at: ${now.toISOString()}`,
    "---",
    `# ${title}`,
    "",
    "## Numbers",
    "",
    `- Verifier issues: ${input.verifierIssues}`,
    `- Tests: ${input.tests}`,
    `- Fix rounds: ${input.fixRounds}`,
    `- Mutations caught: ${input.mutationsCaught}`,
    "- Agents:",
    ...(input.agents.length
      ? input.agents.map((a) => `  - ${a.label} (${a.model}): ${a.tokens} tokens, ${a.minutes} min`)
      : ["  - (none recorded)"]),
    "",
    "## Findings by class",
    "",
    ...(classesInOrder.length
      ? classesInOrder.map((c) => `- ${c}: ${findingsByClass.get(c)!.length}`)
      : ["- (no findings this cascade)"]),
    "",
    "## Lessons filed",
    "",
    ...(lessons.length ? lessons.map((l) => `- ${l.id} (${l.class}) → ${l.path}`) : ["- (none)"]),
    "",
    "## Recurrence",
    "",
    ...(recurrence.length
      ? recurrence.map((r) => `- "${r.class}" recurs across cascades ${r.cascades.join(", ")}`)
      : ["- no class recurs across two or more cascades yet"]),
    "",
    "## Addressed",
    "",
    ...addressedLines,
    "",
    "## Proposals",
    "",
    ...(proposals.length
      ? proposals.map((p) =>
          p.kind === "adopt-alone"
            ? `- "${p.class}": advisory rule — adopt alone`
            : `- "${p.class}": blocking-rule/lex-wording change — petitio filed at ${p.petitioPath}`,
        )
      : ["- (none)"]),
    "",
    "## Pruning candidates",
    "",
    ...(pruning.length
      ? pruning.map((d) => `- ${d.id} (${d.path}): kill_when — "${d.killWhen}"`)
      : ["- (none — no decision's kill_when matches this cascade's findings)"]),
    "",
    ...usageSection(studioRoot, cascade, input.usage, now),
  ];
  const markdown = lines.join("\n");

  const actaDir = ensureRealDirectory(studioRoot, "acta");
  const actaPath = `acta/${dateStr}-retro-${cascade}.md`;
  writeFileSync(join(actaDir, basename(actaPath)), markdown);

  return { path: actaPath, markdown, lessons: lessons.map((l) => ({ path: l.path, markdown: l.markdown })), petitiones };
}

// ---------------------------------------------------------------------------
// W-137 — `retro --opus`: the retro is a required step after done (D-039).
//
// Every record this mode reads has ONE named domain and ONE function that
// rejects anything outside it, failing the whole retro closed (W-161):
//   verdict logs + reds  -> readOpusVerdicts     the opus record  -> readOpus
//   lessons              -> readLessonClasses     the retro setting -> readRetroSetting
//   retro actas          -> retroFiled            the triage       -> parseTriage
// `owedRetros` is the one reader of the setting and of retro-filed status.
// ---------------------------------------------------------------------------

type Dict = Record<string, unknown>;
type Refusal = { error: string };
export { parseVerdictLog, type RecordedFinding };
const isDict = (v: unknown): v is Dict => typeof v === "object" && v !== null && !Array.isArray(v);
const isRefusal = (v: unknown): v is Refusal => isDict(v) && typeof v["error"] === "string";
const OPUS_ID = /^W-[0-9]+$/;
const CLASS_RE = /^[a-z][a-z0-9-]*×\S+$/;

interface Verdicts {
  /** every log and red read, officina-relative and sorted */
  sources: string[];
  findings: RecordedFinding[];
}

/** One recorded log, read through the contained reader and judged by `parseVerdictLog`, unless `signedBy` signed it (W-253: a signature is read, not judged). */
function readVerdictLog(root: string, id: string, rel: string, signedBy?: string): { findings: RecordedFinding[] } | Refusal {
  const file = readContainedRegularFile(root, rel, "ci", LOG_MAX_BYTES);
  if ("error" in file) return { error: `${rel}: ${file.error}` };
  const text = file.bytes.toString("utf8");
  if (signedBy !== undefined && sameSella(rosterAt(root), headerBlock(text).get("sella"), signedBy)) return { findings: [] };
  const parsed = parseVerdictLog(text, id, rel);
  return "error" in parsed ? parsed : { findings: parsed.findings };
}

/** The verdict logs and reds of one opus (D-039 §2), or the first record outside the domain. */
export function readOpusVerdicts(root: string, id: string): Verdicts | Refusal {
  if (!OPUS_ID.test(id)) return { error: `${id}: not an opus id` };
  const opus = readOpus(root, id);
  if (isRefusal(opus)) return opus;
  const magister = designMagister(root, opus["kind"]);
  if (isRefusal(magister)) return magister;
  const sources: string[] = [];
  const findings: RecordedFinding[] = [];
  const ci = join(root, "ci");
  const names = existsSync(ci) ? readdirSync(ci).sort() : [];
  for (const name of names) {
    const prefix = [`${id}-review-`, `${id}-spec-`].find((p) => name.startsWith(p));
    if (prefix === undefined) continue;
    if (!/^[1-9]\d*\.log$/.test(name.slice(prefix.length))) return { error: `ci/${name}: a verdict log is named ${prefix}<n>.log, n a positive integer with no leading zero` };
    const read = readVerdictLog(root, id, `ci/${name}`, prefix.endsWith("-spec-") ? magister.design : undefined);
    if (isRefusal(read)) return read;
    sources.push(`ci/${name}`);
    findings.push(...read.findings);
  }
  const redDir = join(ci, "reds", id);
  for (const name of existsSync(redDir) ? readdirSync(redDir).sort() : []) {
    if (!/^\d\d\.log$/.test(name)) return { error: `ci/reds/${id}/${name}: a red is named NN.log (two digits)` };
    const file = readContainedRegularFile(root, `ci/reds/${id}/${name}`, "ci", LOG_MAX_BYTES);
    if ("error" in file) return { error: `ci/reds/${id}/${name}: ${file.error}` };
    sources.push(`ci/reds/${id}/${name}`);
  }
  return { sources, findings };
}


// ---------------------------------------------------------------------------
// W-215: how many rounds each review sequence took, measured from the committed verdict logs. One reader, used by
// `retro --opus` and `scripts/review-rounds.mjs`; a record outside its domain is an error, never a zero.
// ---------------------------------------------------------------------------

/** One opus's review rounds: the counts `## Review rounds` prints on its `this opus` line. */
export interface OpusReviewRounds {
  spec: number;
  specFailed: number;
  build: number;
  buildFailed: number;
  /** rounds per handoff run (a run ends at each passed log) */
  handoff: number[];
  /** disputed findings, as the author's `## Rebuttal` lines count them */
  rebuttals: number;
  /** findings ruled withdrawn in their own round */
  withdrawn: number;
  /** earlier findings a later round marked reversed */
  reversed: number;
  sessions: "none" | "kept" | `replaced ${number}`;
}

type RoundLog = { opus: string; phase: "spec" | "review" | "handoff"; n: number; outcome: string; session: boolean; reason: boolean; text: string };

/** `.1f` as Python prints it (the baseline's), which rounds an exact tie to even where `toFixed` rounds it up. */
const oneDecimal = (x: number): string => {
  const t = x * 10;
  return (t % 1 === 0.5 ? (Math.floor(t) % 2 === 0 ? Math.floor(t) : Math.ceil(t)) / 10 : x).toFixed(1);
};
const meanOf = (xs: number[]): number | undefined => (xs.length === 0 ? undefined : xs.reduce((a, b) => a + b, 0) / xs.length);
const meanText = (xs: number[]): string => (xs.length === 0 ? "n/a" : oneDecimal(meanOf(xs)!));
const verdict = (x: number | undefined, limit: number): string => (x === undefined ? "n/a" : x <= limit ? "PASS" : "MISS");

/** The header block of a log (the lines before the first empty line), the first occurrence of each key. */
function headerBlock(text: string): Map<string, string> {
  const block = new Map<string, string>();
  for (const line of text.split("\n")) {
    if (line === "") break;
    const m = /^# ([a-z_]+): (.*)$/.exec(line);
    if (m !== null && !block.has(m[1]!)) block.set(m[1]!, m[2]!);
  }
  return block;
}

/** The design magister, whose spec logs are signatures and not reviews: none declared means every spec log is a review. */
function designMagister(root: string, kind?: unknown): { design: string | undefined } | Refusal {
  try {
    const manifest = readManifest(root);
    const collegia: unknown = (manifest as unknown as Dict)["collegia"];
    const rows = (Array.isArray(collegia) ? collegia : []).filter((c): c is Dict => isDict(c) && c["id"] === "design");
    if (rows.length > 1) return { error: `bisellium.yml: the design collegium is declared ${rows.length} times; exactly one row names the magister` };
    const magister = rows[0]?.["magister"];
    if (rows.length === 1 && (typeof magister !== "string" || magister === "")) return { error: "bisellium.yml: the design collegium declares no magister" };
    // W-704 (W-590): a legacy-route spec log is the legacy signer's signature when spec_seats.legacy_signer is set; a bad one
    // refuses the measure before any other seat is read
    const legacy = readLegacySigner(manifest);
    if (legacy !== undefined && "error" in legacy) return legacy;
    if (kind === "ui") {
      const ui = readUiSpecPairing(manifest);
      if (isRefusal(ui)) return ui;
      if (ui.pairing !== undefined) return { design: ui.pairing.signer };
    }
    if (legacy !== undefined) return { design: legacy.signer };
    return { design: typeof magister === "string" ? magister : undefined };
  } catch (e) {
    return { error: `bisellium.yml: ${(e as Error).message.split("\n")[0]}` };
  }
}

/** W-699 (spec review r4 #1): the officina's spec logs for `readSpecSeats`, through the contained reader; an unlistable ci/ lists nothing. */
function specLogSource(root: string): SpecLogSource {
  return {
    read: (rel) => {
      const file = readContainedRegularFile(root, rel, "ci", LOG_MAX_BYTES);
      return "error" in file ? undefined : file.bytes.toString("utf8");
    },
    list: (dir) => {
      try {
        return readdirSync(join(root, dir));
      } catch {
        return [];
      }
    },
  };
}

/**
 * W-699 (spec review r4 #1): the seat whose spec logs of `id` are signatures, by the one route `next` and `verdict` trust:
 * with `bisellium.yml#spec_seats`, the signer of the opus's collegium (an opus whose first spec log is before `since`, and a
 * `kind: ui` opus, keep the legacy route); every other opus, and an opus with no readable record, the design magister. A
 * `spec_seats` setting `readSpecSeats` refuses refuses the measure too, as it holds `next` at spec.
 */
function specSigner(root: string, id: string, record: Dict | Refusal): { design: string | undefined } | Refusal {
  if (isRefusal(record)) return designMagister(root);
  let manifest: unknown;
  try {
    manifest = readManifest(root);
  } catch (e) {
    return { error: `bisellium.yml: ${(e as Error).message.split("\n")[0]}` };
  }
  const seats = readSpecSeats(manifest, id, record, specLogSource(root));
  if ("error" in seats) return { error: seats.error };
  return seats.route === "collegium" ? { design: seats.signer } : designMagister(root, record["kind"]);
}

/**
 * Every `ci/W-<n>-(spec|review|handoff)-<m>.log` of an officina, re-measured (W-215): the table `rounds.txt` held at the
 * baseline (master 36ca84cb), then totals, the before and after lines and the targets. A sequence (opus, phase) with any
 * `# session:` is after; each log carrying `# session:` also parses with `parseVerdictLog`, every other is read by its header block only.
 */
export function reviewRounds(root: string): { lines: string[]; opus: Map<string, OpusReviewRounds>; skipped: Map<string, number> } | Refusal {
  let names: string[] = [];
  try {
    names = readdirSync(join(root, "ci")).sort();
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") return { error: `ci/: ${(e as Error).message.split("\n")[0]}` };
  }
  const logs: RoundLog[] = [];
  const tabled = new Set<string>();
  const signed: { opus: string; n: number }[] = [];
  for (const name of names) {
    const m = /^(W-\d+)-(spec|review|handoff)-(\d{1,15})\.log$/.exec(name);
    if (m === null) continue;
    const file = readContainedRegularFile(root, `ci/${name}`, "ci", LOG_MAX_BYTES);
    if ("error" in file) return { error: `ci/${name}: ${file.error}` };
    const text = file.bytes.toString("utf8");
    const h = headerBlock(text);
    const phase = m[2] as RoundLog["phase"];
    // the table lists every opus with a spec or review log, signature logs included
    if (phase !== "handoff") tabled.add(m[1]!);
    // W-348: each kind's signer is a signature, not a review round; W-699: the signer is the one `readSpecSeats` names, as next and verdict
    // read it. A historical fixture with no readable record keeps the design-magister fallback; reviewRounds did not previously require an opus record.
    if (phase === "spec") {
      const record = readOpus(root, m[1]!);
      const signer = specSigner(root, m[1]!, record);
      if (isRefusal(signer)) return signer;
      if (signer.design !== undefined && sameSella(rosterAt(root), h.get("sella"), signer.design)) {
        signed.push({ opus: m[1]!, n: Number(m[3]) });
        continue;
      }
    }
    logs.push({ opus: m[1]!, phase, n: Number(m[3]), outcome: h.get("outcome") ?? "", session: h.has("session"), reason: h.has("session_reason"), text });
  }
  const after = new Set(logs.filter((l) => l.session).map((l) => `${l.opus} ${l.phase}`));
  const opus = new Map<string, OpusReviewRounds>();
  const of = (id: string): OpusReviewRounds => {
    const have = opus.get(id) ?? { spec: 0, specFailed: 0, build: 0, buildFailed: 0, handoff: [], rebuttals: 0, withdrawn: 0, reversed: 0, sessions: "none" as OpusReviewRounds["sessions"] };
    opus.set(id, have);
    return have;
  };
  for (const id of tabled) of(id);
  const replaced = new Map<string, number>();
  const sessioned = new Set<string>();
  for (const l of logs) {
    const o = of(l.opus);
    if (l.phase === "spec") (o.spec++, l.outcome === "failed" && o.specFailed++);
    else if (l.phase === "review") (o.build++, l.outcome === "failed" && o.buildFailed++);
    if (l.session) sessioned.add(l.opus);
    if (l.reason) replaced.set(l.opus, (replaced.get(l.opus) ?? 0) + 1);
    // only a sessioned log carries the exchange; a sessionless one in an after sequence is counted from its header
    if (!l.session) continue;
    const rel = `ci/${l.opus}-${l.phase}-${l.n}.log`;
    const parsed = parseVerdictLog(l.text, l.opus, rel);
    if (isRefusal(parsed)) return parsed;
    o.rebuttals += parsed.rebuttal.length;
    o.withdrawn += parsed.findings.filter((f) => f.withdrawn).length;
    o.reversed += parsed.earlier.filter((e) => e.status === "reversed").length;
  }
  // W-699 (D-246): a signature past round 1 with no reviewer spec round after it stood with a review: a skipped review
  const skipped = new Map<string, number>();
  for (const s of signed) if (s.n > 1 && !logs.some((l) => l.opus === s.opus && l.phase === "spec" && l.n > s.n)) skipped.set(s.opus, (skipped.get(s.opus) ?? 0) + 1);
  for (const [id, o] of opus) o.sessions = !sessioned.has(id) ? "none" : replaced.has(id) ? `replaced ${replaced.get(id)!}` : "kept";

  // handoff runs: the logs of one opus in round order, a run ending at each passed log (a trailing failed run still counts)
  const runs = (id: string): number[] => {
    const out: number[] = [];
    let open = 0;
    for (const l of logs.filter((x) => x.opus === id && x.phase === "handoff").sort((a, b) => a.n - b.n)) {
      open++;
      if (l.outcome === "passed") (out.push(open), (open = 0));
    }
    return open > 0 ? [...out, open] : out;
  };
  for (const [id, o] of opus) o.handoff = runs(id);

  const ids = [...opus.keys()].sort((a, b) => Number(a.slice(2)) - Number(b.slice(2)));
  const withSpec = ids.filter((id) => opus.get(id)!.spec > 0);
  const withBuild = ids.filter((id) => opus.get(id)!.build > 0);
  const max = (xs: number[]): number => Math.max(0, ...xs);
  const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
  const lines = [
    "opus spec_reviews spec_failed build_reviews build_failed",
    ...ids.filter((id) => tabled.has(id)).map((id) => `${id} ${opus.get(id)!.spec} ${opus.get(id)!.specFailed} ${opus.get(id)!.build} ${opus.get(id)!.buildFailed}`),
    "",
    `opera with spec reviews: ${withSpec.length}; mean spec reviews ${meanText(withSpec.map((id) => opus.get(id)!.spec))}; max ${max(withSpec.map((id) => opus.get(id)!.spec))}`,
    `opera with build reviews: ${withBuild.length}; mean build reviews ${meanText(withBuild.map((id) => opus.get(id)!.build))}; max ${max(withBuild.map((id) => opus.get(id)!.build))}`,
    `totals: spec reviews ${sum(ids.map((id) => opus.get(id)!.spec))} rounds, ${sum(ids.map((id) => opus.get(id)!.specFailed))} failed; build reviews ${sum(ids.map((id) => opus.get(id)!.build))} rounds, ${sum(ids.map((id) => opus.get(id)!.buildFailed))} failed`,
  ];
  // before: sequences with no reviewer session; after: sequences with one
  const rounds = (phase: "spec" | "review", wantAfter: boolean): number[] =>
    ids.map((id) => ({ id, n: opus.get(id)![phase === "spec" ? "spec" : "build"] })).filter((x) => x.n > 0 && after.has(`${x.id} ${phase}`) === wantAfter).map((x) => x.n);
  const handoffRuns = (wantAfter: boolean): number[] => ids.filter((id) => after.has(`${id} handoff`) === wantAfter).flatMap((id) => opus.get(id)!.handoff);
  const [beforeSpec, beforeBuild, afterSpec, afterBuild] = [rounds("spec", false), rounds("review", false), rounds("spec", true), rounds("review", true)];
  const afterRuns = handoffRuns(true);
  const long = afterRuns.filter((n) => n > 1).length;
  const [rebuttals, withdrawn, reversed] = [sum(ids.map((id) => opus.get(id)!.rebuttals)), sum(ids.map((id) => opus.get(id)!.withdrawn)), sum(ids.map((id) => opus.get(id)!.reversed))];
  lines.push(
    `before (no reviewer session): spec mean ${meanText(beforeSpec)} over ${beforeSpec.length} opera, max ${max(beforeSpec)}; build mean ${meanText(beforeBuild)} over ${beforeBuild.length} opera, max ${max(beforeBuild)}; handoff runs ${handoffRuns(false).length}`,
    `after (reviewer session): spec mean ${meanText(afterSpec)} over ${afterSpec.length} opera; build mean ${meanText(afterBuild)} over ${afterBuild.length} opera; handoff runs ${afterRuns.length}, over one round ${long}; rebuttals ${rebuttals}; withdrawn at ruling ${withdrawn}; reversed later ${reversed}`,
    `targets: spec mean <= 2 ${verdict(meanOf(afterSpec), 2)}; build mean <= 1.5 ${verdict(meanOf(afterBuild), 1.5)}; handoff one round per run ${afterRuns.length === 0 ? "n/a" : long === 0 ? "PASS" : "MISS"}; no finding reversed later ${after.size === 0 ? "n/a" : reversed === 0 ? "PASS" : "MISS"}`,
  );
  return { lines, opus, skipped };
}

const FRONT = (file: { bytes: Buffer }, label: string): Dict | Refusal => {
  try {
    const data = parseFrontMatter<unknown>(file.bytes.toString("utf8"), label).data;
    return isDict(data) ? data : { error: `${label}: front matter is not a mapping` };
  } catch (e) {
    return { error: `${label}: ${(e as Error).message}` };
  }
};

/** One opus record, or why it is unreadable. */
function readOpus(root: string, id: string): Dict | Refusal {
  if (!OPUS_ID.test(id)) return { error: `${id}: not an opus id` };
  // the id reaches a path only through the containment helper (W-047), then the contained reader
  const path = safeItemPath(join(root, "opera"), id);
  if (typeof path !== "string") return { error: `opera: ${path.error}` };
  const rel = relative(root, path).split(sep).join("/");
  const file = readContainedRegularFile(root, rel, "opera");
  if ("error" in file) return { error: `${rel}: ${file.error}` };
  return FRONT(file, rel);
}

interface RetroSetting {
  since: number;
  highGreenlitBy?: string;
}
/** The `retro` setting: absent, or `{ since, high_greenlit_by? }` and nothing else. */
function readRetroSetting(root: string): RetroSetting | undefined | Refusal {
  let manifest: unknown;
  try {
    manifest = parseYaml(readFileSync(join(root, "bisellium.yml"), "utf8"));
  } catch (e) {
    return { error: `bisellium.yml: ${(e as Error).message}` };
  }
  if (!isDict(manifest)) return { error: "bisellium.yml: not a mapping" };
  const raw = manifest["retro"];
  if (raw === undefined) return undefined;
  if (!isDict(raw)) return { error: "bisellium.yml#retro: retro must be a mapping with a `since` date" };
  const unknown = Object.keys(raw).filter((k) => k !== "since" && k !== "high_greenlit_by");
  if (unknown.length > 0) return { error: `bisellium.yml#retro: unknown key ${unknown.join(", ")}` };
  const since = instant(raw["since"])?.getTime();
  if (since === undefined) return { error: "bisellium.yml#retro: since must be an ISO date" };
  if (raw["high_greenlit_by"] === undefined) return { since };
  const patron = typeof manifest["patron"] === "string" ? manifest["patron"] : undefined;
  const problem = patronDecisionProblem(root, patron === undefined ? {} : { patron }, raw["high_greenlit_by"]);
  if (problem !== undefined) return { error: `bisellium.yml#retro: high_greenlit_by: ${problem}` };
  return { since, highGreenlitBy: raw["high_greenlit_by"] as string };
}

/** Whether a retro acta for `id` is filed: `acta/*-retro-<id>.md` carrying `opus: <id>`. Unreadable never counts. */
function retroFiled(root: string, id: string): boolean {
  const dir = join(root, "acta");
  for (const name of existsSync(dir) ? readdirSync(dir) : []) {
    if (/^(\d{4}-\d{2}-\d{2})-retro-(W-[0-9]+)\.md$/.exec(name)?.[2] !== id) continue;
    const file = readContainedRegularFile(root, `acta/${name}`, "acta");
    if ("error" in file) continue;
    const data = FRONT(file, `acta/${name}`);
    if (!isRefusal(data) && data["opus"] === id) return true;
  }
  return false;
}

/**
 * The retros that are owed: opera `done` whose `end` is at or after `retro.since` and that file no retro. An `end`
 * that is present but not a date counts as owed (fail closed); a done opus with no `end` closed before W-096 and owes
 * none. No `retro` setting: nothing is owed. This is the one reader of the setting; `next` and `check` call it.
 */
export function owedRetros(root: string): { owed: string[] } | Refusal {
  const setting = readRetroSetting(root);
  if (isRefusal(setting)) return setting;
  const dir = join(root, "opera");
  const owed: string[] = [];
  let names: string[];
  try {
    names = existsSync(dir) ? readdirSync(dir).sort() : [];
  } catch (e) {
    if (setting === undefined) return { owed };
    throw e;
  }
  for (const name of names) {
    const id = /^(W-[0-9]+)\.md$/.exec(name)?.[1];
    if (id === undefined) continue;
    const rec = readOpus(root, id);
    if (isRefusal(rec)) {
      if (setting === undefined) continue;
      return rec;
    }
    // W-525: a retro reads an opus's review verdicts and reds (D-039 §2) and a concluded study has neither, so only a valid conclusion is exempt; with no setting nothing else is read
    if (concludedResearch(rec)) {
      const problem = conclusionProblem(root, readManifest(root), id, rec);
      if (problem !== undefined) return { error: `opera/${id}.md: its conclusion is not valid: ${problem}` };
      continue;
    }
    if (setting === undefined) continue;
    if (rec["state"] !== "done" || rec["end"] === undefined || rec["end"] === null) continue;
    const end = utcTimestampProblem(rec["end"]) === undefined ? instant(rec["end"])?.getTime() : undefined;
    if ((end === undefined || end >= setting.since) && !retroFiled(root, id)) owed.push(id);
  }
  return { owed };
}

/** The classes of every lesson on file; a lesson that cannot be read as a mapping with a class is out of domain. */
function readLessonClasses(root: string): Set<string> | Refusal {
  const dir = join(root, "lessons");
  const classes = new Set<string>();
  for (const name of existsSync(dir) ? readdirSync(dir).sort() : []) {
    if (!name.endsWith(".md")) continue;
    const file = readContainedRegularFile(root, `lessons/${name}`, "lessons");
    if ("error" in file) return { error: `lessons/${name}: ${file.error}` };
    const data = FRONT(file, `lessons/${name}`);
    if (isRefusal(data)) return data;
    if (typeof data["class"] !== "string" || data["class"] === "") return { error: `lessons/${name}: class must be a non-empty string` };
    classes.add(data["class"]);
  }
  return classes;
}

type Fix = string | { title: string; collegium: string };
interface Entry {
  log: string;
  n: number;
  cls?: string;
  fix?: Fix;
  notALesson?: string;
}
const keysOnly = (o: Dict, allowed: string[]): string | undefined => Object.keys(o).find((k) => !allowed.includes(k));

/** The triage's shape alone; what it names is judged against the records in `draftOpusRetro`. */
function parseTriage(raw: unknown): Entry[] | Refusal {
  if (!isDict(raw) || !Array.isArray(raw["findings"])) return { error: "triage: want { findings: [...] }" };
  const extra = keysOnly(raw, ["findings"]);
  if (extra !== undefined) return { error: `triage: unknown key "${extra}"` };
  const entries: Entry[] = [];
  for (const [i, e] of raw["findings"].entries()) {
    const at = `triage entry ${i + 1}`;
    if (!isDict(e)) return { error: `${at}: not an object` };
    const bad = keysOnly(e, ["log", "n", "class", "fix", "not_a_lesson"]);
    if (bad !== undefined) return { error: `${at}: unknown key "${bad}"` };
    if (typeof e["log"] !== "string" || !Number.isInteger(e["n"]) || (e["n"] as number) < 1) return { error: `${at}: log must be a string and n a positive integer` };
    const base = { log: e["log"], n: e["n"] as number };
    const hasClass = e["class"] !== undefined;
    const hasNot = e["not_a_lesson"] !== undefined;
    if (hasClass === hasNot) return { error: `${at} (${base.log} #${base.n}): exactly one of class or not_a_lesson` };
    if (hasNot) {
      if (typeof e["not_a_lesson"] !== "string" || e["not_a_lesson"].trim() === "" || e["fix"] !== undefined) return { error: `${at} (${base.log} #${base.n}): not_a_lesson is a non-empty reason and takes no fix` };
      entries.push({ ...base, notALesson: e["not_a_lesson"] });
      continue;
    }
    if (typeof e["class"] !== "string" || !CLASS_RE.test(e["class"])) return { error: `${at} (${base.log} #${base.n}): class must match ${CLASS_RE.source}` };
    const fix = e["fix"];
    if (typeof fix === "string" && fix !== "") entries.push({ ...base, cls: e["class"], fix });
    else if (isDict(fix) && keysOnly(fix, ["title", "collegium"]) === undefined && typeof fix["title"] === "string" && typeof fix["collegium"] === "string")
      entries.push({ ...base, cls: e["class"], fix: { title: fix["title"], collegium: fix["collegium"] } });
    else return { error: `${at} (${base.log} #${base.n}): fix is an id, or { title, collegium }` };
  }
  return entries;
}

const sameFix = (a: Fix, b: Fix): boolean => (typeof a === "string" || typeof b === "string" ? a === b : a.title === b.title && a.collegium === b.collegium);
const oneLine = (s: string): string => s.replace(/\s*\n\s*/g, " ").trim();

/**
 * Files the retro of one done opus from its recorded verdicts and a triage (D-039 §2-§6): validates everything,
 * then writes in the order that leaves a crash owing the retro, never falsely filed — new fix opera, lessons,
 * greenlights of high-severity fixes, last the acta. Throws (nothing written) on any record outside its domain.
 */
export function draftOpusRetro(root: string, id: string, rawTriage: unknown, now: Date): { path: string } {
  const verdicts = readOpusVerdicts(root, id);
  if (isRefusal(verdicts)) throw new Error(verdicts.error);
  const opus = readOpus(root, id);
  if (isRefusal(opus)) throw new Error(opus.error);
  if (opus["state"] !== "done") throw new Error(`opera/${id}.md: ${id} is ${String(opus["state"])}, not done; a retro follows done`);
  if (retroFiled(root, id)) throw new Error(`acta: the retro of ${id} is already filed`);
  const setting = readRetroSetting(root);
  if (isRefusal(setting)) throw new Error(setting.error);
  const lessonClasses = readLessonClasses(root);
  if (isRefusal(lessonClasses)) throw new Error(lessonClasses.error);
  const entries = parseTriage(rawTriage);
  if (isRefusal(entries)) throw new Error(entries.error);
  const measured = reviewRounds(root);
  if (isRefusal(measured)) throw new Error(measured.error);

  // every recorded finding appears exactly once, and every entry names one
  const seen = new Set<string>();
  for (const e of entries) {
    const key = `${e.log} #${e.n}`;
    if (!verdicts.findings.some((f) => f.log === e.log && f.n === e.n)) throw new Error(`triage: ${key} is not a recorded finding`);
    if (seen.has(key)) throw new Error(`triage: ${key} is accounted for twice`);
    seen.add(key);
  }
  for (const f of verdicts.findings) if (!seen.has(`${f.log} #${f.n}`)) throw new Error(`triage: ${f.log} #${f.n} is not accounted for`);

  // one fix per class; a named fix resolves, a new one names a declared collegium and a good title
  const manifest = readManifest(root);
  const fixOf = new Map<string, Fix>();
  for (const e of entries) {
    if (e.cls === undefined || e.fix === undefined) continue;
    const had = fixOf.get(e.cls);
    if (had !== undefined && !sameFix(had, e.fix)) throw new Error(`triage: class "${e.cls}" carries two different fixes`);
    if (had !== undefined) continue;
    fixOf.set(e.cls, e.fix);
    if (typeof e.fix === "string") {
      if (classifyAddressedTarget(root, e.fix).kind === "unresolvable") throw new Error(`triage: fix "${e.fix}" of "${e.cls}" names no opus, rule id or decision`);
    } else {
      const problem = titleProblem(e.fix.title) ?? titleWordsProblem(e.fix.title);
      if (problem !== undefined) throw new Error(`triage: fix of "${e.cls}": ${problem}`);
      if (!(manifest.collegia ?? []).some((c) => c.id === (e.fix as { collegium: string }).collegium)) throw new Error(`triage: fix of "${e.cls}" names undeclared collegium "${e.fix.collegium}"`);
    }
  }

  // severity: a rule over recorded facts (D-039 §5), never a model
  const classes = [...fixOf.keys()].sort();
  const severity = new Map<string, "high" | "medium" | "low">();
  for (const cls of classes) {
    const area = cls.slice(0, cls.indexOf("×"));
    const mine = entries.filter((e) => e.cls === cls);
    const blocking = mine.some((e) => verdicts.findings.find((f) => f.log === e.log && f.n === e.n)!.blocking);
    severity.set(cls, area === "security" || area === "data-loss" || lessonClasses.has(cls) ? "high" : blocking ? "medium" : "low");
  }

  // a high fix that is already an opus in backlog is greenlit by the setting; refuse before any write if it cannot be
  const startable = (fix: Fix): boolean => typeof fix === "string" && opusState(root, fix) === "backlog";
  if (setting?.highGreenlitBy !== undefined)
    for (const cls of classes) {
      const fix = fixOf.get(cls)!;
      const refusal = severity.get(cls) === "high" && startable(fix) ? recordOwnerRefusal(root, fix as string) : undefined;
      if (refusal !== undefined) throw new Error(refusal);
    }
  const dateStr = now.toISOString().slice(0, 10);
  const actaPath = safeItemPath(join(root, "acta"), `${dateStr}-retro-${id}`);
  if (typeof actaPath !== "string") throw new Error(`acta: ${actaPath.error}`);
  const actaRel = relative(root, actaPath).split(sep).join("/");
  // before the FIRST write: every directory the retro creates in is a real directory (or absent), and the one fixed
  // output is no entry at all (lstat: a dangling symlink is one). The other outputs are allocated by exclusive create
  // inside those directories (fix opera, lessons) or are appends to existing records (greenlit fix, event log).
  for (const dir of ["opera", "lessons", "acta"]) realDir(root, dir);
  const greenlights = setting?.highGreenlitBy !== undefined && classes.some((cls) => severity.get(cls) === "high" && (typeof fixOf.get(cls) !== "string" || startable(fixOf.get(cls)!)));
  if (greenlights) eventLogProblem(root);
  try {
    lstatSync(join(realDir(root, "acta"), basename(actaPath)));
    throw new Error(`${actaRel} already exists`);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }

  // From here the retro writes, and it reverses nothing (spec round 2): a reversal can overwrite or delete state this run
  // does not own. A failure after the first write names every path written so far, in first-write order, and stops;
  // a person inspects those paths with git. `writing` notes what a step created, by comparing the directories it
  // writes in before and after, so a create that succeeded and then failed partway is still named.
  const phys = realpathSync(root);
  const written: string[] = [];
  const note = (rel: string): void => void (written.includes(rel) || written.push(rel));
  // An existing file this run changes counts as written once it opens for writing, before any byte goes in. The probe
  // open uses the flags the writer will use, so a permission refusal surfaces here and is not recorded.
  const claim = (rel: string, flags: number): void => {
    requireRealDirectory(dirname(join(phys, rel))); // no symlink in any parent: the open below refuses only the last component
    closeSync(openSync(join(phys, rel), flags | constants.O_NOFOLLOW));
    note(rel);
    retroTestHooks.afterOpen?.(rel);
  };
  const writing = <T>(step: () => T): T => {
    const before = listing(phys);
    try {
      return step();
    } finally {
      for (const rel of [...listing(phys)].filter((r) => !before.has(r)).sort()) note(rel);
    }
  };
  try {
  // 1. new fix opera
  const fixIds = new Map<string, string>();
  for (const cls of classes) {
    const fix = fixOf.get(cls)!;
    if (typeof fix === "string") {
      fixIds.set(cls, fix);
      continue;
    }
    const made = writing(() => newItem(root, { kind: "opus", collegium: fix.collegium, title: fix.title }));
    if (!made.ok || made.id === undefined) throw new Error(`fix of "${cls}": ${made.message}`);
    fixIds.set(cls, made.id);
  }

  // 2. one lesson per class
  const lessons: { id: string; cls: string }[] = [];
  for (const cls of classes) {
    const mine = entries.filter((e) => e.cls === cls).sort((a, b) => (a.log === b.log ? a.n - b.n : a.log < b.log ? -1 : 1));
    const evidence = [...new Set(mine.map((e) => e.log))].sort();
    const body = mine.map((e) => `${e.log} #${e.n}: ${verdicts.findings.find((f) => f.log === e.log && f.n === e.n)!.text.slice(0, 200)}`);
    const created = writing(() =>
      createNextRecord(root, "lessons", "L", (candidate) =>
      [
        "---",
        `id: ${JSON.stringify(candidate)}`,
        `at: ${now.toISOString()}`,
        `class: ${JSON.stringify(cls)}`,
        `evidence: ${JSON.stringify(evidence)}`,
        `opus: ${JSON.stringify(id)}`,
        `severity: ${severity.get(cls)}`,
        `addressed_by: ${JSON.stringify(fixIds.get(cls))}`,
        "---",
        ...body,
        "",
      ].join("\n"),
      ),
    );
    lessons.push({ id: created.id, cls });
  }

  // 3. greenlight each high lesson's backlog fix, by the decision the setting names; no Patron timeline line
  const started: { fix: string; decision: string }[] = [];
  if (setting?.highGreenlitBy !== undefined) {
    for (const cls of classes) {
      const fix = fixIds.get(cls)!;
      if (severity.get(cls) !== "high" || opusState(root, fix) !== "backlog") continue;
      const fixPath = safeItemPath(join(root, "opera"), fix);
      if (typeof fixPath !== "string") throw new Error(`opera: ${fixPath.error}`);
      claim(relative(root, fixPath).split(sep).join("/"), constants.O_WRONLY);
      editOpusFrontMatter(fixPath, (doc) => {
        doc.setIn(["state"], "greenlit");
        doc.setIn(["greenlit_by"], setting.highGreenlitBy);
        return undefined;
      });
      if (existsSync(join(phys, EVENTS_LOG_REL))) claim(EVENTS_LOG_REL, constants.O_RDWR | constants.O_APPEND);
      writing(() => emitEvent(root, manifest, "workflow.greenlight", now, { [WF.ITEM_ID]: fix, [WF.GREENLIGHT]: "granted" }));
      started.push({ fix, decision: setting.highGreenlitBy });
    }
  }

  // 4. last, the acta: its presence is what files the retro
  const mine: OpusReviewRounds = measured.opus.get(id) ?? { spec: 0, specFailed: 0, build: 0, buildFailed: 0, handoff: [], rebuttals: 0, withdrawn: 0, reversed: 0, sessions: "none" };
  const acta = [
    "---",
    "author: qa-lead",
    "kind: decision",
    `title: ${JSON.stringify(`Retro ${id}`)}`,
    `at: ${now.toISOString()}`,
    `opus: ${JSON.stringify(id)}`,
    "---",
    `# Retro ${id}`,
    "",
    "## Sources",
    "",
    ...(verdicts.sources.length ? verdicts.sources.map((s) => `- ${s}`) : ["- (none)"]),
    "",
    "## Lessons",
    "",
    ...(lessons.length ? lessons.map((l) => `- ${l.id}: ${l.cls}, severity ${severity.get(l.cls)}, fix ${fixIds.get(l.cls)}`) : ["- (none)"]),
    "",
    "## Not lessons",
    "",
    ...(entries.some((e) => e.notALesson !== undefined) ? entries.filter((e) => e.notALesson !== undefined).map((e) => `- ${e.log} #${e.n}: ${oneLine(e.notALesson!)}`) : ["- (none)"]),
    "",
    "## Fixes started",
    "",
    ...(started.length ? started.map((s) => `- ${s.fix}: greenlit by ${s.decision}`) : ["- (none)"]),
    "",
    "## Review rounds",
    "",
    `- this opus: spec ${mine.spec} (${mine.specFailed} failed), build ${mine.build} (${mine.buildFailed} failed), handoff runs ${mine.handoff.length === 0 ? "none" : mine.handoff.join("/")}, rebuttals ${mine.rebuttals}, withdrawn ${mine.withdrawn}, reversed ${mine.reversed}, sessions ${mine.sessions}`,
    ...measured.lines.slice(-3).map((l) => `- ${l}`),
    "",
  ].join("\n");
  realDir(root, "acta");
  // exclusive create: an entry already there is an I/O failure and is left as it was
  writing(() => {
    writeFileSync(join(ensureRealDirectory(root, "acta"), basename(actaPath)), acta, { flag: "wx" });
  });
  return { path: actaRel };
  } catch (e) {
    // every refusal was decided before this block: whatever fails from here is an I/O failure
    throw new RetroIoError(written, e as NodeJS.ErrnoException);
  }
}

/** Test-only fault injection: `afterOpen` runs once a path to be written is opened and recorded, before its bytes. */
export const retroTestHooks: { afterOpen?: (rel: string) => void } = {};

/** A failure in the write phase: names every path written in this run, in first-write order. */
export class RetroIoError extends Error {
  constructor(written: string[], cause: NodeJS.ErrnoException) {
    super(`I/O failure after writing [${written.join(", ")}]; failing path ${cause.path ?? "(unknown)"}: ${cause.message}`);
  }
}

/** The retro's output directories and what they hold, as officina-relative entries ("d/" for a directory). */
function listing(phys: string): Set<string> {
  const out = new Set<string>();
  for (const d of ["opera", "lessons", "acta", ".bisellium"]) {
    try {
      if (!lstatSync(join(phys, d)).isDirectory()) continue;
      out.add(`${d}/`);
      for (const n of readdirSync(join(phys, d))) out.add(`${d}/${n}`);
    } catch {
      // absent
    }
  }
  return out;
}

/** A physical officina directory, which must be a real directory (not a symlink) or absent: where the retro writes. */
function realDir(root: string, name: string): string {
  const dir = join(realpathSync(root), name);
  try {
    requireRealDirectory(dir);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw new Error(`${name}: ${(e as Error).message}`);
  }
  return dir;
}

/** The event log a greenlight appends to: `.bisellium/` absent or a real directory, `events.jsonl` absent or a regular file (lstat; no permission check). */
function eventLogProblem(root: string): void {
  realDir(root, ".bisellium");
  const log = join(realpathSync(root), EVENTS_LOG_REL);
  try {
    const stat = lstatSync(log);
    if (!stat.isFile()) throw new Error(`${EVENTS_LOG_REL}: must be a regular file, not a symbolic link or directory`);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
}

/** An opus's state, or undefined when it is not an opus record. */
function opusState(root: string, id: string): string | undefined {
  const rec = readOpus(root, id);
  return isRefusal(rec) || typeof rec["state"] !== "string" ? undefined : rec["state"];
}

// ---------------------------------------------------------------------------
// W-459: `bisellium retro --daily`, the daily retro (D-076 F; D-147 makes it the qa-lead's). It replaces the kept
// retro.py: one `### <day>` section appended under `## Daily retro` in `acta/improvements.md`, read from the verdict
// logs, the gate logs (`ci/<id>-(tests|lint|types)-<tree>.log`) and the opus records and lessons. `dailyRetroOwed` is
// the one reader of whether a day's entry exists; `check` (`retro.daily.missing`) and `next` (the hold at the start of a spec, W-530) call it.
// ---------------------------------------------------------------------------

export const DAILY_TRACKER = "acta/improvements.md";
const DAILY_HEADING = "## Daily retro";
const PROPOSALS_HEADING = "#### Proposed improvements";
/** the recurrence window: the 14 calendar days from day−13 through day, inclusive */
const DAILY_WINDOW_DAYS = 14;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_ENTRY = /^### (\d{4}-\d{2}-\d{2})\s*$/;
/** The one grammar of a round number in a `ci/` log name: a positive integer, no leading zero, of any length. Read as a
 *  `bigint` and ordered by `byRound`, so a number past `Number.MAX_SAFE_INTEGER` keeps every digit. */
const ROUND_NUMBER = "[1-9]\\d*";
const byRound = (a: bigint, b: bigint): number => (a < b ? -1 : a > b ? 1 : 0);
const ROUND_LOG = new RegExp(`^(W-\\d+)-(spec|review)-(${ROUND_NUMBER})\\.log$`);
const GATE_LOG = /^(W-\d+)-(tests|lint|types)-([0-9a-f]{8,40})\.log$/;
const FAILING_ROW = /^(?:✖|not ok \d+ -) (W-\d+-b\d+)(?![\p{L}\p{M}\p{N}])/u;
/** an `addressed_by` opus in one of these states is not a greenlit cause fix */
const NOT_A_FIX = new Set(["backlog", "halted", "unknown"]);

/** The UTC day before `now`, as YYYY-MM-DD. Stepped back through `setUTCDate`, never `Date.UTC`, which remaps years 0-99. */
export function previousUtcDay(now: Date): string {
  const d = new Date(now.getTime());
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** The tracker and the days its `## Daily retro` section holds a `### YYYY-MM-DD` entry for; undefined when the officina keeps none. */
function readTracker(root: string): { text: string; absolute: string; days: Set<string>; lastSection: string | undefined } | undefined | Refusal {
  const file = readContainedRegularFile(root, DAILY_TRACKER, "acta");
  if ("error" in file) return file.code === "ENOENT" ? undefined : { error: `${DAILY_TRACKER}: ${file.error}` };
  const text = file.bytes.toString("utf8");
  const days = new Set<string>();
  let section: string | undefined;
  for (const line of text.split("\n")) {
    if (line.startsWith("## ")) section = line.trimEnd();
    else if (section === DAILY_HEADING) {
      const m = DAY_ENTRY.exec(line);
      if (m !== null) days.add(m[1]!);
    }
  }
  return { text, absolute: file.absolute, days, lastSection: section };
}

/** The day whose daily retro is owed at `now`: the previous UTC day, when the officina keeps a tracker with no entry for it. */
export function dailyRetroOwed(root: string, now: Date): { owed: string | undefined } | Refusal {
  const tracker = readTracker(root);
  if (isRefusal(tracker)) return tracker;
  const day = previousUtcDay(now);
  return { owed: tracker !== undefined && !tracker.days.has(day) ? day : undefined };
}

/** W-530: what `day`'s entry holds under its proposals heading. The first such heading counts; it ends at the next heading of level 1 to 4. */
function entryProposals(text: string, day: string): "no entry" | "no heading" | "empty" | "written" {
  const lines = text.split("\n").map((l) => l.trimEnd());
  let section: string | undefined;
  const start = lines.findIndex((l) => {
    if (l.startsWith("## ")) section = l;
    return section === DAILY_HEADING && DAY_ENTRY.exec(l)?.[1] === day;
  });
  if (start === -1) return "no entry";
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => l.startsWith("### ") || l.startsWith("## ") || l.startsWith("# "));
  const entry = end === -1 ? rest : rest.slice(0, end);
  const at = entry.indexOf(PROPOSALS_HEADING);
  if (at === -1) return "no heading";
  for (const l of entry.slice(at + 1)) {
    if (/^#{1,4} /.test(l)) return "empty";
    if (l !== "") return "written";
  }
  return "empty";
}

/** W-530 (D-188): the previous UTC day when its entry has a proposals heading with nothing under it. An older entry, a day with no entry and a tracker that cannot be read are `retro.daily.missing`'s or nobody's. */
export function dailyProposalsOwed(root: string, now: Date): string | undefined {
  const tracker = readTracker(root);
  if (tracker === undefined || isRefusal(tracker)) return undefined;
  const day = previousUtcDay(now);
  return entryProposals(tracker.text, day) === "empty" ? day : undefined;
}

/**
 * W-530 (D-188): the first daily retro step not yet done for the previous UTC day: 1 the run, 2 the qa-lead's proposals, 3 the
 * land of the entry. `trunk` is the tracker on master. Undefined with no step left, no tracker or an unreadable one.
 */
export function dailyRetroStep(root: string, trunk: string | undefined, now: Date): { day: string; step: 1 | 2 | 3; owedDays?: number } | undefined {
  const tracker = readTracker(root);
  if (tracker === undefined || isRefusal(tracker)) return undefined;
  const day = previousUtcDay(now);
  const state = entryProposals(tracker.text, day);
  // D-204: the days owed run from the day after the newest entry to the previous day; none when the tracker holds no entry to count from
  const newest = [...tracker.days].sort().pop();
  const [ny, nm, nd] = (newest ?? "").split("-").map(Number);
  // Date.UTC remaps years 0-99 to 1900-1999, so each day is built with setUTCFullYear
  const utcDay = (y: number, m: number, d: number): number => {
    const t = new Date(0);
    t.setUTCFullYear(y, m, d);
    return t.getTime();
  };
  const owedDays = newest === undefined || ny === undefined || nm === undefined || nd === undefined ? undefined : Math.round((utcDay(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1) - utcDay(ny, nm - 1, nd)) / 86_400_000);
  const owed = owedDays === undefined || owedDays < 1 ? {} : { owedDays };
  if (state === "no entry") return { day, step: 1, ...owed };
  if (state === "empty") return { day, step: 2 };
  return tracker.text === trunk ? undefined : { day, step: 3 };
}

type DailyRound = { opus: string; phase: "spec" | "review"; n: bigint; at: number; day: string; brief: string; failed: boolean; blockers: { cls: string; sev: string }[] };
type GateFailure = { opus: string; log: string; classes: string[]; rows: string[] };

const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
const minutes = (a: number, b: number): number => Math.round((b - a) / 60_000);

/** A record directory the daily retro enumerates, its names sorted. `ci/` and `opera/` are required: absent, the retro
 *  would be drafted from nothing, so it is refused. `lessons/` absent is no lesson, so every recurring class reads as owed.
 *  A symlink, a non-directory or an unreadable directory is refused (`existingRealDirectory`), before any append. */
function dailyDir(root: string, dir: "ci" | "opera" | "lessons"): string[] | Refusal {
  try {
    const abs = existingRealDirectory(root, dir);
    if (abs === undefined) return dir === "lessons" ? [] : { error: `${dir}/: no directory; the daily retro reads its records` };
    return readdirSync(abs).sort();
  } catch (e) {
    return { error: `${dir}/: ${(e as Error).message.split("\n")[0]}` };
  }
}

/** Every spec and review round with a usable `# at:` (a log with none is a legacy log, not read), as retro.py read them. */
function dailyRounds(root: string, names: string[]): DailyRound[] | Refusal {
  const out: DailyRound[] = [];
  for (const name of names) {
    const m = ROUND_LOG.exec(name);
    if (m === null) continue;
    const file = readContainedRegularFile(root, `ci/${name}`, "ci", LOG_MAX_BYTES);
    if ("error" in file) return { error: `ci/${name}: ${file.error}` };
    const text = file.bytes.toString("utf8");
    const h = headerBlock(text);
    const at = instant(h.get("at"))?.getTime();
    if (at === undefined) continue;
    const blockers = text
      .split("\n")
      .filter((l) => /^\d+\. blocking /.test(l))
      .map((l) => ({ cls: /\[class: ([^\]]+)\]/.exec(l)?.[1] ?? "untagged", sev: /\[severity: (S[1-4])\]/.exec(l)?.[1] ?? "untagged" }));
    out.push({ opus: m[1]!, phase: m[2] as DailyRound["phase"], n: BigInt(m[3]!), at, day: dayOf(at), brief: h.get("brief") ?? "", failed: /^(failed|FAIL|VERDICT: FAIL)/.test(h.get("outcome") ?? ""), blockers });
  }
  return out;
}

/** A gate log's failure, classed by the owning opus of each failing row it names (`gate×W-163`), or by its gate when it names none. */
function gateFailure(root: string, name: string): GateFailure | undefined | Refusal {
  const m = GATE_LOG.exec(name)!;
  const file = readContainedRegularFile(root, `ci/${name}`, "ci", LOG_MAX_BYTES);
  if ("error" in file) return { error: `ci/${name}: ${file.error}` };
  const text = file.bytes.toString("utf8");
  const lines = text.split("\n");
  // W-610 (D-198, spec review r8 #1): the head's one status field, line 3, in any form the pipeline writes
  // (gateStatusLine); `exit code: 0` passes, every other form fails; a missing, duplicate or misplaced field refuses
  const exit = readGateStatus(text);
  if ("error" in exit) return { error: `ci/${name}: a gate log carries an "exit code: <n>" line in its head (${exit.error})` };
  if (exit.passed) return undefined;
  const rows = [...new Set(lines.map((l) => FAILING_ROW.exec(l.trimStart())?.[1]).filter((r): r is string => r !== undefined))].sort();
  const owners = [...new Set(rows.map((r) => /^W-\d+/.exec(r)![0]))].sort();
  return { opus: m[1]!, log: `ci/${name}`, classes: owners.length > 0 ? owners.map((o) => `gate×${o}`) : [`gate×${m[2]!}`], rows };
}

/** Failed-round loops of one opus and phase (retro.py's rule): adjacent rounds sharing a class under one brief, or three failed in a row. */
function roundLoops(rs: DailyRound[]): { cls: string; chain: DailyRound[] }[] {
  const out: { cls: string; chain: DailyRound[] }[] = [];
  let run: DailyRound[] = [];
  const close = (): void => {
    const chains = new Map<string, DailyRound[]>();
    for (let i = 1; i < run.length; i++) {
      const [a, b] = [run[i - 1]!, run[i]!];
      if (a.brief !== b.brief) continue;
      const shared = new Set(a.blockers.map((x) => x.cls).filter((c) => b.blockers.some((y) => y.cls === c)));
      for (const c of [...shared].sort()) {
        const chain = chains.get(c) ?? [];
        for (const r of [a, b]) if (!chain.includes(r)) chain.push(r);
        chains.set(c, chain);
      }
    }
    for (const [cls, chain] of chains) out.push({ cls, chain });
    if (run.length >= 3 && ![...chains.values()].some((c) => c.length === run.length)) out.push({ cls: "any class", chain: run });
  };
  for (const r of rs) {
    if (r.failed && (run.length === 0 || r.n === run[run.length - 1]!.n + 1n)) {
      run.push(r);
      continue;
    }
    close();
    run = r.failed ? [r] : [];
  }
  close();
  return out;
}

/** Whether a class has a cause fix: a lesson of it whose `addressed_by` names a greenlit-or-later opus, a decision or a rule. */
function causeFixes(root: string): Map<string, string> | Refusal {
  const names = dailyDir(root, "lessons");
  if (isRefusal(names)) return names;
  const fixes = new Map<string, string>();
  for (const name of names) {
    if (!name.endsWith(".md")) continue;
    const file = readContainedRegularFile(root, `lessons/${name}`, "lessons");
    if ("error" in file) return { error: `lessons/${name}: ${file.error}` };
    const data = FRONT(file, `lessons/${name}`);
    if (isRefusal(data)) return data;
    const cls = data["class"];
    const target = data["addressed_by"];
    if (typeof cls !== "string" || typeof target !== "string" || target === "" || fixes.has(cls)) continue;
    const t = classifyAddressedTarget(root, target);
    if (t.kind === "decision" || t.kind === "rule" || (t.kind === "opus" && !NOT_A_FIX.has(t.state ?? "unknown"))) fixes.set(cls, t.kind === "opus" ? `${target} (${t.state})` : target);
  }
  return fixes;
}

/** W-699 (D-246): the opus whose landing opens the comparison window, the window's size and its pass mark. */
const MEASURE_AFTER = "W-699";
const MEASURE_OPERA = 5;
const ESCAPE_CLASS = "escape×delta-rule";
const EVENTS_MAX_BYTES = 64 * 1024 * 1024;
const medianOf = (xs: number[]): number | undefined => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length === 0 ? undefined : s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
const figure = (x: number | undefined): string => (x === undefined ? "n/a" : Number.isInteger(x) ? String(x) : oneDecimal(x));

/** The first granted greenlight of each opus in the officina's event log; an absent or unreadable log, or a bad line, gives none (n/a). */
function greenlitAt(root: string): Map<string, number> {
  const out = new Map<string, number>();
  // the contained reader (W-163); an absent, oversized or unreadable log gives no greenlight time
  const file = readContainedRegularFile(root, EVENTS_LOG_REL, ".bisellium", EVENTS_MAX_BYTES);
  if ("error" in file) return out;
  for (const line of file.bytes.toString("utf8").split("\n")) {
    try {
      const e = JSON.parse(line) as { name?: unknown; ts?: unknown; attrs?: Record<string, unknown> };
      const id = e.attrs?.[WF.ITEM_ID];
      const at = typeof e.ts === "string" ? instant(e.ts)?.getTime() : undefined;
      if (e.name === WF.GREENLIGHT && e.attrs?.[WF.GREENLIGHT] === "granted" && typeof id === "string" && at !== undefined && !out.has(id)) out.set(id, at);
    } catch {
      continue;
    }
  }
  return out;
}

/** W-699 (D-246): spec review rounds (signatures excluded), skipped reviews, escapes and spec hours of the first 5 opera
 *  whose first spec log is after MEASURE_AFTER's `end`, split ui and engineering, median and max, and the pass mark. */
function specMeasure(root: string, operaNames: string[], daily: DailyRound[]): string[] | Refusal {
  const head = [`#### Spec measure (D-246, the qa-lead's)`, ""];
  const recorded = new Set(operaNames.map((n) => /^(W-[0-9]+)\.md$/.exec(n)?.[1]).filter((id): id is string => id !== undefined));
  const after = recorded.has(MEASURE_AFTER) ? readOpus(root, MEASURE_AFTER) : undefined;
  if (after !== undefined && isRefusal(after)) return after;
  const landed = after?.["state"] === "done" ? instant(after["end"])?.getTime() : undefined;
  if (landed === undefined) return [...head, `- ${MEASURE_AFTER} is not done: no opus is in the comparison window yet; D-246 measure: PENDING`];
  const starts = daily.filter((r) => r.phase === "spec" && r.n === 1n && r.at > landed && r.opus !== MEASURE_AFTER && recorded.has(r.opus)).sort((a, b) => a.at - b.at || (a.opus < b.opus ? -1 : 1));
  const cohort = starts.slice(0, MEASURE_OPERA).map((r) => r.opus);
  const measured = reviewRounds(root);
  if (isRefusal(measured)) return measured;
  const lessonNames = dailyDir(root, "lessons");
  if (isRefusal(lessonNames)) return lessonNames;
  const escapes = new Map<string, number>();
  for (const name of lessonNames) {
    if (!name.endsWith(".md")) continue;
    const file = readContainedRegularFile(root, `lessons/${name}`, "lessons");
    if ("error" in file) return { error: `lessons/${name}: ${file.error}` };
    const data = FRONT(file, `lessons/${name}`);
    if (isRefusal(data)) return data;
    if (data["class"] !== ESCAPE_CLASS) continue;
    // r4b (class census): an escape the measure cannot attribute refuses it, never passes beside it
    const op = data["opus"];
    if (typeof op !== "string" || !/^W-[0-9]+$/.test(op)) return { error: `lessons/${name}: an ${ESCAPE_CLASS} lesson names no opus (opus: W-<n>), so the D-246 measure cannot count it` };
    escapes.set(op, (escapes.get(op) ?? 0) + 1);
  }
  const green = greenlitAt(root);
  const rows: { id: string; kind: "ui" | "engineering"; rounds: number; settled: boolean; skipped: number; escapes: number }[] = [];
  const out = [...head, `Window: the first ${MEASURE_OPERA} opera whose spec starts after ${MEASURE_AFTER} was done (${new Date(landed).toISOString()}). Escapes: lessons of class ${ESCAPE_CLASS} naming the opus. Spec hours: greenlit to the spec gate passed, reported, not gated.`, "", "| Opus | Kind | Spec review rounds | Skipped reviews | Escapes | Spec hours |", "|---|---|---|---|---|---|"];
  for (const id of cohort) {
    const rec = readOpus(root, id);
    if (isRefusal(rec)) return rec;
    const spec = isDict(rec["probationes"]) && isDict(rec["probationes"]["spec"]) ? rec["probationes"]["spec"] : undefined;
    const settled = spec?.["status"] === "passed";
    const passedAt = settled ? instant(spec?.["at"])?.getTime() : undefined;
    const g = green.get(id);
    const hours = g === undefined || passedAt === undefined ? "n/a" : oneDecimal((passedAt - g) / 3_600_000);
    const m = measured.opus.get(id);
    const row = { id, kind: rec["kind"] === "ui" ? ("ui" as const) : ("engineering" as const), rounds: m?.spec ?? 0, settled, skipped: measured.skipped.get(id) ?? 0, escapes: escapes.get(id) ?? 0 };
    rows.push(row);
    out.push(`| ${id} | ${row.kind} | ${row.rounds}${settled ? "" : " (spec open)"} | ${row.skipped} | ${row.escapes} | ${hours} |`);
  }
  if (rows.length === 0) out.push("| none yet | | | | | |");
  out.push("");
  for (const kind of ["ui", "engineering"] as const) {
    const xs = rows.filter((r) => r.kind === kind).map((r) => r.rounds);
    out.push(`- ${kind}: ${xs.length} opera; median ${figure(medianOf(xs))}, max ${xs.length === 0 ? "n/a" : Math.max(...xs)}`);
  }
  const all = rows.map((r) => r.rounds);
  const esc = rows.reduce((a, r) => a + r.escapes, 0);
  const median = medianOf(all);
  const max = all.length === 0 ? undefined : Math.max(...all);
  const settled = rows.length === MEASURE_OPERA && rows.every((r) => r.settled);
  const mark = esc > 0 || (max !== undefined && max > 4) ? "MISS" : !settled ? "PENDING" : median! <= 2 ? "PASS" : "MISS";
  out.push(`D-246 measure: ${rows.length} of ${MEASURE_OPERA} opera; median ${figure(median)} (pass at most 2), max ${max ?? "n/a"} (pass at most 4), escapes ${esc} (pass 0): ${mark}`);
  return out;
}

/** The daily retro of `day`: the section `retro --daily` appends, or the first record outside its domain. */
export function draftDailyRetro(root: string, day: string): { section: string } | Refusal {
  const names = dailyDir(root, "ci");
  if (isRefusal(names)) return names;
  const operaNames = dailyDir(root, "opera");
  if (isRefusal(operaNames)) return operaNames;
  const rounds = dailyRounds(root, names);
  if (isRefusal(rounds)) return rounds;
  const start = instant(`${day}T00:00:00Z`)?.getTime();
  if (!ISO_DAY.test(day) || start === undefined) return { error: `${day}: a day is YYYY-MM-DD` };
  const lo = dayOf(start - (DAILY_WINDOW_DAYS - 1) * 86_400_000);

  // opera done in the window, by their record's `end`
  const doneIn = new Map<string, number>();
  for (const name of operaNames) {
    const id = /^(W-[0-9]+)\.md$/.exec(name)?.[1];
    if (id === undefined) continue;
    const rec = readOpus(root, id);
    if (isRefusal(rec)) return rec;
    const end = rec["state"] === "done" ? instant(rec["end"])?.getTime() : undefined;
    if (end !== undefined && dayOf(end) >= lo && dayOf(end) <= day) doneIn.set(id, end);
  }

  // gate failures of those opera
  const gates: GateFailure[] = [];
  for (const name of names) {
    const id = GATE_LOG.exec(name)?.[1];
    if (id === undefined || !doneIn.has(id)) continue;
    const g = gateFailure(root, name);
    if (isRefusal(g)) return g;
    if (g !== undefined) gates.push(g);
  }

  const out: string[] = ["", `### ${day}`, "", "| Opus | Cycle min | Failed rounds | Blockers by severity |", "|---|---|---|---|"];
  const doneToday = [...doneIn].filter(([, end]) => dayOf(end) === day).sort(([a], [b]) => (a < b ? -1 : 1));
  for (const [id, end] of doneToday) {
    const mine = rounds.filter((r) => r.opus === id);
    const first = mine.find((r) => r.phase === "spec" && r.n === 1n);
    const failed = mine.filter((r) => r.failed);
    const sev = new Map<string, number>(["S1", "S2", "S3", "S4", "untagged"].map((k) => [k, 0]));
    for (const r of failed) for (const b of r.blockers) sev.set(b.sev, sev.get(b.sev)! + 1);
    const bySev = [...sev].filter(([, v]) => v > 0).map(([k, v]) => `${k} ${v}`).join(", ");
    out.push(`| ${id} | ${first === undefined ? "-" : minutes(first.at, end)} | ${failed.length} | ${bySev} |`);
  }
  if (doneToday.length === 0) out.push("| none done | | | |");

  // the day's rounds, with minutes since the previous round of the same opus and phase, and the loops whose chain touches
  // the day (a chain may include adjacent failed rounds from another day)
  out.push("", "#### Review and spec rounds", "", "| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |", "|---|---|---|---|---|---|");
  const loops: string[] = [];
  const seqs = new Map<string, DailyRound[]>();
  for (const r of rounds) seqs.set(`${r.opus} ${r.phase}`, [...(seqs.get(`${r.opus} ${r.phase}`) ?? []), r]);
  const seqKeys = [...seqs.keys()].sort();
  let any = false;
  for (const key of seqKeys) {
    const rs = seqs.get(key)!.sort((a, b) => byRound(a.n, b.n));
    const since = (i: number): string => (i === 0 ? "-" : String(minutes(rs[i - 1]!.at, rs[i]!.at)));
    rs.forEach((r, i) => {
      if (r.day !== day) return;
      any = true;
      out.push(`| ${r.opus} | ${r.phase} | ${r.n} | ${r.failed ? "failed" : "passed"} | ${since(i)} | ${r.blockers.map((b) => `${b.cls} ${b.sev}`).join(", ")} |`);
    });
    for (const l of roundLoops(rs))
      if (l.chain.some((r) => r.day === day))
        loops.push(`- LOOP ${key}: ${l.cls === "any class" ? "any class" : `class ${l.cls}`}, rounds ${l.chain[0]!.n}-${l.chain[l.chain.length - 1]!.n} (minutes since previous round: ${l.chain.map((r) => `r${r.n} ${since(rs.indexOf(r))}`).join(", ")})`);
  }
  if (!any) out.push("| none | | | | | |");
  out.push("", ...(loops.length > 0 ? loops : ["- no loop"]));

  // the gate failures of the day's done opera, each classed by its rows' owning opus
  out.push("", "#### Gate failures", "", "| Opus | Log | Class | Failing rows |", "|---|---|---|---|");
  const todays = gates.filter((g) => doneToday.some(([id]) => id === g.opus));
  for (const g of todays) out.push(`| ${g.opus} | ${g.log} | ${g.classes.join(", ")} | ${g.rows.join(", ")} |`);
  if (todays.length === 0) out.push("| none | | | |");

  // classes across opera in the window: verdict blockers by their round's day, gate failures by their opus's end
  const seen = new Map<string, Set<string>>();
  const see = (cls: string, opus: string): void => void seen.set(cls, (seen.get(cls) ?? new Set()).add(opus));
  for (const r of rounds) if (r.day >= lo && r.day <= day) for (const b of r.blockers) if (b.cls !== "untagged") see(b.cls, r.opus);
  for (const g of gates) for (const c of g.classes) see(c, g.opus);
  const recurring = [...seen].filter(([, v]) => v.size > 1).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  out.push("", `Classes in more than one opus, ${lo}..${day}:`, ...(recurring.length > 0 ? recurring.map(([c, v]) => `- class ${c} seen in ${v.size} opera: ${[...v].sort().join(", ")}`) : ["- none"]));

  // owed: a recurring class with no greenlit cause-fix opus (nor a decision or rule) named by a lesson of it
  const fixes = causeFixes(root);
  if (isRefusal(fixes)) return fixes;
  const owed = recurring.filter(([c]) => !fixes.has(c));
  out.push("", "#### Owed cause fixes", "", ...(owed.length > 0 ? owed.map(([c, v]) => `- OWED class ${c} (${[...v].sort().join(", ")}): no lesson of it names a greenlit cause-fix opus in addressed_by`) : ["- none owed"]));
  // W-699 (D-246): the spec measure of D-245's process fix, the qa-lead's to report
  const measure = specMeasure(root, operaNames, rounds);
  if (isRefusal(measure)) return measure;
  out.push("", ...measure);
  // W-530 (D-188): the qa-lead's to fill; `check` warns while the previous day's is empty
  out.push("", PROPOSALS_HEADING);
  return { section: out.join("\n") + "\n" };
}

/** `retro --daily`: appends the previous UTC day's section to the tracker, once; refused with no tracker, a second entry, or a tracker whose last section is not the daily retro. */
function runDailyRetro(root: string, now: Date): { exitCode: number } {
  // W-547: the merge-queue wait forbids the retro: it is a tracked edit in main, which the perform fast-forwards when its PR lands
  const writer = mainWriter(root, now.getTime());
  if ("error" in writer) return (console.error(`retro --daily: refused: the main checkout's writer lock cannot be read: ${writer.error}; the retro waits until it reads (W-547)`), { exitCode: 1 });
  if (writer.writer !== undefined) return (console.error(`retro --daily: refused: ${writer.writer} is running and writes main when its PR lands; run the daily retro after that perform exits (W-547)`), { exitCode: 1 });
  const tracker = readTracker(root);
  if (isRefusal(tracker)) return (console.error(tracker.error), { exitCode: 2 });
  if (tracker === undefined) return (console.error(`${DAILY_TRACKER}: no tracker; the daily retro appends to it`), { exitCode: 2 });
  if (tracker.lastSection !== DAILY_HEADING) return (console.error(`${DAILY_TRACKER}: its last "## " section is not "${DAILY_HEADING}"; the daily retro appends under it`), { exitCode: 2 });
  const day = previousUtcDay(now);
  if (tracker.days.has(day)) return (console.error(`${DAILY_TRACKER} already holds the daily retro of ${day}`), { exitCode: 2 });
  const drafted = draftDailyRetro(root, day);
  if (isRefusal(drafted)) return (console.error(drafted.error), { exitCode: 2 });
  try {
    // the tracker's folder is proved a real directory again just before the append (W-423); O_NOFOLLOW refuses a symlinked last component
    requireRealDirectory(dirname(tracker.absolute));
    const fd = openSync(tracker.absolute, constants.O_WRONLY | constants.O_APPEND | constants.O_NOFOLLOW);
    try {
      writeSync(fd, (tracker.text.endsWith("\n") ? "" : "\n") + drafted.section);
    } finally {
      closeSync(fd);
    }
  } catch (e) {
    console.error(`${DAILY_TRACKER}: the append failed: ${(e as Error).message.split("\n")[0]}`);
    return { exitCode: 1 };
  }
  console.log(drafted.section);
  return { exitCode: 0 };
}

// ---------------------------------------------------------------------------
// Seam S1 — runRetro: self-parsing `bisellium retro`
// ---------------------------------------------------------------------------

const RETRO_USAGE =
  "usage: bisellium retro --cascade <N> [--from <json>] [--studio <dir>] [--now <iso>]\n" +
  "       bisellium retro --opus <id> --from <triage.json> [--studio <dir>] [--now <iso>]\n" +
  "       bisellium retro --daily [--studio <dir>] [--now <iso>]";

const EMPTY_INPUT: RetroInput = { verifierIssues: 0, reviewFindings: [], agents: [], tests: 0, fixRounds: 0, mutationsCaught: 0 };

export function runRetro(args: string[], opts: { now?: Date } = {}): { exitCode: number } {
  const values = new Map<string, string>();
  let daily = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--daily") { daily = true; continue; }
    if (!a.startsWith("--")) { console.error(`unexpected argument "${a}"\n${RETRO_USAGE}`); return { exitCode: 2 }; }
    const eq = a.indexOf("=");
    const k = eq === -1 ? a : a.slice(0, eq);
    const inline = eq === -1 ? undefined : a.slice(eq + 1);
    if (!["--cascade", "--opus", "--from", "--studio", "--now"].includes(k)) { console.error(`flag ${k} not allowed for "retro"\n${RETRO_USAGE}`); return { exitCode: 2 }; }
    const v = inline ?? args[++i];
    if (v === undefined) { console.error(`${k} needs a value\n${RETRO_USAGE}`); return { exitCode: 2 }; }
    values.set(k, v);
  }

  if (daily && ["--cascade", "--opus", "--from"].some((k) => values.has(k))) { console.error(`--daily excludes --cascade, --opus and --from\n${RETRO_USAGE}`); return { exitCode: 2 }; }
  const opusId = values.get("--opus");
  if (opusId !== undefined && (values.has("--cascade") || !values.has("--from"))) { console.error(`--opus excludes --cascade and requires --from\n${RETRO_USAGE}`); return { exitCode: 2 }; }
  const cascadeRaw = values.get("--cascade");
  const cascade = cascadeRaw !== undefined ? Number(cascadeRaw) : NaN;
  if (!daily && opusId === undefined && (!cascadeRaw || !Number.isFinite(cascade))) { console.error(RETRO_USAGE); return { exitCode: 2 }; }

  const studio = resolve(values.get("--studio") ?? ".");
  if (!existsSync(join(studio, "bisellium.yml"))) { console.error(`${studio}: not a studio`); return { exitCode: 2 }; }

  let now = opts.now ?? new Date();
  if (values.has("--now")) {
    const parsed = instant(values.get("--now"));
    if (!parsed) { console.error("--now must be an ISO date"); return { exitCode: 2 }; }
    now = parsed;
  }

  if (daily) return runDailyRetro(studio, now);

  if (opusId !== undefined) {
    try {
      const triage: unknown = JSON.parse(readFileSync(resolve(values.get("--from")!), "utf8"));
      console.log(draftOpusRetro(studio, opusId, triage, now).path);
      return { exitCode: 0 };
    } catch (e) {
      console.error(oneLine((e as Error).message));
      return { exitCode: e instanceof RetroIoError ? 1 : 2 };
    }
  }

  let input: RetroInput = EMPTY_INPUT;
  const fromPath = values.get("--from");
  if (fromPath !== undefined) {
    const p = isAbsolute(fromPath) ? fromPath : resolve(fromPath);
    try {
      input = JSON.parse(readFileSync(p, "utf8")) as RetroInput;
    } catch (e) {
      console.error(`--from ${fromPath}: ${(e as Error).message}`);
      return { exitCode: 2 };
    }
  }

  try {
    const draft = draftRetro(studio, cascade, input, now);
    console.log(draft.path);
    return { exitCode: 0 };
  } catch (e) {
    console.error((e as Error).message);
    return { exitCode: 2 };
  }
}
