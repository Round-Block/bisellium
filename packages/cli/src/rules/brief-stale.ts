/**
 * `checkBriefStale` (W-317) — `brief.stale`, advise. An open opus (greenlit, building, verifying, review) whose record title was
 * amended (`amend --title`, an `amendments` entry with `field: title`) after its newest architect signature
 * (`ci/<id>-spec-<n>.log`: phase spec, this opus, the design magister, outcome passed; the highest such n) carries a brief that
 * may no longer match its record (W-183 and W-179 drifted). The title as signed is the `superseded` of the first title amendment after the signature;
 * it is no finding when that equals the current title, or when `briefs/<id>.md` holds the current title (whitespace runs read
 * as one space): a retitle to the brief's own record title line is not drift. Reads the checked tree only; never throws.
 */
import { readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { listMd, parseFrontMatter, sameSella } from "@bisellium/adapter-native";
import { instant } from "@bisellium/schema";
import { readContainedRegularFile } from "@bisellium/commands/opus-model.js";
import { readUiSpecPairing } from "@bisellium/commands/verdict.js";
import { readLegacySigner, readSpecSeats } from "@bisellium/commands/spec-seats.js";
import type { Finding, RuleOpts } from "../check.js";
import { parseLogHeader } from "./evidence.js";

type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => typeof v === "object" && v !== null && !Array.isArray(v);
const OPEN = new Set(["greenlit", "building", "verifying", "review"]);
const read = (root: string, rel: string, dir: string): string | undefined => {
  const f = readContainedRegularFile(root, rel, dir);
  return "error" in f ? undefined : f.bytes.toString("utf8");
};
/** A directory listing, or none when it cannot be listed (no ci/, an opera/ that is not a directory). */
const names = (list: () => string[]): string[] => {
  try {
    return list();
  } catch {
    return [];
  }
};
const spaced = (s: string): string => s.replace(/\s+/g, " ").trim();

export function checkBriefStale(root: string, opts: RuleOpts): Finding[] {
  const collegia = isDict(opts.manifest) ? opts.manifest["collegia"] : undefined;
  const design = Array.isArray(collegia) ? collegia.find((c) => isDict(c) && c["id"] === "design") : undefined;
  // W-704 (W-590): a legacy-route signature is the legacy signer's when spec_seats.legacy_signer is set, and an opus started
  // under spec_seats is signed by its collegium's signer (readSpecSeats, the route next and verdict read)
  const legacy = readLegacySigner(opts.manifest);
  // a bad legacy signer blocks before any fallback to the design magister (next and verdict refuse it too)
  if (legacy !== undefined && "error" in legacy) return [{ rule: "brief.stale", level: "block", where: "bisellium.yml#spec_seats", message: legacy.error }];
  // W-704 (D-266 S6): duplicate design rows read as the first would sign under a row next and verdict refuse
  const designRows = Array.isArray(collegia) ? collegia.filter((c) => isDict(c) && c["id"] === "design") : [];
  if (designRows.length > 1) return [{ rule: "brief.stale", level: "block", where: "bisellium.yml#collegia", message: `bisellium.yml#collegia declares the design collegium ${designRows.length} times; exactly one row names the magister` }];
  const architect = legacy !== undefined && "signer" in legacy ? legacy.signer : isDict(design) && typeof design["magister"] === "string" ? design["magister"] : undefined;
  if (architect === undefined) return [];
  // W-531: a signature written under an old id is the seat's own signature (sella_aliases)
  const roster = isDict(opts.manifest) ? (opts.manifest as { sellae?: { id: string }[]; sella_aliases?: unknown }) : {};
  const logs = names(() => readdirSync(join(root, "ci")));
  const findings: Finding[] = [];
  for (const path of names(() => listMd(join(root, "opera")))) {
    const name = basename(path);
    const id = basename(path, ".md");
    const text = read(root, `opera/${name}`, "opera");
    let d: unknown;
    try {
      d = text === undefined ? undefined : parseFrontMatter<unknown>(text, id).data;
    } catch {
      continue;
    }
    if (!isDict(d) || !OPEN.has(String(d["state"])) || typeof d["title"] !== "string") continue;
    const ui = d["kind"] === "ui" ? readUiSpecPairing(opts.manifest) : { pairing: undefined };
    if ("error" in ui) {
      findings.push({ rule: "brief.stale", level: "block", where: `opera/${name}`, message: ui.error });
      continue;
    }
    const route = readSpecSeats(opts.manifest, id, d, { read: (rel) => read(root, rel, "ci"), list: (dir) => (dir === "ci" ? logs : []) });
    // a setting readSpecSeats refuses for this opus blocks it before any signer is read (fail closed: next holds, verdict refuses)
    if ("error" in route) {
      findings.push({ rule: "brief.stale", level: "block", where: `opera/${name}`, message: route.error });
      continue;
    }
    const signer = ui.pairing?.signer ?? (route.route === "collegium" ? route.signer : architect);
    const sig = logs
      .filter((name) => name.startsWith(`${id}-spec-`) && /^[1-9][0-9]*\.log$/.test(name.slice(id.length + 6)))
      .map((name) => ({ name, n: BigInt(name.slice(id.length + 6, -4)) }))
      .sort((a, b) => (a.n < b.n ? 1 : a.n > b.n ? -1 : 0))
      .map((l) => ({ ...l, h: parseLogHeader(read(root, `ci/${l.name}`, "ci") ?? "") }))
      .find((l) => l.h.get("phase") === "spec" && l.h.get("opus") === id && sameSella(roster, l.h.get("sella"), signer) && (l.h.get("outcome") ?? "").startsWith("passed"));
    const signedAt = instant(sig?.h.get("at"));
    if (sig === undefined || signedAt === undefined) continue;
    const later = (Array.isArray(d["amendments"]) ? d["amendments"] : []).filter((a): a is Dict => isDict(a) && a["field"] === "title" && (instant(a["at"])?.getTime() ?? 0) > signedAt.getTime());
    const first = later[0];
    if (first === undefined) continue;
    if (first["superseded"] === d["title"]) continue;
    if (spaced(read(root, `briefs/${name}`, "briefs") ?? "").includes(spaced(d["title"]))) continue;
    findings.push({
      rule: "brief.stale",
      level: "advise",
      where: `opera/${name}`,
      message: `the title was amended at ${instant(first["at"])!.toISOString()}, after the newest signature ci/${sig.name} (${signedAt.toISOString()}), and briefs/${name} does not name the current title: the architect revises the brief and signs it again`,
    });
  }
  return findings;
}
