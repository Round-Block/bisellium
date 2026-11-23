#!/usr/bin/env node
/**
 * scripts/sweep-traditio-stage.mjs — cascade-23 cleanup: `check`'s
 * `traditio.stage` advisory fires whenever an opus is `state: done` but its
 * last recorded handoff still says `stage: building` (the record never
 * caught up once the opus actually finished). Mechanical, repeatable work
 * (a bulk fixup across many opera) is a script, never applied by hand
 * (engineering lex §2) — this one reads `studio/opera/*.md`, finds every
 * opus in that shape, and re-runs the real `bisellium handoff` command for
 * each so the fix goes through the same front-matter writer every other
 * handoff does. It never edits opera front matter itself.
 *
 * Usage: node scripts/sweep-traditio-stage.mjs [--studio <dir>] [--repo <dir>] [--dry-run]
 */
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { tsImport } from "tsx/esm/api";
import { parse as parseYaml } from "yaml";

function parseArgs(argv) {
  const values = { studio: "studio", repo: ".", dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--studio") values.studio = argv[++i];
    else if (a === "--repo") values.repo = argv[++i];
    else if (a === "--dry-run") values.dryRun = true;
    else throw new Error(`unknown flag "${a}"`);
  }
  return values;
}

/** Front matter between the first two `---` lines, parsed as YAML.
 *  Throws for a file with no (or malformed) front matter block. */
function readFrontMatter(path) {
  const text = readFileSync(path, "utf8");
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text);
  // W-704 (D-266 S3, review r1 finding 2): a missing or unclosed delimiter is refused, never skipped as if it were swept
  if (!m) throw new Error("front matter delimiters are missing or malformed");
  try {
    return parseYaml(m[1]);
  } catch (e) {
    // W-704 (D-266 S3): a record whose front matter does not parse is refused, never skipped as if it were swept
    throw new Error(`front matter does not parse: ${e.message}`);
  }
}

/** Opus ids whose `state` is "done" but whose last `traditio.stage` is not
 *  — the exact shape `check.ts`'s `traditio.stage` advisory reports. */
export function findStaleTraditio(operaDir) {
  const stale = [];
  for (const entry of readdirSync(operaDir)) {
    if (!entry.endsWith(".md")) continue;
    const path = join(operaDir, entry);
    let data;
    try {
      data = readFrontMatter(path);
    } catch (e) {
      throw new Error(`opera/${entry}: ${e.message}`);
    }
    if (!data || typeof data !== "object") continue;
    if (data.state !== "done") continue;
    const stage = data.traditio?.stage;
    if (stage !== undefined && stage !== "done") stale.push(data.id ?? entry.replace(/\.md$/, ""));
  }
  return stale.sort();
}

/** W-704 (D-243 item 5): the production collegium's magister, the sella every handoff here records, by next's own
 *  resolution: `@bisellium/adapter-native`'s `readManifest` (which refuses a bad alias table) and `productionMagister` (a row
 *  or a valid old id, read as its canonical seat). Throws the refusal. */
export async function productionMagister(studio) {
  const native = await tsImport("../adapters/native/src/index.ts", import.meta.url);
  const p = native.productionMagister(native.readManifest(resolve(studio)));
  if ("error" in p) throw new Error(p.error);
  return p.id;
}

async function main() {
  const { studio, repo, dryRun } = parseArgs(process.argv.slice(2));
  let producer;
  try {
    producer = await productionMagister(studio);
  } catch (e) {
    console.error(`sweep-traditio-stage: ${e.message}`);
    process.exit(2);
  }
  const operaDir = join(resolve(studio), "opera");
  let ids;
  try {
    ids = findStaleTraditio(operaDir);
  } catch (e) {
    console.error(`sweep-traditio-stage: ${e.message}`);
    process.exit(2);
  }

  if (ids.length === 0) {
    console.log("sweep-traditio-stage: nothing to do");
    return;
  }

  const cliEntry = join(resolve(repo), "packages/cli/src/main.ts");
  for (const [k, id] of ids.entries()) {
    const args = [
      "--import",
      "tsx",
      cliEntry,
      "handoff",
      "--opus",
      id,
      "--sella",
      producer,
      "--stage",
      "done",
      "--next",
      "Record aligned with state (sweep, 2026-09-20).",
      "--studio",
      studio,
    ];
    console.log(`sweep-traditio-stage: ${id} -> ${dryRun ? "(dry-run) " : ""}node ${args.join(" ")}`);
    if (dryRun) continue;
    try {
      execFileSync("node", args, { stdio: "inherit", cwd: resolve(repo) });
    } catch (e) {
      // W-704: the reused handoff verb's nonzero exit stops the sweep with 2, before the next opus
      const rest = ids.slice(k + 1);
      console.error(
        `sweep-traditio-stage: handoff ${id} exited ${e.status ?? "abnormally"}; ${rest.length > 0 ? `${rest.join(", ")} not swept` : "nothing left to sweep"}`,
      );
      process.exit(2);
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
