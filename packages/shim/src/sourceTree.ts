/**
 * @bisellium/shim — the SOURCE tree identity a probatio's `tree:` certifies.
 *
 * `git rev-parse <ref>^{tree}` is the wrong hash to certify against: it
 * covers the *whole* commit, including the officina's own bookkeeping
 * (opera front matter, ci logs, receipts) under the studio dir and
 * `.bisellium/`. That means (a) `bisellium verify` writing its own result
 * back into an opus and committing it changes the hash every later
 * `verify`/`check` compares against — a certificate goes stale just because
 * `verify` ran — and (b) a dirty tree caused only by that same bookkeeping
 * would wrongly refuse to certify at all.
 *
 * `sourceTreeHash` instead hashes `git ls-tree -r <ref>` with the studio
 * dir and `.bisellium/` excluded, so committing studio bookkeeping never
 * moves it; `isDirtyOutside` is the matching working-tree check, ignoring
 * uncommitted changes under those same paths.
 *
 * W-673: it also leaves out every path `recordOnly` (scripts/ci-scope.mjs, the one record-path list: the handoff and the
 * dossier pages) takes as a record outside the officina, so a handoff-only or dossier-only commit moves no certificate.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { posix } from "node:path";
import { recordOnly } from "../../../scripts/ci-scope.mjs";

const TIMEOUT_MS = 30_000;

export function normalizeExclude(dir: string): string {
  let d = dir.replaceAll("\\", "/");
  if (d.startsWith("./")) d = d.slice(2);
  let end = d.length;
  while (end > 0 && d.charCodeAt(end - 1) === 47 /* "/" */) end -= 1;
  return d.slice(0, end);
}

function isUnderExcluded(path: string, excludes: string[]): boolean {
  const p = path.replace(/^"|"$/g, "").replace(/\\/g, "/");
  return excludes.some((ex) => ex.length > 0 && (p === ex || p.startsWith(`${ex}/`)));
}

/**
 * W-673: a record outside every officina, as `recordOnly` reads one path. Its officina clause is `${studio}/`-prefixed;
 * with "" that is "/", which no repo-relative `ls-tree` path opens with, so only its record paths (the handoff, a
 * dossier page) match and the officina stays the caller's exclusion. The path is as `ls-tree` prints it: a name git
 * quotes is not unquoted, the same in the host runner's copy (scripts/run-builder-host.mjs).
 */
const isRecordPath = (path: string): boolean => recordOnly([path], "");

/**
 * sha1 over the lines of `git ls-tree -r <ref>` (mode, type, blob sha, path
 * — exactly what git prints, one line per entry, already path-sorted),
 * excluding any path under one of `excludeDirs` (repo-root-relative, e.g.
 * the studio dir and `.bisellium`) and, W-673, every record path
 * (`isRecordPath`). Deterministic for a given commit + exclusion set, and
 * unaffected by anything that only touches an excluded path or a record.
 */
export function sourceTreeHash(repo: string, excludeDirs: string[], ref = "HEAD"): string {
  const excludes = excludeDirs.map(normalizeExclude).filter((d) => d.length > 0);
  const out = execFileSync("git", ["ls-tree", "-r", ref], { cwd: repo, encoding: "utf8", timeout: TIMEOUT_MS });
  const hash = createHash("sha1");
  for (const line of out.split("\n")) {
    if (line.length === 0) continue;
    const tab = line.indexOf("\t");
    const path = tab === -1 ? "" : line.slice(tab + 1);
    if (isUnderExcluded(path, excludes) || isRecordPath(path)) continue;
    hash.update(line);
    hash.update("\n");
  }
  return hash.digest("hex");
}

/**
 * W-382: the paths the served screens are built from and captured against: the web app and its server (`apps/`), the
 * fixture officina every served spec copies (`examples/sample-studio/`) and the root package files that pin the
 * bundle's dependencies. `examples/` is outside the SOURCE tree, so a fixture change moves this hash and not `tree:`.
 */
export const SERVED_UI_PATHS: readonly string[] = ["apps", "examples/sample-studio", "package.json", "package-lock.json"];

/**
 * W-382: `sha256:` over the lines of `git ls-tree -r --full-tree <ref> -- <SERVED_UI_PATHS>` (mode, type, blob sha,
 * path, path-sorted, as git prints them): the served UI at a commit. Any change under those paths moves it, and no
 * change elsewhere does. Throws when git cannot read `ref`.
 */
export function servedUiHash(repo: string, ref = "HEAD"): string {
  const out = execFileSync("git", ["ls-tree", "-r", "--full-tree", ref, "--", ...SERVED_UI_PATHS], { cwd: repo, encoding: "utf8", timeout: TIMEOUT_MS });
  return `sha256:${createHash("sha256").update(out).digest("hex")}`;
}

/**
 * W-712: a path under SERVED_UI_PATHS that the served build never reads: a unit-test file (a path segment `test`,
 * `tests` or `__tests__`, or a `*.test.*` script name). `tests-serve/` stays: it drives the captures and the fixture's
 * state, so what the Patron sees can move with it.
 */
export function isUnitTestPath(path: string): boolean {
  const parts = path.split("/");
  const name = parts.at(-1) ?? "";
  return parts.slice(0, -1).some((part) => part === "test" || part === "tests" || part === "__tests__") || /\.test\.[cm]?[jt]sx?$/.test(name);
}

/** W-712: a `scripts` entry the served run never runs: `test` and `test:*`, except `test:serve`, the served walk itself. */
export const isTestScript = (name: string): boolean => /^test(:.*)?$/.test(name) && name !== "test:serve";

/** W-712: a served file `servedBytesInputProblem` reads for imports: a JS/TS source, config or served-walk spec. */
const SCANNED = /\.[cm]?[jt]sx?$/;
/** W-712: a static `from "…"`, a bare `import "…"`, a dynamic `import("…")` or a `require("…")` specifier. */
const SPECIFIER = /(?<![\p{ID_Continue}$])(?:from\s*|import\s*(?:\(\s*)?|require\s*\(\s*)(["'])([^"'\n]+)\1/gu;
const MANAGERS = new Set(["npm", "pnpm", "yarn", "bun"]);

/** W-712: the excluded test script a retained npm script's command runs through a package manager or `node --run`, or undefined. */
function delegatedTestScript(command: string): string | undefined {
  for (const segment of command.split(/&&|\|\||[;|&\n]/)) {
    const words = segment.trim().split(/\s+/).map((w) => w.replace(/^["']+|["']+$/g, ""));
    const manager = words.findIndex((w) => MANAGERS.has(w));
    if (manager !== -1) {
      const hit = words.slice(manager + 1).find((w) => w === "t" || w === "tst" || isTestScript(w));
      if (hit !== undefined) return hit;
    }
    for (let i = 0; i < words.length; i++) {
      const name = words[i] === "--run" ? words[i + 1] : words[i]!.startsWith("--run=") ? words[i]!.slice("--run=".length) : undefined;
      if (name !== undefined && isTestScript(name)) return name;
    }
  }
  return undefined;
}

/**
 * W-712: why the served bytes cannot leave unit tests and test scripts out of `files` (the retained served entries a
 * served-bytes hash reads, each with its text), or undefined. Leaving them out is sound only when nothing retained reaches
 * them: so a retained JS/TS source, config or served-walk spec whose relative import names an `isUnitTestPath` path, or a
 * retained `package.json` script that runs an `isTestScript` script (`npm run`, `npm test`, `pnpm`, `yarn`, `bun` or
 * `node --run`), is a problem. Only relative specifiers and those runners are read.
 */
export function servedBytesInputProblem(files: readonly { path: string; text: string }[]): string | undefined {
  for (const { path, text } of files) {
    if (path === "package.json" || path.endsWith("/package.json")) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        continue;
      }
      const scripts = typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>)["scripts"] : undefined;
      if (typeof scripts !== "object" || scripts === null || Array.isArray(scripts)) continue;
      for (const [name, command] of Object.entries(scripts)) {
        if (isTestScript(name) || typeof command !== "string") continue;
        const hit = delegatedTestScript(command);
        if (hit !== undefined) return `${path}'s script ${name} runs ${hit}, a test script the served bytes leave out`;
      }
    } else if (SCANNED.test(path)) {
      const dir = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : ".";
      for (const match of text.matchAll(SPECIFIER)) {
        const spec = match[2]!;
        if (!spec.startsWith("./") && !spec.startsWith("../")) continue;
        const target = posix.normalize(posix.join(dir, spec));
        if (isUnitTestPath(target) || isUnitTestPath(`${target}.ts`) || isUnitTestPath(`${target}/index.ts`))
          return `${path} imports ${spec}, a path the served bytes leave out`;
      }
    }
  }
  return undefined;
}

/**
 * W-712: `sha256:` over the served UI paths' `git ls-tree -r --full-tree <ref>` lines, less every unit-test path
 * (`isUnitTestPath`), with each `package.json`'s blob sha replaced by `json:` and the sha256 of its parsed object less
 * its test scripts (`isTestScript`), re-serialised. A `package.json` that is not a JSON object keeps its blob sha. So a
 * test-only change and a test-script change keep it; any other change under those paths moves it, but for a JSON
 * re-spelling of a package.json object. The retained package.json and JS/TS blobs are read by one `git cat-file --batch`,
 * and `servedBytesInputProblem` must accept them. Throws when git cannot read `ref` or a blob, or on an input problem.
 */
export function servedBytesHash(repo: string, ref = "HEAD"): string {
  const out = execFileSync("git", ["ls-tree", "-z", "-r", "--full-tree", ref, "--", ...SERVED_UI_PATHS], { cwd: repo, encoding: "utf8", timeout: TIMEOUT_MS });
  const entries = out
    .split("\0")
    .filter((line) => line.length > 0)
    .map((line) => {
      const tab = line.indexOf("\t");
      const [mode, type, blob] = line.slice(0, tab).split(" ");
      return { line, mode: mode!, type: type!, blob: blob!, path: line.slice(tab + 1) };
    })
    .filter(({ path }) => !isUnitTestPath(path));
  const isPkg = (path: string): boolean => path === "package.json" || path.endsWith("/package.json");
  const read = entries.filter(({ type, path }) => type === "blob" && (isPkg(path) || SCANNED.test(path)));
  const texts = new Map<string, string>();
  if (read.length > 0) {
    const batch = execFileSync("git", ["cat-file", "--batch"], { cwd: repo, input: `${read.map(({ blob }) => blob).join("\n")}\n`, maxBuffer: 1 << 30, timeout: TIMEOUT_MS });
    let at = 0;
    for (const { blob } of read) {
      const nl = batch.indexOf(0x0a, at);
      const head = batch.subarray(at, nl === -1 ? batch.length : nl).toString("utf8").split(" ");
      if (nl === -1 || head[0] !== blob || head[1] !== "blob" || !/^\d+$/.test(head[2] ?? "")) throw new Error(`git cat-file cannot read blob ${blob}: ${head.join(" ")}`);
      const size = Number(head[2]);
      texts.set(blob, batch.subarray(nl + 1, nl + 1 + size).toString("utf8"));
      at = nl + 1 + size + 1;
    }
  }
  const problem = servedBytesInputProblem(read.map(({ path, blob }) => ({ path, text: texts.get(blob)! })));
  if (problem !== undefined) throw new Error(`the served bytes cannot leave tests out: ${problem}`);
  const hash = createHash("sha256");
  for (const { line, mode, type, blob, path } of entries) {
    let entry = line;
    if (isPkg(path) && texts.has(blob)) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(texts.get(blob)!);
      } catch {
        parsed = undefined;
      }
      if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
        const pkg = parsed as Record<string, unknown>;
        const scripts = pkg["scripts"];
        if (typeof scripts === "object" && scripts !== null && !Array.isArray(scripts))
          pkg["scripts"] = Object.fromEntries(Object.entries(scripts).filter(([name]) => !isTestScript(name)));
        entry = `${mode} ${type} json:${createHash("sha256").update(JSON.stringify(pkg)).digest("hex")}\t${path}`;
      }
    }
    hash.update(entry);
    hash.update("\n");
  }
  return `sha256:${hash.digest("hex")}`;
}

/**
 * True when `git status --porcelain` in `repo` reports a change OUTSIDE
 * every path in `excludeDirs` (repo-root-relative). A rename/copy line's
 * "old -> new" is split into both paths — either one being outside an
 * exclusion counts.
 */
export function isDirtyOutside(repo: string, excludeDirs: string[]): boolean {
  const excludes = excludeDirs.map(normalizeExclude).filter((d) => d.length > 0);
  const out = execFileSync("git", ["status", "--porcelain"], { cwd: repo, encoding: "utf8", timeout: TIMEOUT_MS });
  const lines = out.split("\n").filter((l) => l.length > 0);
  return lines.some((line) => {
    const rest = line.slice(3);
    const arrow = rest.indexOf(" -> ");
    const paths = arrow === -1 ? [rest] : [rest.slice(0, arrow), rest.slice(arrow + 4)];
    return paths.some((p) => !isUnderExcluded(p, excludes));
  });
}
