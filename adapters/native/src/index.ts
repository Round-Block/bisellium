/**
 * @bisellium/adapter-native — reads a Bisellium studio directory
 * (docs/ADOPTION.md) into a Snapshot. Snapshot-native: the core diffs
 * consecutive snapshots; this file only describes current state. The raw
 * readers are exported for `bisellium check`, which validates the same files.
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import { PROBATIO_STATUSES } from "@bisellium/schema";
import type {
  ActorKind,
  Actum,
  AutonomyLevel,
  Collegium,
  Lifecycle,
  Petitio,
  PetitioState,
  Probatio,
  ProbatioKind,
  ProbatioResult,
  ProbatioStatus,
  Provider,
  ProviderStatus,
  Sella,
  Snapshot,
  SnapshotAdapter,
  Stipendium,
  Opus,
} from "@bisellium/schema";
// @bisellium/providers imports readUsageProviders back from this module —
// a static import of @bisellium/providers here (as this file used to have)
// would be a real top-level ESM cycle. providerStatus() below dynamic-
// imports it instead, deferred to first call, so this module never
// statically depends on providers.

// Fixed lifecycle (ADOPTION.md): greenlit is the Patron's slate decision.
export const NATIVE_LIFECYCLE_ID = "bisellium";
export const STATES: Lifecycle["states"] = [
  { id: "backlog", name: "Backlog", phase: "backlog" },
  { id: "greenlit", name: "Greenlit", phase: "planned" },
  { id: "building", name: "Building", phase: "in_progress" },
  { id: "verifying", name: "Verifying", phase: "verifying" },
  { id: "review", name: "Review", phase: "awaiting_review" },
  { id: "done", name: "Done", phase: "done" },
  { id: "halted", name: "Halted", phase: "halted" },
];
export const ORDER = ["backlog", "greenlit", "building", "verifying", "review", "done"];

export interface Manifest {
  bisellium: number;
  studio: string;
  patron?: string;
  timezone?: string;
  /** W-127: the most numbered behaviours a brief may carry (`ready` and `check` enforce it);
   *  absent means no admission rule. */
  brief_behaviour_limit?: number;
  /** `autonomy` (L0–L3, dossier §10) defaults to "L1" when absent; an
   *  invalid value is `check`'s job to block (collegium.autonomy), not
   *  this reader's — it's passed through as-is. */
  collegia: { id: string; name: string; magister: string; fallback?: string; lex?: string; autonomy?: string }[];
  /** `harness`: the @bisellium/shim harness profile id `bisellium talk`
   *  drives this sella through — defaults to "claude-code" when absent.
   *  `retired` (W-089): the row is a historical seat — kept declared so
   *  every record that ever named it stays readable and its typo-catching
   *  membership rules stay blocking forever, but `resolveSeat`'s callers
   *  must refuse it as a live dispatch target (S3). Absent means live. */
  sellae: { id: string; collegium: string; kind?: ActorKind; model?: string; harness?: string; retired?: boolean; routes?: SeatRoute[] }[];
  /** W-531 (D-241): the role contract's switch and migration table. `since` is the cutover; `ids` maps each old
   *  sella id to its canonical seat (read forever); `live_until`, when set, ends an old id's live use. */
  sella_aliases?: SellaAliases;
  probationes: { id: string; name: string; kind: ProbatioKind; command?: string }[];
  wip_limit?: number;
  /** Overrides for the Defaults table in the dossier. */
  defaults?: Record<string, number>;
  /** Repo-root-relative paths additionally excluded from the SOURCE tree
   *  hash / dirty check (on top of the studio dir and `.bisellium/`, always
   *  excluded) — e.g. a studio nested in a monorepo alongside unrelated
   *  sibling studios or fixtures. See check.ts/verify.ts. */
  source_excludes?: string[];
  standing_rules?: string[];
  /** D-023 §2: the six role-named tiers (fast/mid/high/escalation/build/
   *  review) and their current model holders. Optional — a manifest
   *  declaring neither this nor `munera` parses, checks and serves exactly
   *  as before (no migration). The screen renders from these records; it
   *  dispatches on neither (W-065). */
  tiers?: { id: string; model?: string }[];
  /** D-023 §2: the nine munera (task types) mapped to a tier id. */
  munera?: { id: string; tier: string }[];
  /** D-015: how an opus branch reaches the trunk is a setting, not a fixed
   *  flow. Absent entirely ⇒ today's only behaviour (fast-forward only, no
   *  push, no PR) — `bisellium merge` (packages/cli/src/branch.ts) is the
   *  reader. */
  integration?: {
    /** "fast_forward" (default) | "rebase" | "merge_commit". */
    strategy?: string;
    /** Push the trunk to origin after a successful merge. Default: false. */
    push?: boolean;
    /** `git pull` the trunk again after that push. Default: false; ignored
     *  when `push` is false. */
    pull_after_push?: boolean;
    pr?: {
      /** A PR must carry the change to the trunk instead of `merge` landing
       *  it directly. Default: false. PR creation itself is out of scope
       *  here (W-028) — `bisellium merge` stops short of opening one. */
      required?: boolean;
      /** sella id that reviews the PR. Advisory; nothing here opens the PR. */
      reviewer?: string;
    };
  };
}

export interface FrontMatter<T> {
  data: T;
  body: string;
  raw: string;
}

/** Parses a front-matter document already in memory — the same shape
 *  `readFront` reads off disk, reused by a caller that gets the raw text
 *  from somewhere else (e.g. `git show <ref>:<path>`, packages/cli/src/
 *  branch.ts B5.1) instead of the filesystem. `label` is only used in the
 *  thrown error message. */
export function parseFrontMatter<T>(raw: string, label = "<content>"): FrontMatter<T> {
  const stripped = raw.replace(/^﻿/, "");
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(stripped);
  if (!m) throw new Error(`${label}: missing front matter`);
  const data = (parseYaml(m[1] ?? "") ?? {}) as T;
  return { data, body: (m[2] ?? "").trim(), raw: stripped };
}

export function readFront<T>(path: string): FrontMatter<T> {
  return parseFrontMatter<T>(readFileSync(path, "utf8"), path);
}

export function listMd(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .sort()
    .map((f) => join(dir, f));
}

/**
 * ISO 8601 week (Monday start, week containing the year's first Thursday) of
 * `date`, in UTC — e.g. "2026-W38". Burn is computed only for the aerarium
 * period this matches; other periods are period-blind by design (ADOPTION.md:
 * burn is derived per period, not summed across all of history).
 */
export function isoWeek(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = (d.getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
  d.setUTCDate(d.getUTCDate() - dayNum + 3); // Thursday of this ISO week
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const firstDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNum + 3);
  const week = 1 + Math.round((d.getTime() - firstThursday.getTime()) / (7 * 86_400_000));
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** Strips a paired delimiter (`*` or `_`) acting as markdown emphasis —
 *  paired, and adjacent to a non-word character on the outside — leaving it
 *  alone everywhere else, so `snake_case_name` and `a*b` survive intact
 *  (W-076 land 7). */
function stripEmphasis(text: string, delim: "*" | "_"): string {
  const d = delim === "*" ? "\\*" : "_";
  const re = new RegExp(`(?<![\\w${d}])${d}([^\\s${d}](?:[^${d}]*[^\\s${d}])?)${d}(?![\\w])`, "g");
  return text.replace(re, "$1");
}

/**
 * W-076: a petitio's inbox subject when the `subject:` front-matter key is
 * absent (or present-and-invalid — `check.ts`'s `petitio.subject` rule
 * blocks that case; this function is never asked to rescue it). A legacy
 * fallback, not a correct subject: first paragraph (not first *line* — the
 * whole fix for wrap-artifact mid-sentence cuts), unwrapped, markdown
 * stripped, capped at 120 characters total including the ellipsis. Cuts at
 * the last space at or before the boundary; when no space exists there (a
 * single token longer than the cap, e.g. a long URL), cuts mid-word at the
 * boundary — the one deliberate mid-word exception.
 */
export function deriveSubject(body: string): string {
  const firstParagraph = (body.split(/\r?\n\s*\r?\n/)[0] ?? "").trim();
  let s = firstParagraph.replace(/\s+/g, " ").trim();
  s = s.replace(/^#+\s*/, ""); // leading heading marker(s)
  s = s.replace(/`([^`]*)`/g, "$1"); // inline code
  s = s.replace(/\*\*([^*]+)\*\*/g, "$1"); // bold
  s = s.replace(/__([^_]+)__/g, "$1"); // bold (underscore form)
  s = s.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1"); // [text](url)
  s = stripEmphasis(s, "*");
  s = stripEmphasis(s, "_");
  s = s.replace(/\s+/g, " ").trim();

  const LIMIT = 120;
  if (s.length > LIMIT) {
    // W-076 censor round 1 (F1): the last-space search window is the full
    // 120-char boundary, not LIMIT-1 — a word ending exactly at index 119
    // (P-010's "gap") has its trailing space AT that index, one past a
    // LIMIT-1 window, and was being discarded whole. The no-space fallback
    // still cuts at LIMIT-1 (budget), leaving room for the ellipsis.
    const window = s.slice(0, LIMIT);
    const lastSpace = window.lastIndexOf(" ");
    const cut = lastSpace > 0 ? window.slice(0, lastSpace) : s.slice(0, LIMIT - 1);
    s = `${cut}…`;
  }
  return s;
}

function posture(allowance: number | undefined, burn: number | undefined): ProviderStatus {
  if (allowance === undefined || burn === undefined) return "unknown";
  const r = burn / allowance;
  if (r >= 1) return "limited";
  if (r >= 0.85) return "closeout";
  if (r >= 0.6) return "conserve";
  return "ok";
}

export function readManifest(root: string): Manifest {
  return readManifestText(readFileSync(join(root, "bisellium.yml"), "utf8"));
}

/** W-704 (review r1 finding 1): `readManifest`'s checks on manifest text, so a copy read from a branch is admitted or
 *  refused by the same rules as the checkout's. */
export function readManifestText(text: string): Manifest {
  const m = parseYaml(text) as Manifest;
  // W-531: a refused alias table refuses the manifest, so no runtime reader resolves, writes or dispatches through it
  if (typeof m === "object" && m !== null && (m as { sella_aliases?: unknown }).sella_aliases !== undefined) {
    const read = readSellaAliases(m);
    if ("error" in read) throw new Error(`${SELLA_ALIASES_REFUSED}: ${read.error.join("; ")}`);
  }
  // W-704: a seat row's declared routes are read strictly, so no dispatch runs on a route the row never declared
  const routes = typeof m === "object" && m !== null && Array.isArray(m.sellae) ? routesProblems(m.sellae) : [];
  if (routes.length > 0) throw new Error(`${SEAT_ROUTES_REFUSED}: ${routes.join("; ")}`);
  return m;
}

/** W-704: the prefix of `readManifest`'s refusal of a bad seat row `routes`. */
export const SEAT_ROUTES_REFUSED = "bisellium.yml#sellae routes are refused";

/** W-704 (D-243 item 2): one other model/harness pair a dispatch of a seat may run on. */
export interface SeatRoute {
  model: string;
  harness?: string;
}

/** W-704: why each row's `routes` is malformed: absent, or a list of `{ model, harness? }` mappings with non-empty string
 *  values in which each harness occurs once, the row's own harness included (a missing harness reads as claude-code), so a
 *  harness selects one whole model/harness pair. check reports these as manifest.shape. */
export function routesProblems(sellae: readonly unknown[]): string[] {
  const out: string[] = [];
  sellae.forEach((row, i) => {
    if (typeof row !== "object" || row === null || !("routes" in row)) return;
    const routes = (row as { routes?: unknown }).routes;
    const at = `sellae[${i}].routes`;
    if (!Array.isArray(routes)) return void out.push(`${at} must be a list of { model, harness? }`);
    const own = (row as { harness?: unknown }).harness;
    const seen = new Set<string>([typeof own === "string" ? own : "claude-code"]);
    routes.forEach((r, j) => {
      const ok = typeof r === "object" && r !== null && !Array.isArray(r) && Object.keys(r).every((k) => k === "model" || k === "harness");
      const { model, harness } = (ok ? r : {}) as { model?: unknown; harness?: unknown };
      if (!ok || typeof model !== "string" || model === "" || (harness !== undefined && (typeof harness !== "string" || harness === "")))
        return void out.push(`${at}[${j}] must be { model, harness? } with non-empty strings`);
      const on = typeof harness === "string" ? harness : "claude-code";
      if (seen.has(on)) out.push(`${at}[${j}] repeats harness ${on}: a seat runs one model per harness (its row's own pair or one route)`);
      seen.add(on);
    });
  });
  return out;
}

/** W-704: whether a seat row declares `{ model, harness }` as a route of its own (a missing harness is claude-code). */
function declaresRoute(seat: { routes?: unknown }, model: string | undefined, harness: string): boolean {
  return Array.isArray(seat.routes) && seat.routes.some((r) => typeof r === "object" && r !== null && (r as SeatRoute).model === model && ((r as SeatRoute).harness ?? "claude-code") === harness);
}

/** W-704: why `model`, recorded by `sella` (`verdict --model`, `review --model`), is refused: the seat's row declares a model
 *  or routes and `model` is none of them, so a row cannot drift from what the seat really runs. Undefined when `model` is
 *  absent, the sella resolves to no row (the verb's own refusal), or the row declares no model and no routes. */
export function modelRefusal(manifest: { sellae?: readonly SeatLike[]; sella_aliases?: unknown }, sella: string, model: string | undefined): string | undefined {
  if (model === undefined || !Array.isArray(manifest.sellae)) return undefined;
  const seat = resolveSeat(manifest, sella)?.seat as (SeatLike & { model?: unknown; routes?: unknown }) | undefined;
  if (seat === undefined) return undefined;
  const routes = Array.isArray(seat.routes) ? seat.routes.map((r) => (typeof r === "object" && r !== null ? (r as { model?: unknown }).model : undefined)) : [];
  const declared = [seat.model, ...routes].filter((m): m is string => typeof m === "string");
  if (declared.length === 0 || declared.includes(model)) return undefined;
  return `--model ${model} is not a model sella "${seat.id}" declares (${declared.join(", ")}): name its row's model or one of its routes, or declare the route in bisellium.yml`;
}

/** W-704 (D-243 item 2): the model and harness a dispatch of `resolved` runs on: the routing its old id recorded when the seat
 *  declares that route (`routes`), else the seat row's own. A routing the seat does not declare is aliasLiveUse's refusal. */
export function seatRoute(
  manifest: { sellae?: readonly SeatLike[]; sella_aliases?: unknown },
  resolved: { seat: SeatLike & { model?: string; harness?: string; routes?: unknown }; alias?: string },
): { model: string | undefined; harness: string } {
  const own = { model: resolved.seat.model, harness: resolved.seat.harness ?? "claude-code" };
  const was = resolved.alias === undefined ? undefined : aliasRouting(manifest, resolved.alias);
  if (was === undefined) return own;
  const route = { model: was.model ?? own.model, harness: was.harness ?? own.harness };
  return declaresRoute(resolved.seat, route.model, route.harness) ? route : own;
}

/** W-704 (D-243 item 2): the pair a talk dispatch of `resolved` (an id as named, before `enterSeat`) runs on. With no
 *  `harness`, `seatRoute`'s. An explicit harness selects one whole declared pair: the route on that harness, else the row's
 *  own model (master's reading); it is refused when the old id names a declared route on another harness. */
export function dispatchRoute(
  manifest: { sellae?: readonly SeatLike[]; sella_aliases?: unknown },
  resolved: { seat: SeatLike & { model?: string; harness?: string; routes?: unknown }; alias?: string },
  harness?: string,
): { model: string | undefined; harness: string } | { error: string } {
  const route = seatRoute(manifest, resolved);
  if (harness === undefined) return route;
  const own = { model: resolved.seat.model, harness: resolved.seat.harness ?? "claude-code" };
  if ((route.model !== own.model || route.harness !== own.harness) && harness !== route.harness)
    return { error: `--harness ${harness} conflicts with the route "${resolved.alias ?? resolved.seat.id}" names (${route.model ?? "no declared model"} on ${route.harness}): name "${resolved.seat.id}" with --harness ${harness}, or drop --harness` };
  if (harness === route.harness) return route;
  const routes = Array.isArray(resolved.seat.routes) ? (resolved.seat.routes as unknown[]) : [];
  const declared = routes.find((r): r is SeatRoute => typeof r === "object" && r !== null && ((r as SeatRoute).harness ?? "claude-code") === harness);
  return { model: declared?.model ?? own.model, harness };
}

/** W-704 (D-243 item 5; D-266 required fix 2): the production collegium's magister as its canonical seat, the one resolution
 *  next, the sweep (scripts/sweep-traditio-stage.mjs) and fix-route read: a row or a valid `sella_aliases` old id
 *  (`resolveSeat`, on a manifest `readManifest` admitted); why not when it resolves through neither. The manifest is a mapping
 *  whose `collegia` is a list with zero production rows (the built-in "producer") or exactly one; a scalar manifest, a
 *  `collegia` that is no list and duplicate production rows are refused, naming the form. */
export function productionMagister(manifest: { collegia?: readonly unknown[]; sellae?: readonly SeatLike[]; sella_aliases?: unknown }): { id: string } | { error: string } {
  const m: unknown = manifest;
  if (typeof m !== "object" || m === null || Array.isArray(m)) return { error: "bisellium.yml: the manifest is not a mapping" };
  const collegia = (m as { collegia?: unknown }).collegia;
  if (!Array.isArray(collegia)) return { error: "bisellium.yml#collegia is not a list" };
  const rows = (collegia as unknown[]).filter((c) => typeof c === "object" && c !== null && (c as { id?: unknown }).id === "production");
  if (rows.length === 0) return { id: "producer" };
  if (rows.length > 1) return { error: `bisellium.yml#collegia declares the production collegium ${rows.length} times; exactly one row names the magister` };
  const magister = (rows[0] as { magister?: unknown }).magister;
  if (typeof magister !== "string" || resolveSeat(manifest, magister) === undefined)
    return { error: `bisellium.yml: the production collegium's magister ${JSON.stringify(magister ?? null)} is not a declared sella (a row or a sella_aliases id)` };
  return { id: canonicalSella(manifest, magister) };
}

/** W-531: the prefix of `readManifest`'s refusal of a bad `sella_aliases` table. */
export const SELLA_ALIASES_REFUSED = "bisellium.yml#sella_aliases is refused";

/** W-153: the declared milestones of `<root>/milestones.yml` — the Status page script's own reader's contract:
 *  undefined when the file is absent; throws naming the file when it does not parse or has no `milestones` list. */
export function readMilestones(root: string): { id: string; title: string; weight: number; exit: unknown }[] | undefined {
  const path = join(root, "milestones.yml");
  if (!existsSync(path)) return undefined;
  let doc: { milestones?: unknown } | null;
  try {
    doc = parseYaml(readFileSync(path, "utf8")) as { milestones?: unknown } | null;
  } catch (e) {
    throw new Error(`${path} does not parse: ${(e as Error).message.split("\n")[0]}`);
  }
  if (!Array.isArray(doc?.milestones)) throw new Error(`${path} needs a "milestones" list`);
  return (doc.milestones as { id: string; title: string; weight: number; exit: unknown }[]).map(({ id, title, weight, exit }) => ({ id, title, weight, exit }));
}

// ---------------------------------------------------------------------------
// W-089 — Seam S1/S2: seats are templates, instance identity is minted at
// dispatch. Both live here (not in @bisellium/cli or @bisellium/commands)
// because this is the lowest package every class-B consumer named in the
// brief's census — context/talk/tick/delegate/probe/hooks (all of which
// already import @bisellium/adapter-native) and `check` itself — can import
// without a cycle.
// ---------------------------------------------------------------------------

/** The minimal shape `resolveSeat` needs off a `sellae` row — a subset of
 *  `Manifest["sellae"][number]`, so `check.ts` (which parses `bisellium.yml`
 *  itself, ahead of full shape validation) can build one of these off its
 *  own raw rows without importing the rest of the manifest contract. */
export interface SeatLike {
  id: string;
  retired?: boolean;
}

export interface ResolvedSeat<T extends SeatLike> {
  seat: T;
  /** Present only when `id` was `<seat>.<instance>` — an exact declared id
   *  (template or a historical tombstone) resolves with none. */
  instance?: string;
  /** W-531: present when `id` (or its seat prefix) was an old id read through `sella_aliases.ids`. */
  alias?: string;
}

/**
 * Seam S1 (W-089): the single authority on what a sella id means against a
 * manifest's `sellae` roster. Every membership test and row lookup goes
 * through this — no caller re-implements `id.split(".")` or `sellae.find`.
 *
 * An exact declared id (a live template or a `retired: true` tombstone)
 * resolves with `instance` absent; exact match is tried first. Otherwise the
 * substring before the FIRST "." is taken as the seat id and the (non-empty)
 * remainder as `instance` — the seat itself is matched whole, never split on
 * "-", so a hyphenated seat id (`builder-codex`) still parses
 * `builder-codex.W-100` correctly. `ghost`, `ghost.W-089`, `builder.` (empty
 * instance) and any other prefix that names nothing declared all return
 * `undefined`.
 *
 * A retired row still resolves — reads must work forever. Resolution is NOT
 * permission to dispatch: the caller reads `resolved.seat.retired` and
 * applies its own live/historical policy (behaviour 6).
 */
export function resolveSeat<T extends SeatLike>(manifest: { sellae?: readonly T[]; sella_aliases?: unknown }, id: string): ResolvedSeat<T> | undefined {
  if (!id) return undefined;
  const rows = manifest.sellae ?? [];
  const exact = rows.find((r) => r.id === id);
  if (exact) return { seat: exact };
  // W-531: an old id is read through the alias table, one hop, forever (a `from` is never a row, check: manifest.aliases).
  const aliases = aliasTable(manifest);
  const viaAlias = (old: string): T | undefined => {
    const to = aliases.get(old);
    return to === undefined ? undefined : rows.find((r) => r.id === to);
  };
  const aliased = viaAlias(id);
  if (aliased) return { seat: aliased, alias: id };

  const dot = id.indexOf(".");
  if (dot <= 0) return undefined; // no "." at all, or an empty seat prefix
  const instance = id.slice(dot + 1);
  if (instance.length === 0) return undefined; // "builder." — empty instance
  const prefix = id.slice(0, dot);
  const seat = rows.find((r) => r.id === prefix);
  if (seat) return { seat, instance };
  const aliasedSeat = viaAlias(prefix);
  return aliasedSeat ? { seat: aliasedSeat, instance, alias: prefix } : undefined;
}

/** W-531: what `resolveSeat` and `sameSella` read: the roster and its alias table. */
export type SeatRoster = { sellae?: readonly SeatLike[]; sella_aliases?: unknown };

/** W-531: the roster of the officina at `root`, or an empty one when its manifest cannot be read; a refused
 *  `sella_aliases` table is thrown, never read as an empty roster. */
export function rosterAt(root: string): SeatRoster {
  try {
    return readManifest(root);
  } catch (e) {
    if ((e as Error).message.startsWith(SELLA_ALIASES_REFUSED) || (e as Error).message.startsWith(SEAT_ROUTES_REFUSED)) throw e;
    return {};
  }
}

/** W-531: the id a record written now names for `id`: its canonical seat (and instance); an unresolved id unchanged. */
export function canonicalSella(manifest: { sellae?: readonly SeatLike[]; sella_aliases?: unknown }, id: string): string {
  const r = resolveSeat(manifest, id);
  if (r === undefined) return id;
  return r.instance === undefined ? r.seat.id : `${r.seat.id}.${r.instance}`;
}

/** W-531: two sella ids name the same seat (and instance), an old id read as its canonical one. */
export function sameSella(manifest: { sellae?: readonly SeatLike[]; sella_aliases?: unknown }, a: string | undefined, b: string | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  return a === b || canonicalSella(manifest, a) === canonicalSella(manifest, b);
}

// Mirrors packages/cli/src/check.ts's ID_RE exactly (S2's own containment
// invariant) — NOT an import: @bisellium/adapter-native sits below
// @bisellium/cli in the dependency graph (cli already depends on this
// package), so importing check.ts's copy back would be a real cycle. Kept
// in lockstep by hand; check.ts:37 itself is unchanged by this opus.
const SEAT_INSTANCE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/**
 * Seam S2 (W-089): the single authority that joins a resolved live builder
 * template to an opus id — `seatInstance("builder", "W-089") ===
 * "builder.W-089"`. No caller may spell `` `${seat}.${opus}` `` itself.
 *
 * Refuses (returns `undefined`) rather than ever handing back a bad id: when
 * either operand is empty, or the joined string contains a doubled dot, or
 * it fails the same character-class invariant every id in this system is
 * held to (ID_RE).
 */
export function seatInstance(seatId: string, opusId: string): string | undefined {
  if (!seatId || !opusId) return undefined;
  const candidate = `${seatId}.${opusId}`;
  if (candidate.includes("..")) return undefined;
  if (!SEAT_INSTANCE_ID_RE.test(candidate)) return undefined;
  return candidate;
}

/**
 * W-089 behaviour 6: the live template a retired row's own name suggests,
 * for the refusal message at the three group-A membership sites. Never
 * stored on the row — derived from what's actually declared, so it can
 * never drift out of sync with the manifest the way a hand-written
 * "replaced_by" field could.
 *
 * Candidates are every LIVE row sharing the retired row's collegium and
 * harness (`undefined === undefined` for "no harness declared" on both
 * sides). Among those, the retired id with its last `-<segment>` stripped
 * (`builder-a` → `builder`, `builder-sol` → `builder`) is preferred when it
 * names one of them exactly — this is what makes a codex-harness retiree
 * land on `builder-codex` rather than the first alphabetical engineering
 * seat. Falls back to the first candidate, or `undefined` when none exist.
 */
export function liveReplacementFor<T extends SeatLike & { collegium?: string; harness?: string }>(manifest: { sellae?: readonly T[] }, retired: T): T | undefined {
  const candidates = (manifest.sellae ?? []).filter((r) => r.retired !== true && r.collegium === retired.collegium && r.harness === retired.harness);
  if (candidates.length === 0) return undefined;
  const stem = retired.id.replace(/-[^-]+$/, "");
  return candidates.find((r) => r.id === stem) ?? candidates[0];
}

/** W-089 behaviours 4/5/8: the two live builder-class seat templates D-020/
 *  D-023 declare — the only seats the minter (`seatInstance`) is ever
 *  called for at a dispatch boundary, and the only rows `process.cascade`
 *  (hooks.ts) suppresses its warning for. A single shared definition so
 *  hooks.ts and run.ts (and any future dispatch boundary) can never drift
 *  on which two ids this means. */
export const BUILDER_CLASS_SEAT_IDS = new Set(["builder", "builder-codex"]);

/** W-531: the sella a write falls back to with no --sella and no $BISELLIUM_SELLA. `hooks.default_sella` when present:
 *  it must resolve (a row, an instance, an old id) and names its canonical seat, else the refusal; absent, "guest"
 *  (read through the alias table when declared, else the built-in guest identity). */
export function defaultSella(manifest: { sellae?: readonly SeatLike[]; sella_aliases?: unknown; hooks?: unknown }): string | { error: string } {
  const h = manifest.hooks as { default_sella?: unknown } | undefined;
  if (h?.default_sella === undefined) return canonicalSella(manifest, "guest");
  const d = h.default_sella;
  if (typeof d !== "string" || resolveSeat(manifest, d) === undefined) return { error: `hooks.default_sella ${JSON.stringify(d)} is not a declared sella in bisellium.yml` };
  return canonicalSella(manifest, d);
}

/** True when `resolved` names one of the two live (non-retired)
 *  builder-class templates — never true for a retired tombstone, an
 *  instance's own seat included. */
export function isBuilderClassSeat<T extends SeatLike>(resolved: ResolvedSeat<T> | undefined): boolean {
  // W-531: a row whose id, read relative to its own collegium, has role builder is builder-class in any officina
  // (a qualifier never changes the role: qa-reviewer-builder is a reviewer); the two legacy ids stay
  if (resolved === undefined || resolved.seat.retired === true) return false;
  const collegium = (resolved.seat as { collegium?: unknown }).collegium;
  return BUILDER_CLASS_SEAT_IDS.has(resolved.seat.id) || (typeof collegium === "string" && sellaRole(resolved.seat.id, collegium) === "builder");
}

/** The exact refusal text for a live-dispatch site (run.ts:160, writes.ts's
 *  handoff/emit --usage) naming a retired sella — pinned by W-089 behaviour
 *  6's own tests. Always names the resolved SEAT's own id, never the
 *  original (possibly instance-shaped) string the caller supplied. */
export function retiredDispatchMessage<T extends SeatLike & { collegium?: string; harness?: string }>(manifest: { sellae?: readonly T[] }, seat: T): string {
  const replacement = liveReplacementFor(manifest, seat);
  return replacement
    ? `sella "${seat.id}" is retired — dispatch "${replacement.id}" instead`
    : `sella "${seat.id}" is retired — no live replacement is declared for it`;
}

// ---------------------------------------------------------------------------
// W-531 (D-241) — the role contract: every live sella id is `{collegium}-{role}` (an optional `-<qualifier>` for a
// parallel variant), the collegium the row's own, the role one of ROLES. Old ids live on in `sella_aliases.ids`.
// ---------------------------------------------------------------------------

/** The role vocabulary (D-241 item 1; collated item 0(b)). */
export const ROLES = ["lead", "architect", "builder", "reviewer", "clerk", "runner", "guest"] as const;

export interface SellaAliases {
  since?: unknown;
  live_until?: unknown;
  ids?: unknown;
}

const QUALIFIER_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Why `id` breaks the name rule for a live row of `collegium`, or undefined when it keeps it. */
export function sellaNameProblem(id: string, collegium: string): string | undefined {
  if (!QUALIFIER_RE.test(collegium)) return `sella "${id}": collegium "${collegium}" is not lower-case words joined by "-" ([a-z0-9]+(-[a-z0-9]+)*)`;
  if (sellaRole(id, collegium) !== undefined) return undefined;
  return `sella "${id}" is not {collegium}-{role}: expected ${collegium}-<${ROLES.join("|")}>[-<qualifier>]`;
}

/** W-531: the role of `id` read relative to its row's `collegium`: `{collegium}-{role}` or `{collegium}-{role}-<qualifier>`,
 *  the role the first word after the collegium (so `qa-reviewer-builder` is a reviewer); undefined when the id keeps no
 *  role of ROLES or the collegium is not lower-case words. */
export function sellaRole(id: string, collegium: string): (typeof ROLES)[number] | undefined {
  if (!QUALIFIER_RE.test(collegium) || !id.startsWith(`${collegium}-`)) return undefined;
  const rest = id.slice(collegium.length + 1);
  const dash = rest.indexOf("-");
  const role = dash < 0 ? rest : rest.slice(0, dash);
  if (dash >= 0 && !QUALIFIER_RE.test(rest.slice(dash + 1))) return undefined;
  return (ROLES as readonly string[]).includes(role) ? (role as (typeof ROLES)[number]) : undefined;
}

/** W-531: one alias entry: the canonical seat, and the routing the old id ran on when the entry records one. */
export interface AliasEntry {
  to: string;
  model?: string;
  harness?: string;
  /** W-704 (D-262 B): a permanent name of the seat, interchangeable with its id: live forever, no notice, no expiry. */
  permanent?: true;
}

/** W-531: a fully valid `sella_aliases` table (readSellaAliases). */
export interface SellaAliasTable {
  since: string;
  live_until?: string;
  last_opus?: string;
  ids: Map<string, AliasEntry>;
}

const INSTANT_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{3}))?Z$/;
const PLAIN_SELLA_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

/** W-531: the epoch ms of a real, non-normalized UTC instant `YYYY-MM-DDTHH:MM:SS[.mmm]Z`; undefined for any other
 *  value, an impossible date (2027-02-30) or time (24:00:00) among them, which Date.parse would roll over. */
export function strictInstant(v: unknown): number | undefined {
  const m = typeof v === "string" ? INSTANT_RE.exec(v) : null;
  if (m === null) return undefined;
  const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4], m[5], m[6]].map(Number) as [number, number, number, number, number, number];
  // setUTCFullYear, not Date.UTC: Date.UTC remaps the years 0000-0099 to 1900-1999
  const back = new Date(0);
  back.setUTCFullYear(y, mo - 1, d);
  back.setUTCHours(h, mi, s, m[7] === undefined ? 0 : Number(m[7]));
  const t = back.getTime();
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d || back.getUTCHours() !== h || back.getUTCMinutes() !== mi || back.getUTCSeconds() !== s) return undefined;
  return t;
}

/** W-531: the one reading of `sella_aliases`. Absent: no table. Otherwise the table only when every part is valid (a
 *  mapping; `since` and `live_until` real instants, `live_until` after `since`; `last_opus` an opus id; `ids` a mapping
 *  of plain old ids, none a declared row, to a live declared row, as an id or `{ to, model?, harness? }`); any problem
 *  refuses the whole table, every problem named. `check` reports these as manifest.aliases; `readManifest` throws them;
 *  `aliasTable`, `aliasRouting`, `preCutoverInFlight` and `aliasLiveUse` read nothing from a refused table. */
export function readSellaAliases(manifest: { sellae?: readonly (SeatLike & { collegium?: string })[]; sella_aliases?: unknown }): { table: SellaAliasTable | undefined } | { error: string[] } {
  const t = manifest.sella_aliases;
  if (t === undefined) return { table: undefined };
  const isMap = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v) && !(v instanceof Date);
  if (!isMap(t)) return { error: ["sella_aliases must be a mapping { since, live_until?, last_opus?, ids }"] };
  const errors: string[] = [];
  const since = strictInstant(t["since"]);
  if (since === undefined) errors.push("since must be an ISO instant: a real UTC date and time, YYYY-MM-DDTHH:MM:SS[.mmm]Z (the cutover)");
  const untilRaw = t["live_until"];
  const until = untilRaw === undefined ? undefined : strictInstant(untilRaw);
  if (untilRaw !== undefined && (until === undefined || (since !== undefined && until <= since))) errors.push("live_until must be an ISO instant after since: a real UTC date and time, YYYY-MM-DDTHH:MM:SS[.mmm]Z");
  const last = t["last_opus"];
  if (last !== undefined && !(typeof last === "string" && /^[A-Za-z]+-[0-9]{1,15}$/.test(last))) errors.push("last_opus must be an opus id (the newest at the cutover)");
  const rows = manifest.sellae ?? [];
  const ids = new Map<string, AliasEntry>();
  const raw = t["ids"];
  if (!isMap(raw)) errors.push("ids must be a mapping of old sella id to canonical sella id");
  else
    for (const [from, entry] of Object.entries(raw)) {
      const shaped =
        typeof entry === "string" ||
        (isMap(entry) && Object.keys(entry).every((k) => ["to", "model", "harness", "permanent"].includes(k)) && ["model", "harness"].every((k) => entry[k] === undefined || (typeof entry[k] === "string" && entry[k] !== "")) && (entry["permanent"] === undefined || entry["permanent"] === true) && !(entry["permanent"] === true && (entry["model"] !== undefined || entry["harness"] !== undefined)));
      if (!shaped) errors.push(`alias "${from}" must be a sella id or { to, model?, harness? } or { to, permanent: true } with non-empty strings`);
      if (!PLAIN_SELLA_RE.test(from)) errors.push(`alias "${from}" must be a plain sella id`);
      if (rows.some((r) => r.id === from)) errors.push(`alias "${from}" is a declared sella; an old id is a row or an alias, never both`);
      const to = typeof entry === "string" ? entry : isMap(entry) ? entry["to"] : undefined;
      const target = typeof to === "string" ? rows.find((r) => r.id === to) : undefined;
      if (target === undefined || target.retired === true) errors.push(`alias "${from}" must name a live declared sella, not ${JSON.stringify(to)}`);
      else if (shaped) {
        const e = entry as string | Record<string, unknown>;
        ids.set(from, typeof e === "string" ? { to: e } : { to: target.id, ...(typeof e["model"] === "string" ? { model: e["model"] } : {}), ...(typeof e["harness"] === "string" ? { harness: e["harness"] } : {}), ...(e["permanent"] === true ? { permanent: true as const } : {}) });
      }
    }
  if (errors.length > 0) return { error: errors };
  return { table: { since: t["since"] as string, ...(typeof untilRaw === "string" ? { live_until: untilRaw } : {}), ...(typeof last === "string" ? { last_opus: last } : {}), ids } };
}

/** The entries of a valid `sella_aliases.ids` (old id -> canonical id); a refused table (readSellaAliases) reads as
 *  empty, so no old id resolves through it. */
export function aliasTable(manifest: { sellae?: readonly SeatLike[]; sella_aliases?: unknown }): Map<string, string> {
  const read = readSellaAliases(manifest);
  return "error" in read || read.table === undefined ? new Map() : new Map([...read.table.ids].map(([from, e]) => [from, e.to]));
}

/** W-531: the model and harness an old id ran on, when its entry is `{ to, model?, harness? }` (a string entry has none). */
export function aliasRouting(manifest: { sellae?: readonly SeatLike[]; sella_aliases?: unknown }, old: string): { model?: string; harness?: string } | undefined {
  const read = readSellaAliases(manifest);
  const e = "error" in read ? undefined : read.table?.ids.get(old);
  if (e === undefined || (e.model === undefined && e.harness === undefined)) return undefined;
  return { ...(e.model !== undefined ? { model: e.model } : {}), ...(e.harness !== undefined ? { harness: e.harness } : {}) };
}

/** W-531 (SPLIT 5): the opera that keep old ids live past `live_until`: every opus numbered at or below
 *  `sella_aliases.last_opus` (the newest id at the cutover) that is in flight (greenlit, building, verifying, review). */
export function preCutoverInFlight(root: string, manifest: { sellae?: readonly SeatLike[]; sella_aliases?: unknown }): string[] {
  const read = readSellaAliases(manifest);
  const last = "error" in read ? undefined : read.table?.last_opus;
  const m = typeof last === "string" ? /^([A-Za-z]+)-(\d{1,15})$/.exec(last) : null;
  if (m === null) return [];
  const out: string[] = [];
  let files: string[];
  try {
    files = listMd(join(root, "opera"));
  } catch {
    return [];
  }
  for (const p of files) {
    const id = p.slice(p.lastIndexOf("/") + 1, -3);
    const n = new RegExp(`^${m[1]}-(\\d{1,15})$`).exec(id);
    if (n === null || Number(n[1]) > Number(m[2])) continue;
    try {
      const state = readFront<{ state?: unknown }>(p).data.state;
      if (state === "greenlit" || state === "building" || state === "verifying" || state === "review") out.push(id);
    } catch {
      continue;
    }
  }
  return out.sort();
}

/** W-531: the live-use posture of a seat resolved through an alias. Undefined when it was not named by an old id; a
 *  notice while old ids are live; an error once `sella_aliases.live_until` is past. Reads are never refused. */
export function aliasLiveUse(
  manifest: { sellae?: readonly SeatLike[]; sella_aliases?: unknown },
  resolved: { seat: SeatLike & { model?: string; harness?: string }; alias?: string },
  now: Date,
  inFlight: readonly string[] = [],
): { notice: string } | { error: string } | undefined {
  if (resolved.alias === undefined) return undefined;
  const said = `sella "${resolved.alias}" is now "${resolved.seat.id}"`;
  const read0 = readSellaAliases(manifest);
  // W-704 (D-262 B): a permanent name is the seat's own: live with no notice and no expiry
  if (!("error" in read0) && read0.table?.ids.get(resolved.alias)?.permanent === true) return undefined;
  // a dispatch never silently changes model or harness: an old id whose entry names another routing is refused live,
  // unless the seat declares that routing as one of its routes (W-704, D-243 item 2): the dispatch then runs it (seatRoute)
  const was = aliasRouting(manifest, resolved.alias);
  const runs = { model: resolved.seat.model, harness: resolved.seat.harness ?? "claude-code" };
  const declared = was !== undefined && declaresRoute(resolved.seat as { routes?: unknown }, was.model ?? runs.model, was.harness ?? runs.harness);
  if (was !== undefined && !declared && ((was.model !== undefined && was.model !== runs.model) || (was.harness !== undefined && was.harness !== runs.harness)))
    return { error: `${said}, which runs ${runs.model ?? "no declared model"} on ${runs.harness}, not ${was.model ?? runs.model ?? "?"} on ${was.harness ?? runs.harness}: name "${resolved.seat.id}" and dispatch its routing explicitly` };
  const read = readSellaAliases(manifest);
  if ("error" in read) return { error: `${SELLA_ALIASES_REFUSED}: ${read.error.join("; ")}` };
  const untilAt = read.table?.live_until;
  const until = untilAt === undefined ? undefined : strictInstant(untilAt);
  if (until !== undefined && now.getTime() >= until) {
    if (inFlight.length === 0) return { error: `${said}: old ids are read-only since ${untilAt!}` };
    return { notice: `${said}; old ids stay live past ${untilAt!} while pre-cutover opera are open (${inFlight.join(", ")}); this write records "${resolved.seat.id}"` };
  }
  return { notice: `${said}; this write records "${resolved.seat.id}"` };
}

/** W-531: where an old id enters (a verb's seat argument): the canonical id, instance kept, with the live-use notice,
 *  or the refusal; judged at the command's own `now`. An id that is no old id (or resolves to nothing) passes unchanged. */
export function enterSeat(
  root: string,
  manifest: { sellae?: readonly SeatLike[]; sella_aliases?: unknown },
  id: string,
  now: Date,
): { id: string; notice?: string } | { error: string } {
  const resolved = resolveSeat(manifest, id);
  if (resolved?.alias === undefined) return { id };
  const live = aliasLiveUse(manifest, resolved, now, preCutoverInFlight(root, manifest));
  if (live !== undefined && "error" in live) return live;
  return { id: canonicalSella(manifest, id), ...(live === undefined ? {} : { notice: live.notice }) };
}

export function describeLifecycle(manifest: Manifest): Lifecycle {
  const gates: Probatio[] = manifest.probationes.map((g) => ({ id: g.id, name: g.name, kind: g.kind, command: g.command }));
  const patron = manifest.patron ?? "patron";
  // W-704 (D-266 S7): the halted actor is the production magister productionMagister resolves; one it refuses refuses here too
  let production = "production";
  if (manifest.collegia.some((d) => d.id === "production")) {
    const magister = productionMagister(manifest);
    if ("error" in magister) throw new Error(magister.error);
    production = magister.id;
  }
  const actorsFor = (to: string): string[] | undefined =>
    to === "greenlit" ? [patron] : to === "done" ? ["merge-script"] : to === "halted" ? [production] : undefined;
  const transitions: Lifecycle["transitions"] = ORDER.slice(1).map((to, i) => ({ from: ORDER[i]!, to, actors: actorsFor(to) }));
  for (const s of ORDER) if (s !== "done") transitions.push({ from: s, to: "halted", actors: actorsFor("halted") });
  return { id: NATIVE_LIFECYCLE_ID, states: STATES, transitions, gates, wipLimit: manifest.wip_limit };
}

/** A record that replaces an opus's disk file for one snapshot (W-129): already parsed and validated by its caller. */
export type OpusOverlay = (opusId: string) => { data: object; body: string } | undefined;

const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * W-129: the shape a record must have before `snapshotDir` may map it on behalf of someone else's file (a branch's
 * record, read by `apps/server`). A reason, or `undefined` when valid. It accepts exactly what `check` accepts for
 * these fields, so no valid record is rejected; it exists so one malformed record can never take a snapshot down.
 */
export function validateOpusFront(data: unknown): string | undefined {
  if (!isPlainObject(data)) return "record is not a mapping";
  if (typeof data["id"] !== "string") return "id is not a string";
  // Every string the board renders from a record must be a string (React throws on an object child).
  for (const key of ["sella", "kind", "collegium"])
    if (data[key] !== undefined && typeof data[key] !== "string") return `${key} is not a string`;
  if (typeof data["state"] !== "string" || !STATES.some((s) => s.id === data["state"])) return "state is not a declared state";
  const gates = data["probationes"];
  if (gates !== undefined) {
    if (!isPlainObject(gates)) return "probationes is not a mapping";
    for (const gate of Object.values(gates)) {
      if (!isPlainObject(gate)) return "a gate is not a mapping";
      if (typeof gate["status"] !== "string" || !(PROBATIO_STATUSES as readonly string[]).includes(gate["status"])) return "a gate status is not valid";
      for (const key of ["evidence", "certifies"])
        if (gate[key] !== undefined && typeof gate[key] !== "string") return `a gate ${key} is not a string`;
    }
  }
  const tokens = data["tokens"];
  if (tokens !== undefined && !(typeof tokens === "number" && Number.isFinite(tokens))) return "tokens is not a finite number";
  if (data["traditio"] !== undefined && !isPlainObject(data["traditio"])) return "traditio is not a mapping";
  if (data["title"] !== undefined && typeof data["title"] !== "string") return "title is not a string";
  return undefined;
}

export function snapshotDir(root: string, projectId: string, now: Date = new Date(), overlay?: OpusOverlay): Snapshot {
  const manifest = readManifest(root);
  const currentPeriod = isoWeek(now);

  const collegia: Collegium[] = manifest.collegia.map((d) => ({
    id: d.id,
    projectId,
    name: d.name,
    magisterRoleId: d.magister,
    fallbackRoleId: d.fallback,
    lexHref: d.lex,
    // check.ts validates the declared value (collegium.autonomy); an
    // invalid string still passes through here rather than being silently
    // coerced, so a consumer that skips check can't mistake garbage for L1.
    autonomy: (d.autonomy as AutonomyLevel | undefined) ?? "L1",
  }));

  const sellae: Sella[] = manifest.sellae.map((s) => ({
    id: s.id,
    roleId: s.id,
    projectId,
    kind: s.kind ?? "agent",
    collegiumId: s.collegium,
    // retired (W-089): only ever `true` on a row, never written `false` —
    // consumers that don't care about it can ignore the key entirely.
    meta: { model: s.model, ...(s.retired ? { retired: true } : {}) },
  }));

  interface OpusFront {
    id: string;
    title: string;
    kind?: string;
    collegium?: string;
    sella?: string;
    state: string;
    probationes?: Record<string, { status: ProbatioStatus; evidence?: string; certifies?: string }>;
    tokens?: number;
    heartbeat?: string;
    review_round?: number;
    traditio?: Record<string, string>;
    resume_when?: string;
  }
  const toOpus = (data: OpusFront, body: string): Opus => {
    const probationes: Record<string, ProbatioResult> = {};
    for (const [id, g] of Object.entries(data.probationes ?? {})) {
      probationes[id] = {
        status: g.status,
        evidence: g.evidence ? { href: g.evidence, certifies: g.certifies } : undefined,
      };
    }
    return {
      id: data.id,
      projectId,
      kind: data.kind ?? "task",
      lifecycleId: NATIVE_LIFECYCLE_ID,
      state: data.state,
      probationes,
      meta: {
        title: data.title,
        collegium: data.collegium,
        sella: data.sella,
        tokens: data.tokens,
        heartbeat: data.heartbeat,
        reviewRound: data.review_round,
        traditio: data.traditio,
        resumeWhen: data.resume_when,
        notes: body,
      },
    };
  };
  const opera: Opus[] = listMd(join(root, "opera")).map((p) => {
    const { data, body } = readFront<OpusFront>(p);
    // W-129: a supplied (already validated) record replaces the disk file; if mapping it throws, the disk file stands.
    const replacement = overlay?.(data.id);
    if (replacement !== undefined) {
      try {
        return toOpus(replacement.data as OpusFront, replacement.body);
      } catch {
        // fall through to the disk record
      }
    }
    return toOpus(data, body);
  });

  interface PetitioFront { id: string; opus: string; from: string; to: string; state: PetitioState; opened?: string; subject?: unknown }
  const petitiones: Petitio[] = listMd(join(root, "petitiones")).map((p) => {
    const { data, body } = readFront<PetitioFront>(p);
    // `subject:`, when present and a non-blank string, is authoritative
    // (W-076 design §1) — verbatim, even when the body would derive
    // something else, even when the body is empty. A present-but-invalid
    // value (blank, whitespace-only, non-string) is check.ts's
    // `petitio.subject` rule's problem to block, not this reader's to
    // rescue — it still falls through to the derivation here only because
    // the schema field is required and something has to occupy it.
    // Absent, or the derivation's own output is empty (an empty/whitespace
    // body), falls back to the petitio id rather than a blank label.
    const front = typeof data.subject === "string" && data.subject.trim().length > 0 ? data.subject : undefined;
    const derived = deriveSubject(body);
    return {
      id: data.id,
      opusId: data.opus,
      openedBy: data.from === "patron" ? "you" : data.from,
      counterparty: data.from === "patron" ? data.to : data.from,
      state: data.state,
      openedAt: data.opened,
      subject: front ?? (derived || data.id),
      body,
    };
  });

  interface ActumFront { author: string; kind: Actum["kind"]; title: string; at: string; evidence?: { label: string; href: string }[] }
  const acta: Actum[] = listMd(join(root, "acta")).map((p) => {
    const { data, body } = readFront<ActumFront>(p);
    return {
      id: p.split(/[\\/]/).pop()!.replace(/\.md$/, ""),
      projectId,
      authorRoleId: data.author,
      at: String(data.at),
      kind: data.kind,
      title: data.title,
      body,
      evidence: data.evidence ?? [],
    };
  });

  // Burn is derived: the sum of item tokens per collegium. Any burn figure
  // written in the aerarium file is ignored (derive, never mirror).
  const burnFor = (collegiumId: string): number =>
    opera
      .filter((w) => w.meta["collegium"] === collegiumId)
      .reduce((n, w) => n + (typeof w.meta["tokens"] === "number" ? (w.meta["tokens"] as number) : 0), 0);
  const stipendia: Stipendium[] = [];
  const aerariumDir = join(root, "aerarium");
  if (existsSync(aerariumDir)) {
    for (const f of readdirSync(aerariumDir).filter((f) => f.endsWith(".yml")).sort()) {
      const b = parseYaml(readFileSync(join(aerariumDir, f), "utf8")) as {
        period: string;
        collegia: Record<string, { stipendium_tokens?: number }>;
      };
      const period = String(b.period);
      const isCurrent = period === currentPeriod;
      for (const [collegiumId, v] of Object.entries(b.collegia)) {
        // Burn is only meaningful for the period containing `now` — a past
        // or future aerarium file gets burn 0 and an honest "unknown"
        // posture rather than the same all-time total repeated per file.
        const burn = isCurrent ? burnFor(collegiumId) : 0;
        stipendia.push({
          collegiumId,
          period,
          allowance: { tokens: v.stipendium_tokens },
          burn: { tokens: burn },
          posture: isCurrent ? posture(v.stipendium_tokens, burn) : "unknown",
        });
      }
    }
  }

  const providers = readUsageProviders(root).providers;

  return { sellae, opera, providers, acta, collegia, stipendia, petitiones };
}

/**
 * usage.yml → Provider[] — the "observed" half of the W-007 provider status
 * seam. Extracted so @bisellium/providers's usageYamlSource can reuse this
 * exact parsing instead of duplicating it (docs/ADOPTION.md: usage.yml is
 * observed provider limit telemetry).
 */
export interface ReadUsageProvidersResult {
  providers: Provider[];
  /** One entry per skipped/malformed provider row, for callers (e.g.
   *  `bisellium providers --source usage`) that want to surface why an
   *  entry produced nothing rather than silently dropping it. */
  notes: string[];
}

export function readUsageProviders(root: string): ReadUsageProvidersResult {
  const usagePath = join(root, "usage.yml");
  if (!existsSync(usagePath)) return { providers: [], notes: [] };
  let parsed: unknown;
  try {
    parsed = parseYaml(readFileSync(usagePath, "utf8"));
  } catch {
    // Malformed YAML (unparseable) degrades to "no observed providers"
    // rather than throwing a raw YAMLParseError at callers — see W-007
    // verifier finding on readUsageProviders.
    return { providers: [], notes: [] };
  }
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !Array.isArray((parsed as { providers?: unknown }).providers)
  ) {
    return { providers: [], notes: [] };
  }
  const u = parsed as { providers: unknown[] };

  const providers: Provider[] = [];
  const notes: string[] = [];
  for (const raw of u.providers) {
    // Same tolerance as the quota-axi source: validate the shape of each
    // entry independently and skip (with a note), never throw and never
    // let one bad row (e.g. `- {}`) take the whole list down.
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      notes.push("usage.yml: skipped a provider entry — not a mapping");
      continue;
    }
    const p = raw as { id?: unknown; usage_pct?: unknown; reset_at?: unknown; status?: unknown };
    const id = typeof p.id === "string" && p.id.length > 0 ? p.id : undefined;
    if (!id) {
      notes.push("usage.yml: skipped a provider entry — id must be a non-empty string");
      continue;
    }
    const usagePct = typeof p.usage_pct === "number" && Number.isFinite(p.usage_pct) ? p.usage_pct : undefined;
    if (usagePct === undefined || usagePct < 0 || usagePct > 100) {
      notes.push(`usage.yml: skipped provider "${id}" — usage_pct must be a number 0–100`);
      continue;
    }
    providers.push({
      id,
      usagePct,
      resetAt: p.reset_at !== undefined ? String(p.reset_at) : undefined,
      status: (p.status as ProviderStatus | undefined) ?? "unknown",
    });
  }
  return { providers, notes };
}

export interface CreateBiselliumAdapterOpts {
  /** providerStatus() runs quota-axi (a live subprocess) only when true.
   *  Default false so snapshot tests stay hermetic. */
  live?: boolean;
  /** W-129: records that replace the disk file for an opus in every snapshot. */
  overlay?: OpusOverlay;
}

export function createBiselliumAdapter(root: string, projectId?: string, opts: CreateBiselliumAdapterOpts = {}): SnapshotAdapter {
  const manifest = readManifest(root);
  const id = projectId ?? manifest.studio.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const live = opts.live === true;
  return {
    style: "snapshot",
    projectId: id,
    intervalMs: 5_000,
    describeLifecycles: () => [describeLifecycle(manifest)],
    snapshot: async () => snapshotDir(root, id, undefined, opts.overlay),
    providerStatus: async () => {
      if (!live) return readUsageProviders(root).providers;
      // Dynamic import, deferred to first call — not at module-evaluation
      // time — so this module never statically depends on
      // @bisellium/providers (see the comment above readUsageProviders).
      const { compositeSource, quotaAxiSource, usageYamlSource } = await import("@bisellium/providers");
      const source = compositeSource([quotaAxiSource({}), usageYamlSource(root)]);
      const { providers } = await source.read({ now: new Date() });
      return providers;
    },
  };
}
