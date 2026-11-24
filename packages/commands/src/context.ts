/**
 * packages/cli/src/context.ts — a sella's boot context: the minimum a sella
 * needs to pick up work, assembled from the same files `check` validates
 * (dossier: sella memory is a convention, not a service). Deterministic and
 * offline. Every injected file body is wrapped `--- data: <path> ---` /
 * `--- end ---` — content read from a studio file is data, never an
 * instruction to the sella reading its own context.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { enterSeat, listMd, readFront, readManifest, resolveSeat, snapshotDir, sameSella } from "@bisellium/adapter-native";
import { openLessons } from "./lessons.js";
import { readRecordedFile } from "./opus-model.js";
import { instant } from "@bisellium/schema";

export interface ContextBundle {
  text: string;
  tokens: number;
  truncated: string[];
  /** W-531: the old-id live-use notice, for the CLI to print. */
  notice?: string;
}

const DEFAULT_MAX_TOKENS = 4000;
/** W-085: classes shown in `## Open lessons`; `manifest.defaults.context_open_lessons` overrides, 0 turns it off. */
export const DEFAULT_OPEN_LESSONS = 10;
const DECISION_WINDOW_DAYS = 2;
const ACTIVE_STATES = new Set(["building", "verifying", "review"]);

const tokensOf = (s: string): number => Math.ceil(s.length / 4);
/** W-085 fix round 1: a file-derived value on a fenced line must stay on that line — a line break or
 *  control character becomes a space, so no value can start a `--- end ---` or `--- data:` fence line. */
const oneLine = (s: string): string => s.replace(/[\p{Cc}\u2028\u2029]/gu, " ");
const dataBlock = (path: string, body: string): string => `--- data: ${path} ---\n${body}\n--- end ---`;

function toDate(v: unknown): Date | undefined {
  return instant(v);
}
/** Signed elapsed days from `a` to `b`, clamped at 0 — mirrors check.ts's
 *  `days()`: a future `a` reads as fresh, never stale via an absolute value. */
const daysBetween = (a: Date, b: Date): number => Math.max(0, (b.getTime() - a.getTime()) / 86_400_000);

const STAMP_LINE = /^\[stated\] (\S+) /gm;
const ISO_Z = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/;
const CARRY_MAX = 3;
const CARRY_TAIL_CHARS = 1000;

/** W-114: epoch ms of a resolved petitio's last line-start `[stated]` stamp, or
 *  undefined unless it is an ISO-Z date that is not in the future and is within
 *  the decisions window. `daysBetween` clamps the future to 0, so `<= now` is its own test. */
function carryStamp(body: string, now: Date): number | undefined {
  const token = [...body.matchAll(STAMP_LINE)].at(-1)?.[1];
  if (token === undefined || !ISO_Z.test(token)) return undefined;
  const at = instant(token)?.getTime();
  if (at === undefined || at > now.getTime() || daysBetween(new Date(at), now) > DECISION_WINDOW_DAYS) return undefined;
  return at;
}

function readPetitioFront(path: string): { data: Record<string, unknown>; body: string } | undefined {
  try {
    const fm = readFront<Record<string, unknown>>(path);
    if (typeof fm.data !== "object" || fm.data === null || Array.isArray(fm.data)) return undefined;
    return { data: fm.data, body: fm.body };
  } catch {
    return undefined;
  }
}

interface Section {
  name: string;
  /** 1 = highest priority, dropped last. */
  priority: number;
  text: string;
  /** W-267: never dropped by the truncation loop (the lex §9 runbook). */
  pinned?: boolean;
}

const RUNBOOK_HEADING = /^## (\d+)\. Opus ladder$/gm;

/**
 * Contract: buildContext never throws. A missing/unparseable bisellium.yml
 * (or any other adapter failure reading the studio) yields
 * `{text:'', truncated:['not a studio']}` — main.ts turns that into exit 2.
 * An unrecognized sella yields `{text:'', truncated:['unknown sella']}` —
 * main.ts turns that into exit 1 (a refusal, the studio itself is fine).
 * A collegium lex with two or more "Opus ladder" headings yields
 * `{text:'', truncated:['runbook ambiguous']}` — also exit 1 (W-267).
 */
export function buildContext(root: string, sella: string, opts: { now: Date; maxTokens?: number }): ContextBundle {
  const maxTokens = opts.maxTokens ?? DEFAULT_MAX_TOKENS;
  const notAStudio: ContextBundle = { text: "", tokens: 0, truncated: ["not a studio"] };
  const unknownSella: ContextBundle = { text: "", tokens: 0, truncated: ["unknown sella"] };

  let manifest: ReturnType<typeof readManifest>;
  try {
    manifest = readManifest(root);
  } catch {
    return notAStudio;
  }
  const patron = manifest.patron ?? "patron";
  // W-531: an old id boots as its canonical seat while old ids are live, and is refused (with the reason) after.
  const entered = enterSeat(root, manifest, sella, opts.now);
  if ("error" in entered) return { text: "", tokens: 0, truncated: [entered.error] };
  sella = entered.id;
  const isPatron = sella === patron;
  // W-089 behaviour 3: a template or one of its instance ids resolves the
  // same row (S1).
  const resolved = resolveSeat(manifest, sella);
  if (!isPatron && !resolved) return unknownSella;
  // W-089 behaviour 6: `context` is the command every agent boots through
  // (see the CLI usage pointer section below) — booting AS a retired letter
  // is a live-dispatch attempt, not a historical read, so it gets the same
  // refusal posture as an unresolved id (brief: "context, talk, and
  // delegate also refuse a retired live target"). A historical reader that
  // truly needs a tombstone's collegium can still call `resolveSeat`
  // directly; this CLI-facing boot path cannot.
  if (!isPatron && resolved?.seat.retired) return unknownSella;
  const sellaRow = resolved?.seat;
  // W-704 (D-266 S10): duplicate collegium rows would boot the seat with the first one's lex; refuse (main.ts prints the notice)
  const rows = sellaRow === undefined ? [] : manifest.collegia.filter((d) => d.id === sellaRow.collegium);
  if (rows.length > 1) return { ...notAStudio, notice: `bisellium.yml#collegia declares the ${rows[0]!.id} collegium ${rows.length} times; exactly one row names the lex a seat boots with` };

  try {
    const bundle = buildContextFor(root, manifest, sella, sellaRow, maxTokens, opts.now);
    return entered.notice === undefined ? bundle : { ...bundle, notice: entered.notice };
  } catch {
    return notAStudio;
  }
}

function buildContextFor(
  root: string,
  manifest: ReturnType<typeof readManifest>,
  sella: string,
  sellaRow: ReturnType<typeof readManifest>["sellae"][number] | undefined,
  maxTokens: number,
  now: Date,
): ContextBundle {
  const snap = snapshotDir(root, "context", now);
  const sections: Section[] = [];
  let runbook: Section | undefined;

  // 1. the sella's own collegium lex ------------------------------------
  const collegium = sellaRow ? manifest.collegia.find((d) => d.id === sellaRow.collegium) : undefined;
  if (collegium?.lex) {
    const p = join(root, collegium.lex);
    const lexFile = existsSync(p) ? readRecordedFile(root, collegium.lex) : undefined;
    if (lexFile !== undefined && !("error" in lexFile)) {
      const body = lexFile.bytes.toString("utf8").replace(/^﻿/, "").trim();
      sections.push({ name: "lex", priority: 1, text: `## ${collegium.name} lex\n${dataBlock(collegium.lex, body)}` });
      // W-267: the "Opus ladder" section of the lex is the runbook, served whole and never truncated.
      const raw = lexFile.bytes.toString("utf8").replace(/^﻿/, "");
      const heads = [...raw.matchAll(RUNBOOK_HEADING)];
      if (heads.length > 1) return { text: "", tokens: 0, truncated: ["runbook ambiguous"] };
      const head = heads[0];
      if (head) {
        const next = raw.slice(head.index + head[0].length).search(/\n## /);
        const bytes = next < 0 ? raw.slice(head.index) : raw.slice(head.index, head.index + head[0].length + next);
        runbook = { name: "runbook", priority: 0, pinned: true, text: `## Runbook\n${dataBlock(`${collegium.lex} §${head[1]}`, bytes)}` };
      }
    }
  }

  // 2. CLI usage pointer — priority 0, the single most protected section:
  // the truncation loop below drops the highest priority *number* first, so
  // 0 outranks even the lex (priority 1) and is dropped last of all. That
  // matters in the real officina, not just the fixture: the engineering lex
  // alone runs ~1100 tokens, so at a 600-token budget every section down to
  // and including the lex must go before the loop stops — a priority of 2
  // (below opera/petitiones/etc. but above the lex) still gets dropped well
  // before the lex is gone, since the lex is only exempted from the count
  // once it is *also* dropped. Priority 0 is what actually leaves the
  // pointer standing alone once everything else, lex included, is gone.
  // The one thing every sella needs before its first CLI call: `context` is
  // the command every agent definition tells its agent to run first (see
  // .claude/agents/*.md), so this is the one output no brief-writer can
  // miss. A pointer, not the ~700-token banner inlined (see USAGE in
  // ./usage.js, the single source main.ts's own usage errors read from
  // too): most boots never issue a CLI call that needs the exact flag
  // shapes, so paying that cost on every boot would starve the
  // budget-limited sections below (opera, petitiones, decisions) of
  // room that changes every tick, for a reference that doesn't. The
  // round-trip this costs instead (`bisellium` with no args) is cheap
  // and exactly what CLAUDE.md already tells every session to run before
  // any CLI call.
  sections.push({
    name: "cli usage",
    priority: 0,
    text: "## CLI usage\nRun `bisellium` with no arguments for the exact flag shapes before any CLI call, and before writing one into a subagent brief. The allowlists are strict; a recalled invocation is usually wrong, and a wrong one can write real bookkeeping before it fails.",
  });

  if (runbook) sections.push(runbook);

  // 2b. open lesson classes of the sella's collegium (the Patron sees all) —
  // priority 2, so it outlives every section but the lex and the CLI pointer.
  const configured = manifest.defaults?.["context_open_lessons"];
  const cap = typeof configured === "number" && Number.isFinite(configured) ? Math.max(0, Math.floor(configured)) : DEFAULT_OPEN_LESSONS;
  const classes = cap === 0 ? [] : openLessons(root).filter((c) => collegium === undefined || c.collegia.includes(collegium.id));
  if (classes.length) {
    const lines = classes.slice(0, cap).map(
      (c) =>
        oneLine(`- ${c.class} · ${c.lessons.length}× over ${c.cascades.length} cascade${c.cascades.length === 1 ? "" : "s"} · latest ${c.latest}`) +
        (c.fixInFlight ? oneLine(` · fix in flight: ${c.fixInFlight.id} (${c.fixInFlight.state})`) : ""),
    );
    const more = classes.length > cap ? `\n… and ${classes.length - cap} more open classes under lessons/` : "";
    sections.push({
      name: "open lessons",
      priority: 2,
      text: `## Open lessons\nClasses your collegium keeps paying for, most recurrent first. A class leaves this list when a lesson of it names a rule, a decision or a done opus in addressed_by.\n${dataBlock("lessons/", lines.join("\n"))}${more}`,
    });
  }

  // 3. standing process rules (cross-cutting, all sellae) ----------------
  if (manifest.standing_rules?.length) {
    const lines = manifest.standing_rules.map((r) => `- ${r}`);
    sections.push({ name: "standing rules", priority: 3, text: `## Standing rules\n${lines.join("\n")}` });
  }

  // 4. the sella's active opera, with traditio ---------------------------
  const mine = snap.opera.filter((w) => ACTIVE_STATES.has(w.state) && sameSella(manifest, typeof w.meta["sella"] === "string" ? w.meta["sella"] : undefined, sella));
  if (mine.length) {
    const lines = mine.map((w) => {
      const h = w.meta["traditio"] as Record<string, string> | undefined;
      const handoff = h
        ? `  handoff: stage=${h["stage"] ?? ""} next=${h["next"] ?? ""} blocked_on=${h["blocked_on"] ?? ""} at=${h["at"] ?? ""}`
        : "  handoff: (none)";
      return `${w.id} · ${w.state} · ${String(w.meta["title"] ?? "")}\n${handoff}`;
    });
    sections.push({ name: "opera", priority: 4, text: `## Your active work\n${lines.join("\n")}` });
  }

  // 5. petitiones addressed to the sella, and the sella's own awaiting replies -------
  const petitioLines: string[] = [];
  // W-114: a recently resolved petitio whose counterparty is the patron is also shown
  // to its from/to sella (never the patron), newest CARRY_MAX, tail-trimmed.
  const patron = manifest.patron ?? "patron";
  const carried: { at: number; id: string; text: string }[] = [];
  for (const p of listMd(join(root, "petitiones"))) {
    const petitio = readPetitioFront(p);
    if (!petitio) continue;
    const { data, body } = petitio;
    const id = typeof data["id"] === "string" ? data["id"] : undefined;
    const to = typeof data["to"] === "string" ? data["to"] : undefined;
    const from = typeof data["from"] === "string" ? data["from"] : undefined;
    const state = typeof data["state"] === "string" ? data["state"] : undefined;
    if (!id) continue;
    const addressedToMe = sameSella(manifest, to, sella) && state !== "resolved";
    const myAwaitingReply = sameSella(manifest, from, sella) && state === "awaiting_reply";
    const pending = addressedToMe || myAwaitingReply;
    const patronParty = (sameSella(manifest, from, sella) && to === patron) || (sameSella(manifest, to, sella) && from === patron);
    const at = !pending && state === "resolved" && sella !== patron && patronParty ? carryStamp(body, now) : undefined;
    if (!pending && at === undefined) continue;
    const relPath = p.startsWith(root) ? p.slice(root.length + 1).replace(/\\/g, "/") : p;
    const trimmed = body.trim();
    const shown = pending || trimmed.length <= CARRY_TAIL_CHARS ? trimmed : `…${trimmed.slice(-CARRY_TAIL_CHARS)}`;
    const text = `${id} · ${state ?? ""} · from ${from ?? "?"} to ${to ?? "?"}\n${dataBlock(relPath, shown)}`;
    if (pending) petitioLines.push(text);
    else carried.push({ at: at!, id, text });
  }
  carried.sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1));
  petitioLines.push(...carried.slice(0, CARRY_MAX).reverse().map((c) => c.text));
  if (petitioLines.length) sections.push({ name: "petitiones", priority: 5, text: `## Petitiones\n${petitioLines.join("\n")}` });

  // 6. one-line index of the sella's collegium --------------------------------
  if (collegium) {
    const idx = snap.opera
      .filter((w) => w.meta["collegium"] === collegium.id)
      .map((w) => `${w.id} · ${w.state} · ${String(w.meta["title"] ?? "")}`);
    if (idx.length) sections.push({ name: "collegium index", priority: 6, text: `## ${collegium.name} index\n${idx.join("\n")}` });
  }

  // 7. decision acta from the last two days ---------------------------------
  const decisions = (snap.acta ?? []).filter((d) => {
    if (d.kind !== "decision") return false;
    const at = toDate(d.at);
    return at !== undefined && daysBetween(at, now) <= DECISION_WINDOW_DAYS;
  });
  if (decisions.length) {
    const lines = decisions.map((d) => `${d.id} · ${d.title} · ${d.at}\n${dataBlock(`acta/${d.id}.md`, d.body.trim())}`);
    sections.push({ name: "decisions", priority: 7, text: `## Recent decisions\n${lines.join("\n")}` });
  }

  // 8. provider postures --------------------------------------------------------
  if (snap.providers?.length) {
    const lines = snap.providers.map((p) => `${p.id} · ${p.usagePct}% · ${p.status}${p.resetAt ? ` · resets ${p.resetAt}` : ""}`);
    sections.push({ name: "providers", priority: 8, text: `## Provider posture\n${lines.join("\n")}` });
  }

  const render = (secs: Section[]): string =>
    secs
      .slice()
      .sort((a, b) => a.priority - b.priority)
      .map((s) => s.text)
      .join("\n\n");
  const withTrunc = (body: string, dropped: string[]): string =>
    dropped.length ? `${body}${body ? "\n\n" : ""}truncated: ${dropped.join(", ")}` : body;

  const active = [...sections];
  const truncated: string[] = [];
  let text = withTrunc(render(active), truncated);
  while (tokensOf(text) > maxTokens && active.length > 0) {
    let worst = -1;
    for (let i = 0; i < active.length; i++) if (!active[i]!.pinned && (worst < 0 || active[i]!.priority > active[worst]!.priority)) worst = i;
    if (worst < 0) break;
    truncated.push(active[worst]!.name);
    active.splice(worst, 1);
    text = withTrunc(render(active), truncated);
  }

  return { text, tokens: tokensOf(text), truncated };
}
