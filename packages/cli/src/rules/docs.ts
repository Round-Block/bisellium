/**
 * packages/cli/src/rules/docs.ts — W-019 (2/2): the docs registry as a check
 * rule. Both `doc.fields` and `doc.link` are advisory only — documentation
 * drift never blocks a build (docs.ts's own header); the exceptions are
 * W-152's `docs.dossier.shrink` and W-288's `doc.cap`, below. `root` (Seam S2) is
 * the OFFICINA; README.md, GLOSSARY.md and docs/*.md live at the REPO ROOT,
 * reached only via `opts.repo` — same reasoning as rules/instructions.ts.
 * Never throws.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Finding, RuleOpts } from "../check.js";
import { collectDocFiles, DOC_FRONT_KEYS, DOC_KINDS, type DocFile } from "../docs.js";
import { instant } from "@bisellium/schema";
import { resolveSeat, type SeatRoster } from "@bisellium/adapter-native";

type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => typeof v === "object" && v !== null && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === "string" && v.length > 0;

function declaredSellae(manifest: unknown): { ids: Set<string>; patron: string } {
  const ids = new Set<string>();
  let patron = "patron";
  if (isDict(manifest)) {
    if (isString(manifest["patron"])) patron = manifest["patron"];
    const sellae = manifest["sellae"];
    if (Array.isArray(sellae)) for (const row of sellae) if (isDict(row) && isString(row["id"])) ids.add(row["id"]);
  }
  return { ids, patron };
}

function reviewDate(v: unknown): Date | undefined {
  return instant(v);
}

const LINK_RE = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
const isExternal = (href: string): boolean => /^[a-z][a-z0-9+.-]*:\/\//i.test(href) || href.startsWith("mailto:");

function checkFields(doc: DocFile, opts: RuleOpts): Finding[] {
  const out: Finding[] = [];
  if (!isDict(doc.data)) return out; // unregistered doc: front-matter presence is its own concern, not doc.fields'

  for (const key of DOC_FRONT_KEYS) {
    if (doc.data[key] === undefined) out.push({ rule: "doc.fields", level: "advise", where: doc.path, message: `missing front-matter key "${key}"` });
  }

  const kind = doc.data["kind"];
  if (isString(kind) && !(DOC_KINDS as readonly string[]).includes(kind))
    out.push({ rule: "doc.fields", level: "advise", where: doc.path, message: `unregistered kind "${kind}"` });

  const owner = doc.data["owner"];
  if (isString(owner)) {
    const { ids, patron } = declaredSellae(opts.manifest);
    // W-704: an owner named by an old id or a permanent name reads through sella_aliases, as every record does (W-531)
    if (owner !== patron && !ids.has(owner) && resolveSeat(isDict(opts.manifest) ? (opts.manifest as SeatRoster) : {}, owner) === undefined)
      out.push({ rule: "doc.fields", level: "advise", where: doc.path, message: `owner "${owner}" is not a declared sella or the patron` });
  }

  const review = reviewDate(doc.data["review"]);
  if (doc.data["review"] !== undefined && review && review.getTime() < opts.now.getTime())
    out.push({ rule: "doc.fields", level: "advise", where: doc.path, message: `review date ${review.toISOString().slice(0, 10)} is before now` });

  return out;
}

function checkLinks(doc: DocFile, repo: string): Finding[] {
  const out: Finding[] = [];
  if (!doc.path.startsWith("docs/")) return out; // scoped to docs/*.md, not README.md/GLOSSARY.md
  const docDir = dirname(join(repo, doc.path));
  for (const m of doc.body.matchAll(LINK_RE)) {
    const href = m[1] ?? "";
    if (href.length === 0 || href.startsWith("#") || isExternal(href)) continue;
    const target = href.split("#")[0]!;
    if (target.length === 0) continue; // "#fragment" already handled above; guards a bare "file.md#frag" with empty target
    let exists = false;
    try {
      exists = existsSync(join(docDir, target));
    } catch {
      exists = false;
    }
    if (!exists) out.push({ rule: "doc.link", level: "advise", where: doc.path, message: `dead relative link "${href}"` });
  }
  return out;
}

// ---- W-152: docs.dossier.shrink -------------------------------------------
// A hand-written dossier source that loses more than half its bytes against
// where the branch left master is almost never intended (body.html went from
// 70 KB to 2.4 KB unnoticed on 2026-10-02). New and deleted files are not
// judged; a deliberate cut carries a marker the baseline did not.

const DOSSIER_DIR = "docs/design/dossier";
const SHRINK_MARKER = /<!--\s*dossier-shrink-ok:\s*\S[\s\S]*?-->/;

/** stdout of `git <args>` in `cwd`, or undefined on any failure (not a repo, missing ref, no git). */
function git(cwd: string, args: string[]): string | undefined {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 30_000, maxBuffer: 16 * 1024 * 1024 });
  } catch {
    return undefined;
  }
}

function checkDossierShrink(repo: string): Finding[] {
  const dir = join(repo, DOSSIER_DIR);
  if (!existsSync(dir)) return [];
  const base = (git(repo, ["merge-base", "HEAD", "refs/remotes/origin/master"]) ?? git(repo, ["rev-parse", "--verify", "HEAD"]))?.trim();
  if (!base) return []; // outside git, or no commits: nothing to measure against
  const oid = git(repo, ["rev-parse", "--short", base])?.trim() ?? base.slice(0, 7);
  const out: Finding[] = [];
  for (const name of readdirSync(dir).sort()) {
    if (name !== "body.html" && !name.endsWith("-body.html")) continue;
    const baseSize = Number(git(repo, ["cat-file", "-s", `${base}:./${DOSSIER_DIR}/${name}`]));
    if (!Number.isInteger(baseSize) || baseSize <= 0) continue; // new in the working tree
    let size: number;
    try {
      size = statSync(join(dir, name)).size;
    } catch {
      continue; // cannot be measured: not judged (like a deleted file); never hides another source's finding
    }
    if (size * 2 >= baseSize) continue;
    let excused = false;
    try {
      excused = SHRINK_MARKER.test(readFileSync(join(dir, name), "utf8")) && !SHRINK_MARKER.test(git(repo, ["show", `${base}:./${DOSSIER_DIR}/${name}`]) ?? "");
    } catch {
      /* content unreadable: the marker is unverified, so the shrink stands */
    }
    if (excused) continue;
    out.push({
      rule: "docs.dossier.shrink",
      level: "block",
      where: `${DOSSIER_DIR}/${name}`,
      message: `${size} bytes, under half of the ${baseSize} it had at ${oid}; restore it, or keep a deliberate cut with <!-- dossier-shrink-ok: <reason> -->`,
    });
  }
  return out;
}

// ---- W-288: doc.cap ---------------------------------------------------------
// D-083 B: bisellium.yml's `doc_caps` caps the lines of each top-level docs/*.md, front matter included: a
// `docs/<name>.md` key caps that file, `default` every other one. No key, no rule: an officina opts in, and the
// manifest is the Patron's (CODEOWNERS), so removing the key or raising a cap is the Patron's diff.

const TOP_DOC = /^docs\/[^/]+\.md$/;
const isCap = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v > 0;

function checkDocCaps(docs: DocFile[], manifest: unknown): Finding[] {
  const caps = isDict(manifest) ? manifest["doc_caps"] : undefined;
  if (caps === undefined) return [];
  // A cap the rule cannot read fails closed: it blocks at the manifest and no doc is judged against it.
  const where = "bisellium.yml#doc_caps";
  const bad: string[] = [];
  if (!isDict(caps)) bad.push('doc_caps must be a mapping of "default" and docs/<name>.md keys to positive whole line caps');
  else {
    const listed = new Set(docs.map((d) => d.path).filter((p) => TOP_DOC.test(p)));
    if (caps["default"] === undefined) bad.push('doc_caps has no "default" cap');
    for (const [key, cap] of Object.entries(caps)) {
      if (!isCap(cap)) bad.push(`doc_caps "${key}" must be a positive whole number of lines, not ${JSON.stringify(cap)}`);
      if (key !== "default" && !listed.has(key)) bad.push(`doc_caps "${key}" names no top-level docs/*.md file in this repo`);
    }
  }
  if (bad.length > 0 || !isDict(caps)) return bad.map((message) => ({ rule: "doc.cap", level: "block", where, message }));
  const out: Finding[] = [];
  for (const doc of docs) {
    if (!TOP_DOC.test(doc.path)) continue;
    const cap = caps[doc.path] ?? caps["default"];
    if (!isCap(cap) || doc.lines <= cap) continue;
    out.push({
      rule: "doc.cap",
      level: "block",
      where: doc.path,
      message: `${doc.lines} lines, over its cap of ${cap} (bisellium.yml doc_caps); cut it, or raise its cap in bisellium.yml`,
    });
  }
  return out;
}

export function checkDocs(_root: string, opts: RuleOpts): Finding[] {
  if (!opts.repo) return [];
  if (!existsSync(opts.repo)) return [];

  const findings: Finding[] = [];
  const docs = collectDocFiles(opts.repo);
  for (const doc of docs) {
    findings.push(...checkFields(doc, opts));
    findings.push(...checkLinks(doc, opts.repo));
  }
  findings.push(...checkDocCaps(docs, opts.manifest));
  try {
    findings.push(...checkDossierShrink(opts.repo));
  } catch {
    /* an unreadable source is not a shrink finding */
  }
  return findings;
}
