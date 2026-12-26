/**
 * packages/cli/src/containment.test.ts — W-047 behaviour 4: two inventories
 * derived from the TypeScript AST, each compared against a pinned list.
 *
 * Inventory A is every call site of `safeItemPath` (packages/commands/src/
 * writes.ts:104) across every non-test `.ts` file under packages/, apps/ and
 * adapters/ — alias- and multiline-proof, because it resolves the helper's
 * local binding per file from its ImportDeclarations (or its own declaration
 * in writes.ts) rather than grepping a literal name, and locates a call by
 * `fn`+`nth`-call-in-that-function rather than by line number.
 *
 * Inventory B is every raw id-to-path join: any `TemplateExpression` whose
 * last literal chunk ends in ".md", anywhere in the source set — no filter
 * on how the interpolated expression is spelled [censor round 1, F-1: an
 * earlier draft filtered on the substitution ending in "Id", which dropped
 * 17 of 29 real matches and made the class of miss invisible]. Each entry
 * carries a disposition (`guarded`, `derived`, `bypass`, `helper`, or the one
 * `bypass-via-verify` special case) and a one-line why, both pinned by hand,
 * verified against the source at HEAD — the AST proves the *site*, not the
 * disposition; a disposition is a judgment call, not a derivation, so it is
 * recorded here rather than computed.
 *
 * This file lives on its own (not inside writes.test.ts) because a census
 * that runs during a writes.ts mutation would die to every mutant in that
 * file and make behaviour 2's red unreadable [brief red-team 2].
 *
 * The source set and both pinned lists are also read by
 * scripts/safe-item-path-mutants.mjs's `census` group, which mutates real
 * source files (never this one) and re-runs this file to prove the census
 * both bites (mE, mF) and does not false-drift on a reformat (mG).
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { test } from "node:test";
import ts from "typescript";

const repo = resolve(process.argv[2] ?? ".");

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  console.error(`${ok ? "PASS" : "FAIL"}  ${name.padEnd(70)} ${detail}`); // W-423: stderr, so a selected row's TAP opens stdout
  if (!ok) failed++;
};

// ---------------------------------------------------------------------------
// Source set: every .ts file under packages/, apps/, adapters/, excluding
// node_modules, dist, *.test.ts and *.d.ts. Sorted by relative path (POSIX
// separators) for a deterministic, platform-independent order — never the
// raw order readdirSync's `recursive` option happens to return, which the
// docs do not promise. "packages/cli" sorts before "packages/commands"
// alphabetically, which is what the brief's own pinned order relies on.
// ---------------------------------------------------------------------------
const SOURCE_ROOTS = ["packages", "apps", "adapters"];

function isExcludedRel(rel: string): boolean {
  const parts = rel.split("/");
  if (parts.includes("node_modules") || parts.includes("dist")) return true;
  if (!rel.endsWith(".ts")) return true;
  if (rel.endsWith(".test.ts") || rel.endsWith(".d.ts")) return true;
  return false;
}

export function sourceFiles(root: string): string[] {
  const found: string[] = [];
  for (const base of SOURCE_ROOTS) {
    const abs = join(root, base);
    let entries: import("node:fs").Dirent[];
    try {
      entries = readdirSync(abs, { recursive: true, withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (!e.isFile()) continue;
      const parentAbs = (e as unknown as { parentPath?: string }).parentPath ?? e.path;
      const abs2 = join(parentAbs, e.name);
      const rel = relative(root, abs2).split(sep).join("/");
      if (isExcludedRel(rel)) continue;
      found.push(rel);
    }
  }
  return found.sort();
}

// ---------------------------------------------------------------------------
// AST helpers shared by both inventories.
// ---------------------------------------------------------------------------

function parse(root: string, rel: string): ts.SourceFile {
  const abs = join(root, rel);
  const text = readFileSync(abs, "utf8");
  return ts.createSourceFile(abs, text, ts.ScriptTarget.Latest, true);
}

/** Nearest enclosing named function, walking `.parent` — a FunctionDeclaration
 *  by its own name, a function/arrow expression by the identifier it's bound
 *  to (`const name = () => …` or `name: () => …`), a method by its name.
 *  "<module>" for top-level code. The scan's answer is authoritative over
 *  the brief's table if the two ever disagree (an arrow-function wrapper,
 *  say) — no line numbers, so this is the only way a call is named at all. */
function enclosingFunctionName(node: ts.Node): string {
  let cur: ts.Node | undefined = node.parent;
  while (cur) {
    if (ts.isFunctionDeclaration(cur) && cur.name) return cur.name.text;
    if (ts.isMethodDeclaration(cur) && ts.isIdentifier(cur.name)) return cur.name.text;
    if (ts.isFunctionExpression(cur) || ts.isArrowFunction(cur)) {
      const p = cur.parent;
      if (p && ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) return p.name.text;
      if (p && ts.isPropertyAssignment(p) && ts.isIdentifier(p.name)) return p.name.text;
    }
    cur = cur.parent;
  }
  return "<module>";
}

// ---------------------------------------------------------------------------
// Inventory A — every safeItemPath call site.
// ---------------------------------------------------------------------------

/** Local names bound to the helper in one file: direct call names (an
 *  imported/aliased binding, or the name it's declared under in writes.ts
 *  itself) and namespace names (`import * as ns` — checked at the call site
 *  via `ns.safeItemPath`). */
function helperBindings(sf: ts.SourceFile): { direct: Set<string>; namespaces: Set<string> } {
  const direct = new Set<string>();
  const namespaces = new Set<string>();
  function visit(node: ts.Node): void {
    if (ts.isFunctionDeclaration(node) && node.name?.text === "safeItemPath") direct.add("safeItemPath");
    if (ts.isImportDeclaration(node) && node.importClause?.namedBindings) {
      const nb = node.importClause.namedBindings;
      if (ts.isNamedImports(nb)) {
        for (const spec of nb.elements) {
          const imported = (spec.propertyName ?? spec.name).text;
          if (imported === "safeItemPath") direct.add(spec.name.text);
        }
      } else if (ts.isNamespaceImport(nb)) {
        namespaces.add(nb.name.text);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
  return { direct, namespaces };
}

/** The string literal last argument of an inner `join(...)` call passed as
 *  the helper's first argument, or "?" — this is inventory A's `dir`
 *  component. */
function callDirLabel(call: ts.CallExpression): string {
  const firstArg = call.arguments[0];
  if (firstArg && ts.isCallExpression(firstArg) && ts.isIdentifier(firstArg.expression) && firstArg.expression.text === "join") {
    const last = firstArg.arguments[firstArg.arguments.length - 1];
    if (last && ts.isStringLiteral(last)) return last.text;
  }
  return "?";
}

function collectInventoryA(root: string, rel: string): string[] {
  const sf = parse(root, rel);
  const { direct, namespaces } = helperBindings(sf);
  const counts = new Map<string, number>();
  const keys: string[] = [];
  function visit(node: ts.Node): void {
    if (ts.isCallExpression(node)) {
      let isHelperCall = false;
      if (ts.isIdentifier(node.expression) && direct.has(node.expression.text)) isHelperCall = true;
      else if (
        ts.isPropertyAccessExpression(node.expression) &&
        ts.isIdentifier(node.expression.expression) &&
        namespaces.has(node.expression.expression.text) &&
        node.expression.name.text === "safeItemPath"
      )
        isHelperCall = true;
      if (isHelperCall) {
        const fn = enclosingFunctionName(node);
        const dir = callDirLabel(node);
        const groupKey = `${fn}:${dir}`;
        const n = (counts.get(groupKey) ?? 0) + 1;
        counts.set(groupKey, n);
        keys.push(`${rel}:${fn}:${dir}#${n}`);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
  return keys;
}

// ---------------------------------------------------------------------------
// Inventory B — every raw id-to-path join: any TemplateExpression whose last
// literal chunk ends in ".md", anywhere in the source set. No filter on how
// the interpolated expression is spelled is permitted [censor round 1,
// F-1] — scan wide, then adjudicate each entry's disposition in the pin.
// ---------------------------------------------------------------------------

function collectInventoryB(root: string, rel: string): string[] {
  const sf = parse(root, rel);
  const counts = new Map<string, number>();
  const keys: string[] = [];
  function visit(node: ts.Node): void {
    if (ts.isTemplateExpression(node)) {
      const spans = node.templateSpans;
      const lastSpan = spans[spans.length - 1];
      if (lastSpan && lastSpan.literal.text.endsWith(".md")) {
        const fn = enclosingFunctionName(node);
        const n = (counts.get(fn) ?? 0) + 1;
        counts.set(fn, n);
        keys.push(`${rel}:${fn}#${n}`);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
  return keys;
}

// ---------------------------------------------------------------------------
// W-163 — inventories C (a raw date parse) and D (a raw file access).
//
// Source set for both: non-test .ts/.tsx under packages/, apps/ and adapters/,
// plus scripts/*.mjs. Inventory C is typed: one ts.createProgram over the set
// lets the checker say whether a `new Date(x)` argument is a number or a Date
// (not a site) or anything else (a site). Keys are `rel:fn:what#n`, never a
// line number, so a reformat moves nothing.
// ---------------------------------------------------------------------------
const CD_BASES = ["packages", "apps", "adapters"];

function isExcludedCD(rel: string): boolean {
  const parts = rel.split("/");
  if (parts.includes("node_modules") || parts.includes("dist") || parts.includes("test") || parts.includes("tests-serve")) return true;
  if (!/\.(ts|tsx)$/.test(rel) || rel.endsWith(".d.ts") || /\.(test|spec)\.tsx?$/.test(rel)) return true;
  return false;
}

export function sourceFilesCD(root: string): string[] {
  const found: string[] = [];
  for (const base of CD_BASES) {
    let entries: import("node:fs").Dirent[];
    try {
      entries = readdirSync(join(root, base), { recursive: true, withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (!e.isFile()) continue;
      const parentAbs = (e as unknown as { parentPath?: string }).parentPath ?? e.path;
      const rel = relative(root, join(parentAbs, e.name)).split(sep).join("/");
      if (!isExcludedCD(rel)) found.push(rel);
    }
  }
  try {
    for (const name of readdirSync(join(root, "scripts"))) if (name.endsWith(".mjs") && !/\.test\.mjs$/.test(name)) found.push(`scripts/${name}`);
  } catch {
    // no scripts/ directory
  }
  return found.sort();
}

const FS_MODULES = new Set(["fs", "node:fs", "fs/promises", "node:fs/promises"]);
const MODULE_MODULES = new Set(["module", "node:module"]);
const RAW_FS = new Set([
  "readFileSync", "readFile", "openSync", "open", "createReadStream",
  "writeFileSync", "writeFile", "appendFileSync", "appendFile", "createWriteStream",
  "mkdirSync", "mkdir", "rmSync", "rm", "rmdirSync", "unlinkSync", "unlink",
  "renameSync", "rename", "copyFileSync", "copyFile", "cpSync", "symlinkSync", "truncateSync",
]);

interface Site {
  key: string;
  rel: string;
  fn: string;
  /** W-425: a read (W425_FLAG_READS) whose options may name a write flag: the rule judges it a write. */
  writeFlag?: true;
}

interface CDScan {
  c: Site[];
  d: Site[];
  /** W-423: every direct call of any fs function (node:fs, node:fs/promises), RAW_FS or not, keyed as `d` is. */
  fs: Site[];
  /** W-423: every use of an fs function outside RAW_FS other than as a direct call (W423_FS_VALUES aside). */
  fsUses: string[];
  /** `rel:fn` of every function that calls a containment helper. */
  helperCallers: Set<string>;
  /** Anything that binds `fs` outside the static imports the scan understands. */
  outOfDomain: string[];
}

/** W-423: the fs module's names that are values opening no path: a use of one is not a call to judge. W-425: the stream classes
 * ReadStream and WriteStream open a path when constructed, so they are not here: a construction is a direct site, and any other
 * use is an `fsUses` finding. */
const W423_FS_VALUES = new Set(["constants", "F_OK", "R_OK", "W_OK", "X_OK", "Stats", "Dirent", "Dir"]);
/** W-425: the read-only names whose options take a `flag` or `flags`, and node's read flags (O_RDONLY, with or without O_SYNC). */
const W425_FLAG_READS = new Set(["readFileSync", "readFile", "createReadStream", "ReadStream"]);
const W425_READ_FLAGS = new Set(["r", "rs", "sr"]);
/** W-425: whether a read's options (its second argument) may name a write flag. It is a read only when no options, an
 * encoding string or a callback is passed, or an object literal whose every `flag` or `flags` is a literal read flag and which has
 * no `__proto__` key other than `__proto__: null` (an inherited flag), spread or computed key; a getter, setter, method or shorthand named `flag` or `flags`, and
 * any other form (a variable, a call, a numeric or non-literal flag) fails closed as a write. A property on any other name is ignored. */
function w425WriteFlag(args: readonly ts.Expression[]): boolean {
  if (args.slice(0, 2).some(ts.isSpreadElement)) return true;
  const o = args[1];
  if (o === undefined || ts.isStringLiteralLike(o) || ts.isArrowFunction(o) || ts.isFunctionExpression(o)) return false;
  if (!ts.isObjectLiteralExpression(o)) return true;
  return o.properties.some((p) => {
    if (ts.isSpreadAssignment(p) || ts.isComputedPropertyName(p.name)) return true;
    const key = ts.isIdentifier(p.name) || ts.isStringLiteralLike(p.name) ? p.name.text : undefined;
    if (key === "__proto__") return !(ts.isPropertyAssignment(p) && p.initializer.kind === ts.SyntaxKind.NullKeyword);
    if (key !== "flag" && key !== "flags") return false;
    return !(ts.isPropertyAssignment(p) && ts.isStringLiteralLike(p.initializer) && W425_READ_FLAGS.has(p.initializer.text));
  });
}
const CONTAINMENT_HELPERS = new Set(["requireRealDirectory", "ensureRealDirectory", "existingRealDirectory", "readContainedRegularFile", "createNextRecord"]);

// What a name can be bound to: the fs module, `Date`, the global object (whose `.Date` is `Date`), or node:module.
type Kind = "fs" | "date" | "global" | "mod";
const KIND_LABEL: Record<Kind, string> = { fs: "the fs module", date: "Date", global: "the global object", mod: "node:module" };
/** The kind of `<kind>.<name>` when it is itself a namespace (fs.promises, fs.default, globalThis.Date); else undefined. */
const memberKind = (kind: Kind, name: string): Kind | undefined =>
  kind === "fs" && (name === "promises" || name === "default") ? "fs" : kind === "global" && name === "Date" ? "date" : undefined;
const WRAPPERS = (n: ts.Node): n is ts.ParenthesizedExpression | ts.AsExpression | ts.NonNullExpression | ts.SatisfiesExpression | ts.TypeAssertion =>
  ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isNonNullExpression(n) || ts.isSatisfiesExpression(n) || ts.isTypeAssertionExpression(n);
const unwrap = (n: ts.Node): ts.Node => (WRAPPERS(n) ? unwrap(n.expression) : n);
/** The member a property or element access names: its name, a string literal key, or undefined for any other key. */
const memberOf = (n: ts.PropertyAccessExpression | ts.ElementAccessExpression): string | undefined =>
  ts.isPropertyAccessExpression(n) ? n.name.text : ts.isStringLiteralLike(n.argumentExpression) ? n.argumentExpression.text : undefined;
/** An identifier that declares or names something (a binding, a property key, a member) rather than reading a binding. */
function isNamePosition(id: ts.Identifier): boolean {
  const p = id.parent as ts.Node & { name?: ts.Node; propertyName?: ts.Node };
  if (ts.isShorthandPropertyAssignment(p) || ts.isExportSpecifier(p)) return false; // `{ x }` and `export { x }` read x
  return p.name === id || p.propertyName === id || (ts.isQualifiedName(p) && p.right === id);
}

function scanCD(root: string, rels: string[]): CDScan {
  const options: ts.CompilerOptions = {
    allowJs: true,
    noEmit: true,
    skipLibCheck: true,
    strict: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    jsx: ts.JsxEmit.ReactJSX,
    types: ["node"],
    typeRoots: [join(root, "node_modules/@types")],
  };
  const program = ts.createProgram(rels.map((r) => join(root, r)), options);
  const checker = program.getTypeChecker();
  const out: CDScan = { c: [], d: [], fs: [], fsUses: [], helperCallers: new Set(), outOfDomain: [] };
  for (const rel of rels) {
    const sf = program.getSourceFile(join(root, rel));
    if (!sf) {
      out.outOfDomain.push(`${rel}: not in the program`);
      continue;
    }
    // parseDiagnostics is internal API but is the one honest "does it parse" answer.
    const diags = (sf as unknown as { parseDiagnostics?: readonly ts.Diagnostic[] }).parseDiagnostics ?? [];
    if (diags.length) out.outOfDomain.push(`${rel}: parse error`);

    // The census follows one form: a direct call. `ns` holds the names that are a whole namespace (an fs import, `Date`,
    // the global object, node:module); `named` holds fs functions imported on their own. Any other use of an fs function,
    // an fs namespace, Date.parse or the Date constructor (aliased, destructured, stored, passed, returned, exported) is an
    // out-of-domain finding, so no alias is ever tracked: it fails by rule. Names are matched without scope, so a shadowing
    // name is a false alarm, never a miss.
    const ns = new Map<string, Kind>([["Date", "date"], ["globalThis", "global"], ["global", "global"], ["window", "global"], ["self", "global"]]);
    const named = new Map<string, string>();
    const kindOf = (e: ts.Node): Kind | undefined => {
      const x = unwrap(e);
      if (ts.isIdentifier(x)) return ns.get(x.text);
      if (ts.isPropertyAccessExpression(x) || ts.isElementAccessExpression(x)) {
        const base = kindOf(x.expression);
        const name = memberOf(x);
        return base !== undefined && name !== undefined ? memberKind(base, name) : undefined;
      }
      return undefined;
    };
    for (const st of sf.statements) {
      if (ts.isImportDeclaration(st) && ts.isStringLiteral(st.moduleSpecifier)) {
        const m = st.moduleSpecifier.text;
        const kind: Kind | undefined = FS_MODULES.has(m) ? "fs" : MODULE_MODULES.has(m) ? "mod" : undefined;
        const c = st.importClause;
        if (kind === undefined || !c) continue;
        if (c.name) ns.set(c.name.text, kind);
        const nb = c.namedBindings;
        if (nb && ts.isNamespaceImport(nb)) ns.set(nb.name.text, kind);
        if (nb && ts.isNamedImports(nb))
          for (const el of nb.elements) {
            const imported = (el.propertyName ?? el.name).text;
            const inner = imported === "default" ? kind : memberKind(kind, imported);
            if (inner !== undefined) ns.set(el.name.text, inner);
            else if (kind === "fs") named.set(el.name.text, imported);
          }
      }
      if (ts.isExportDeclaration(st) && st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier) && (FS_MODULES.has(st.moduleSpecifier.text) || MODULE_MODULES.has(st.moduleSpecifier.text)))
        out.outOfDomain.push(`${rel}: export from ${st.moduleSpecifier.text}`);
      if (ts.isImportEqualsDeclaration(st) && ts.isExternalModuleReference(st.moduleReference) && ts.isStringLiteral(st.moduleReference.expression) && (FS_MODULES.has(st.moduleReference.expression.text) || MODULE_MODULES.has(st.moduleReference.expression.text)))
        out.outOfDomain.push(`${rel}: import = require(${st.moduleReference.expression.text})`);
    }

    /** The expression around `e` once parentheses and casts are peeled off. */
    const outer = (e: ts.Node): ts.Node => {
      let top = e;
      while (top.parent && WRAPPERS(top.parent) && top.parent.expression === top) top = top.parent;
      return top;
    };
    /** A namespace may only be the base of a member access (and, for Date, a constructor, a call, `instanceof` or `typeof`). */
    const nsUseSeen = (e: ts.Node, kind: Kind): boolean => {
      const top = outer(e);
      const p = top.parent;
      if (ts.isPropertyAccessExpression(p) || ts.isElementAccessExpression(p)) return p.expression === top;
      if (ts.isTypeOfExpression(p) || ts.isQualifiedName(p) || ts.isTypeNode(p)) return true;
      if (kind === "date" && (ts.isNewExpression(p) || ts.isCallExpression(p))) return p.expression === top;
      return kind === "date" && ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.InstanceOfKeyword && p.right === top;
    };

    const escapes = new Set<string>();
    const counts = new Map<string, number>();
    const nth = (k: string): number => {
      const n = (counts.get(k) ?? 0) + 1;
      counts.set(k, n);
      return n;
    };
    const site = (list: Site[], tag: "C" | "D", n: ts.Node, what: string): void => {
      const fn = enclosingFunctionName(n);
      list.push({ key: `${rel}:${fn}:${what}#${nth(`${tag}:${fn}:${what}`)}`, rel, fn });
    };
    const visit = (n: ts.Node): void => {
      if (ts.isIdentifier(n) || ts.isStringLiteralLike(n)) {
        // the only ways to reach fs that no import shows: a require function or the builtin loader
        if (n.text === "createRequire" || n.text === "getBuiltinModule") out.outOfDomain.push(`${rel}: ${n.text}`);
      }
      // a reference: an fs function or Date.parse (followed only as the callee of a direct call), or a whole namespace
      if ((ts.isIdentifier(n) && !isNamePosition(n)) || ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n)) {
        let fnRef: { list: Site[]; tag: "C" | "D"; what: string } | undefined;
        if (ts.isIdentifier(n)) {
          const one = named.get(n.text);
          if (one !== undefined && RAW_FS.has(one)) fnRef = { list: out.d, tag: "D", what: one };
        } else {
          const base = kindOf(n.expression);
          const name = memberOf(n);
          if (base === "fs" && (name === undefined || RAW_FS.has(name))) fnRef = { list: out.d, tag: "D", what: name ?? "<computed>" };
          if (base === "date" && name === "parse") fnRef = { list: out.c, tag: "C", what: "Date.parse" };
          // the Date member allowlist: parse (a C site), UTC and now, each only as a direct call; any other member fails closed
          if (base === "date" && name === undefined) escapes.add(`${rel}:${enclosingFunctionName(n)}: a computed member of Date is off the Date member allowlist`);
          if (base === "date" && name !== undefined && name !== "parse") {
            const top = outer(n);
            const called = ts.isCallExpression(top.parent) && top.parent.expression === top;
            const typePos = ts.isTypeNode(top.parent) || ts.isQualifiedName(top.parent);
            if (!typePos && !((name === "UTC" || name === "now") && called)) escapes.add(`${rel}:${enclosingFunctionName(n)}: Date.${name} is off the Date member allowlist (parse, UTC and now, called)`);
          }
          if (base === "mod" && name === undefined) escapes.add(`${rel}:${enclosingFunctionName(n)}: a computed member of node:module is used where the scan cannot follow it`);
        }
        // W-423: every fs function, RAW_FS or not: a direct call is an `fs` site; any other use, outside RAW_FS (whose
        // own rule above holds) and the fs module's values, is an `fsUses` finding
        let fsName: string | undefined;
        if (ts.isIdentifier(n)) fsName = named.get(n.text);
        else if (kindOf(n.expression) === "fs") {
          const m = memberOf(n);
          fsName = m === undefined ? "<computed>" : memberKind("fs", m) === undefined ? m : undefined;
        }
        const top = outer(n);
        const type = ts.isTypeNode(top.parent) || ts.isQualifiedName(top.parent);
        if (fsName !== undefined && !type) {
          const fn = enclosingFunctionName(n);
          // W-425: a construction (`new WriteStream(p)`) is a direct site, as a call is; a value opening no path stays exempt
          const direct = (ts.isCallExpression(top.parent) || (ts.isNewExpression(top.parent) && !W423_FS_VALUES.has(fsName))) && top.parent.expression === top;
          const writeFlag = direct && W425_FLAG_READS.has(fsName) && w425WriteFlag(top.parent.arguments ?? []);
          if (direct) out.fs.push({ key: `${rel}:${fn}:${fsName}#${nth(`F:${fn}:${fsName}`)}`, rel, fn, ...(writeFlag ? { writeFlag: true as const } : {}) });
          else if (!RAW_FS.has(fsName) && !W423_FS_VALUES.has(fsName)) out.fsUses.push(`${rel}:${fn}: ${fsName} is used other than as a direct call`);
        }
        if (fnRef !== undefined && !type) {
          if (ts.isCallExpression(top.parent) && top.parent.expression === top) site(fnRef.list, fnRef.tag, n, fnRef.what);
          else escapes.add(`${rel}:${enclosingFunctionName(n)}: ${fnRef.what} is used other than as a direct call`);
        }
        const k = kindOf(n);
        if (k !== undefined && !nsUseSeen(n, k)) escapes.add(`${rel}:${enclosingFunctionName(n)}: ${KIND_LABEL[k]} is used where the scan cannot follow it`);
      }
      if (ts.isCallExpression(n)) {
        const callee = n.expression;
        const arg0 = n.arguments[0];
        const literal = arg0 !== undefined && ts.isStringLiteralLike(arg0);
        if (ts.isIdentifier(callee) && callee.text === "require" && (!literal || FS_MODULES.has(arg0.text))) out.outOfDomain.push(`${rel}: require(${literal ? arg0.text : "…"})`);
        if (callee.kind === ts.SyntaxKind.ImportKeyword && (!literal || FS_MODULES.has(arg0.text))) out.outOfDomain.push(`${rel}: import(${literal ? arg0.text : "…"})`);
        // helper callers
        const calleeName = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : "";
        if (CONTAINMENT_HELPERS.has(calleeName)) out.helperCallers.add(`${rel}:${enclosingFunctionName(n)}`);
      }
      if (ts.isNewExpression(n) && kindOf(n.expression) === "date" && n.arguments?.length === 1) {
        const a = n.arguments[0]!;
        const literal = ts.isStringLiteral(a) || ts.isNoSubstitutionTemplateLiteral(a);
        const ty = checker.getTypeAtLocation(a);
        const safe = !!(ty.flags & ts.TypeFlags.NumberLike) || checker.typeToString(ty) === "Date";
        if (!literal && !safe) site(out.c, "C", n, "new Date");
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
    out.outOfDomain.push(...escapes);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Pinned lists. Order is file-then-source order over the sorted source set.
// ---------------------------------------------------------------------------

const PINNED_A: string[] = [
  "packages/cli/src/next.ts:runNext:opera#1",
  "packages/cli/src/retro.ts:classifyAddressedTarget:opera#1",
  "packages/cli/src/retro.ts:classifyAddressedTarget:decisions#1",
  "packages/cli/src/retro.ts:readOpus:opera#1",
  "packages/cli/src/retro.ts:draftOpusRetro:acta#1",
  "packages/cli/src/retro.ts:draftOpusRetro:opera#1",
  "packages/commands/src/lifecycle.ts:runReady:opera#1",
  "packages/commands/src/lifecycle.ts:runDone:opera#1",
  "packages/commands/src/lifecycle.ts:runReview:opera#1",
  "packages/commands/src/lifecycle.ts:runHalt:opera#1",
  "packages/commands/src/lifecycle.ts:runHalt:decisions#1",
  "packages/commands/src/lifecycle.ts:openRuledRecord:opera#1",
  "packages/commands/src/lifecycle.ts:patronDecisionProblem:decisions#1",
  "packages/commands/src/lifecycle.ts:runWaive:opera#1",
  "packages/commands/src/lifecycle.ts:runAmend:opera#1",
  "packages/commands/src/run.ts:opusWorktree:.worktrees#1",
  "packages/commands/src/verdict.ts:readSequence:ci#1",
  "packages/commands/src/verdict.ts:runVerdict:opera#1",
  "packages/commands/src/verify.ts:runVerify:opera#1",
  "packages/commands/src/writes.ts:runHandoff:opera#1",
  "packages/commands/src/writes.ts:runEmit:opera#1",
  "packages/commands/src/writes.ts:runPetitio:opera#1",
  "packages/commands/src/writes.ts:runAnswer:petitiones#1",
  "packages/commands/src/writes.ts:runAnswer:opera#1",
  "packages/commands/src/writes.ts:runGreenlight:opera#1",
];

interface PinnedB {
  key: string;
  disposition: string;
  why: string;
}

// Re-derived with this file's own AST rule (no spelling filter) at HEAD,
// 2026-09-24, and confirmed entry-for-entry against studio/briefs/W-047.md's
// signed 29-entry table before pinning [censor round 1, F-1; brief amendment
// 2]: same 29 keys, same order, no disagreement to report. The twelve
// entries pinned in round 1 (including pruneStaleOpusBranches, corrected
// from the brief's original `pruneBranches`) keep their keys and #nth
// unchanged. A 30th entry (apps/web/tests-serve/answer.spec.ts) was added by
// W-067: the census is source-wide by construction (no test-file exclusion
// for inventory B, unlike inventory A's non-test filter), so a new spec that
// joins an id onto a ".md" path surfaces here too — dispositioned "bypass"
// above rather than silently exempted.
const PINNED_B: PinnedB[] = [
  { key: "apps/server/src/store.ts:opus#1", disposition: "guarded", why: "safeId(id) refuses before the raw join" },
  {
    key: "apps/web/tests-serve/answer.spec.ts:<module>#1",
    disposition: "bypass",
    why: "W-067 acceptance smoke, test-only: target.id is read back from the served instance's own /api/inbox response and joined against a mkdtemp scratch studio this same test creates and deletes — a traversal here reaches nothing but the test's own throwaway temp dir, never studio/ or examples/sample-studio itself",
  },
  {
    key: "apps/web/tests-serve/board.spec.ts:setOpusState#1",
    disposition: "bypass",
    why: "W-064 mounted fixtures, test-only: id is always a literal opus id this same test file writes ('W-002'/'W-005'/'W-007'), joined against a mkdtemp scratch studio startRestartable/startServed creates and deletes — same shape as answer.spec.ts's own bypass above, never studio/ or examples/sample-studio itself",
  },
  {
    key: "apps/web/tests-serve/board.spec.ts:setOpusTitle#1",
    disposition: "bypass",
    why: "same function family as setOpusState#1 above — a literal id, a throwaway temp studio",
  },
  {
    key: "apps/web/tests-serve/board.spec.ts:setOpusBody#1",
    disposition: "bypass",
    why: "same function family as setOpusState#1 above — a literal id, a throwaway temp studio",
  },
  {
    key: "apps/web/tests-serve/board.spec.ts:setTraditioNext#1",
    disposition: "bypass",
    why: "same function family as setOpusState#1 above — a literal id, a throwaway temp studio",
  },
  {
    key: "apps/web/tests-serve/walk.spec.ts:<module>#1",
    disposition: "bypass",
    why: "W-110 behaviour 3 seeding, test-only: the period id is read back from the served instance's own /api/health `due` answer and joined against the mkdtemp scratch studio this same test creates and deletes — same shape as answer.spec.ts's own bypass above, never studio/ or examples/sample-studio itself",
  },
  { key: "packages/cli/src/branch.ts:readOpusRecord#1", disposition: "bypass", why: "positional <opus-id>, into a git pathspec" },
  { key: "packages/cli/src/branch.ts:readOpusRecord#2", disposition: "bypass", why: "same value, same pathspec, error path" },
  { key: "packages/cli/src/branch.ts:readOpusRecord#3", disposition: "bypass", why: "same value, filesystem read fallback" },
  { key: "packages/cli/src/branch.ts:mergeOpusBranch#1", disposition: "bypass", why: "positional <opus-id>, read + named in an error" },
  { key: "packages/cli/src/branch.ts:runBranch#1", disposition: "bypass", why: "positional <opus-id>, existence gate before branching" },
  { key: "packages/cli/src/branch.ts:runMerge#1", disposition: "bypass", why: "positional <opus-id>, existence gate before merging" },
  { key: "packages/cli/src/close.ts:closeChecks#1", disposition: "bypass", why: "positional <opus-id> from runClose (:68-74)" },
  {
    key: "packages/cli/src/init.ts:initStudio#1",
    disposition: "derived",
    why: "isoDateInZone(now, timezone) — Intl output, digits and hyphens; an invalid zone throws, it does not escape",
  },
  { key: "packages/cli/src/new.ts:runNew#1", disposition: "derived", why: "W-### from createNextRecord, front-matter spec: value" },
  { key: "packages/cli/src/new.ts:runNew#2", disposition: "derived", why: "same allocated id, briefs/ companion write" },
  {
    key: "packages/cli/src/next.ts:recordRel#1",
    disposition: "guarded",
    why: "W-124: opus matches ID_RE and passes safeItemPath in runNext before any call; the value only reaches a git pathspec (`git show <ref>:<studio>/opera/<id>.md`) or readContainedRegularFile, never a write",
  },
  {
    key: "packages/cli/src/next.ts:briefRel#1",
    disposition: "guarded",
    why: "W-124: same guarded opus as recordRel#1; read-only (git pathspec or readContainedRegularFile), never a write",
  },
  {
    key: "packages/cli/src/next.ts:discharged#1",
    disposition: "derived",
    why: "W-834: a decision id captured by /^(D-[0-9]+)\\.md$/ from master's decisions/ listing (ceilingRuling); only printed in a why, never read or written",
  },
  {
    key: "packages/cli/src/next.ts:atCeiling#1",
    disposition: "derived",
    why: "W-834: a decision id captured by /^(D-[0-9]+)\\.md$/ from master's decisions/ listing (ceilingRuling); only printed in a why, never read or written",
  },
  {
    key: "packages/cli/src/next.ts:readFixCheck#1",
    disposition: "guarded",
    why: "W-309: same guarded opus as recordRel#1; read-only, through readContainedRegularFile under <repo>/.bisellium (reviews/), never a write",
  },
  {
    key: "packages/cli/src/next.ts:dispatch#1",
    disposition: "guarded",
    why: "W-338: same guarded opus as recordRel#1; the ui-lead's prompt name is only printed in the order, never read or written by next",
  },
  {
    key: "packages/cli/src/next.ts:fixCheckSteps#1",
    disposition: "guarded",
    why: "W-309: same guarded opus as recordRel#1; the census location is only printed in the perform's output, never read or written through it",
  },
  { key: "packages/cli/src/prune.ts:pruneStaleOpusBranches#1", disposition: "derived", why: 'id is branch.replace(/^opus\\//, ""); git refuses ".." in a ref name' },
  {
    key: "packages/cli/src/prune.ts:pruneCiLogs#1",
    disposition: "guarded",
    why: "W-131: the opus id is captured by /^([A-Za-z]+-\\d+)-…/ from a ci/ directory entry and goes only to readContainedRegularFile, which refuses symlinks and escapes before the state read; the deleted ci/<name> is checked by the same helper before unlinkSync",
  },
  { key: "packages/cli/src/prune.ts:opusDone#1", disposition: "guarded", why: "W-489: the id is a /[A-Z]+-\\d+/ token of a worktree's name or branch and goes only to readContainedRegularFile, which refuses symlinks and escapes before the state read" },
  { key: "packages/cli/src/queue.ts:branchStates#1", disposition: "guarded", why: "W-555: opera/<id>.md and refs/heads/opus/<id> for an id readQueue passed (isId: ID_RE, no ..), handed to git cat-file as one argv element, a blob path inside the ref's tree; never a file system path" },
  { key: "packages/cli/src/retro.ts:draftRetro#1", disposition: "derived", why: "L-### from createNextRecord" },
  { key: "packages/cli/src/retro.ts:draftRetro#2", disposition: "derived", why: "P-### from createNextRecord" },
  {
    key: "packages/cli/src/retro.ts:draftRetro#3",
    disposition: "derived",
    why: "--cascade passes Number() + Number.isFinite in runRetro (:565-567); a finite number carries no separator",
  },
  { key: "packages/cli/src/rules/queue.ts:stateOf#1", disposition: "guarded", why: "W-806: opera/<id>.md for an id readQueue passed (isId: ID_RE, no ..), read only through readContainedRegularFile under opera/" },
  {
    key: "packages/cli/src/tick.ts:writeDailyActum#1",
    disposition: "bypass",
    why: "sella id read from bisellium.yml, unguarded at the join, and it writes acta/<date>-<sella>-daily.md. Mitigation, not a guard: path.id.unvalidated blocks a non-id sella at check time. Newly surfaced — see Intent",
  },
  {
    key: "packages/commands/src/auto-greenlight.ts:readRecord#1",
    disposition: "guarded",
    why: "W-403: the opus id (the greenlight positional, already through safeItemPath, or a record's parent: value) goes only to readContainedRegularFile, which refuses an escape, a symlink and a non-regular file; it reads only",
  },
  {
    key: "packages/commands/src/builder-run.ts:attachReceipt#1",
    disposition: "guarded",
    why: "runCommand passes opus through seatInstance's ID_RE-equivalent guard before runBuilderCommand can attach the receipt",
  },
  {
    key: "packages/commands/src/builder-run.ts:runBuilderCommand#1",
    disposition: "guarded",
    why: "runCommand passes request.opus through seatInstance's ID_RE-equivalent guard before the only call to runBuilderCommand",
  },
  {
    key: "packages/commands/src/builder-run.ts:admitCurrentGates#1",
    disposition: "guarded",
    why: "W-312: runReview passes opus through safeItemPath and readContainedRegularFile before calling gate admission; next calls it with the id runNext validated against ID_RE; each gate log is read through readContainedRegularFile under ci/",
  },
  {
    key: "packages/commands/src/builder-run.ts:admitCurrentRunReceipt#1",
    disposition: "guarded",
    why: "runReview passes opus through safeItemPath and readContainedRegularFile before calling receipt admission",
  },
  {
    key: "packages/commands/src/builder-run.ts:admitCurrentRunReceipt#2",
    disposition: "guarded",
    why: "same caller guard as #1: runReview passes opus through safeItemPath before admission, and the briefs/ join is read-only (a missing or unreadable brief refuses admission)",
  },
  {
    key: "packages/commands/src/context.ts:buildContextFor#1",
    disposition: "derived",
    why: "a display label inside the context bundle; never reaches the filesystem",
  },
  { key: "packages/commands/src/ids.ts:createNextRecord#1", disposition: "derived", why: "W/P/L-### from the shared ref-aware allocator" },
  {
    key: "packages/commands/src/lifecycle.ts:unsafeOpusProblem#1",
    disposition: "guarded",
    why: "opusId first passed safeItemPath at every caller, then readContainedRegularFile rejects non-regular and symlinked opera paths",
  },
  { key: "packages/commands/src/lifecycle.ts:runReady#1", disposition: "guarded", why: "opusId passed safeItemPath and the resulting brief passes readContainedRegularFile" },
  {
    key: "packages/commands/src/lifecycle.ts:runHalt#1",
    disposition: "guarded",
    why: "decisionId passes safeItemPath and readContainedRegularFile before the decision is read",
  },
  { key: "packages/commands/src/lifecycle.ts:runConclude#1", disposition: "guarded", why: "opusId passed safeItemPath in openRuledRecord, so the report name under acta/ holds a contained id" },
  {
    key: "packages/commands/src/lifecycle.ts:patronDecisionProblem#1",
    disposition: "guarded",
    why: "decisionId passes safeItemPath and readContainedRegularFile before the decision is read",
  },
  { key: "packages/commands/src/lifecycle.ts:runWaive#1", disposition: "guarded", why: "decisionId passed patronDecisionProblem -> safeItemPath and readContainedRegularFile" },
  { key: "packages/commands/src/light-gates.ts:commandsAt#1", disposition: "guarded", why: "W-610: runReview passes opus through safeItemPath before gate admission and runNext validates it against ID_RE; the value only reaches a git pathspec (`git show HEAD:<studio>/briefs/<id>.md`), never a write" },
  {
    key: "packages/commands/src/opus-model.ts:currentDesign#1",
    disposition: "guarded",
    why: "W-338: id is the caller's opus id (the CLI id after safeItemPath, or a contained record's file name) and equals the record's id; the brief is read only through readContainedRegularFile under briefs/",
  },
  {
    key: "packages/commands/src/opus-model.ts:ruling#1",
    disposition: "guarded",
    why: "decisionId matches ^D-[0-9]{3,}$ then passes readContainedRegularFile under decisions/",
  },
  { key: "packages/commands/src/talk.ts:writeActum#1", disposition: "derived", why: "slugify strips to [a-z0-9-], capped at 40" },
  { key: "packages/commands/src/talk.ts:writeActum#2", disposition: "derived", why: "same slug plus a numeric suffix" },
  {
    key: "packages/commands/src/verdict.ts:runVerdict#1",
    disposition: "guarded",
    why: "opusId passes safeItemPath and readContainedRegularFile before the record is read",
  },
  {
    key: "packages/commands/src/verify.ts:runVerify#1",
    disposition: "guarded",
    why: "opusId passes safeItemPath and readContainedRegularFile before the record is read",
  },
  { key: "packages/commands/src/writes.ts:safeItemPath#1", disposition: "helper", why: "the containment helper's own join — the one join that is allowed to be raw" },
  {
    key: "packages/commands/src/writes.ts:recordOwnerRefusal#1",
    disposition: "bypass-via-verify",
    why: "guarded at its lifecycle.ts callers, raw when verify.ts calls it",
  },
  {
    key: "packages/commands/src/writes.ts:opusRecordProblem#1",
    disposition: "guarded",
    why: "W-298: the id passes safeItemPath at its one caller, and the record is read through readContainedRegularFile, which refuses a symlink and an escape; the bytes are only parsed for the record's id",
  },
  {
    key: "packages/commands/src/writes.ts:runAnswer#1",
    disposition: "guarded",
    why: "W-163: petitioId passes safeItemPath, and the petitio is read through readContainedRegularFile, which refuses a symlink and an escape; the bytes are what the rollback restores",
  },
  { key: "packages/commands/src/writes.ts:runAnswer#2", disposition: "derived", why: "--charter-gap acta path; slugify as above" },
  { key: "packages/commands/src/writes.ts:runAnswer#3", disposition: "derived", why: "same slug plus a numeric suffix" },
  {
    key: "packages/commands/src/writes.ts:runGreenlight#1",
    disposition: "guarded",
    why: "W-163: opusId passes safeItemPath, and the opus is read through readContainedRegularFile; the bytes are what the rollback restores",
  },
];

// ---------------------------------------------------------------------------
// Run the scan, compare.
// ---------------------------------------------------------------------------

const files = sourceFiles(repo);
check("source set is non-empty", files.length > 0, String(files.length));

const scanA = files.flatMap((rel) => collectInventoryA(repo, rel));
const scanB = files.flatMap((rel) => collectInventoryB(repo, rel));

const REMEDY = "a containment call site changed — see studio/briefs/W-047.md; a new call site needs a traversal case, a new bypass needs a decision";

function diffLists(scanned: string[], pinned: string[]): { added: string[]; removed: string[] } {
  const scannedSet = new Set(scanned);
  const pinnedSet = new Set(pinned);
  return {
    added: scanned.filter((k) => !pinnedSet.has(k)),
    removed: pinned.filter((k) => !scannedSet.has(k)),
  };
}

// Inventory A -----------------------------------------------------------
check("inventory A: pinned list length matches the scan's own count", PINNED_A.length === scanA.length, `pinned=${PINNED_A.length} scan=${scanA.length}`);
{
  const { added, removed } = diffLists(scanA, PINNED_A);
  check(
    "inventory A: every safeItemPath call site is pinned, none missing",
    added.length === 0 && removed.length === 0,
    added.length || removed.length ? `${REMEDY} — added: ${JSON.stringify(added)} removed: ${JSON.stringify(removed)}` : "",
  );
  check("inventory A: scan order matches the pinned order exactly", JSON.stringify(scanA) === JSON.stringify(PINNED_A), JSON.stringify({ scanA, PINNED_A }));
}

// Inventory B -----------------------------------------------------------
const pinnedBKeys = PINNED_B.map((p) => p.key);
check("inventory B: pinned list length matches the scan's own count", PINNED_B.length === scanB.length, `pinned=${PINNED_B.length} scan=${scanB.length}`);
{
  const { added, removed } = diffLists(scanB, pinnedBKeys);
  check(
    "inventory B: every raw id-to-path join is pinned, none missing",
    added.length === 0 && removed.length === 0,
    added.length || removed.length ? `${REMEDY} — added: ${JSON.stringify(added)} removed: ${JSON.stringify(removed)}` : "",
  );
  check("inventory B: scan order matches the pinned order exactly", JSON.stringify(scanB) === JSON.stringify(pinnedBKeys), JSON.stringify({ scanB, pinnedBKeys }));
}
const knownDispositions = new Set(["guarded", "derived", "bypass", "helper", "bypass-via-verify"]);
check("inventory B: every pinned disposition is a recognized value", PINNED_B.every((p) => knownDispositions.has(p.disposition)), JSON.stringify(PINNED_B.map((p) => p.disposition)));

// ---------------------------------------------------------------------------
// W-163 — inventories C and D: pinned lists and checks (behaviour 6).
// ---------------------------------------------------------------------------

type Disposition = "helper" | "contained" | "guarded" | "outside" | "listed";
interface PinnedSite {
  key: string;
  disposition: Disposition;
  why: string;
}

/** The approved helpers' own bodies: a `helper` pin is valid only for one of these (file + function). */
const APPROVED_HELPERS = new Set([
  "packages/schema/src/index.ts:instant",
  "packages/commands/src/opus-model.ts:instant",
  "packages/commands/src/opus-model.ts:readContainedRegularFile",
  "packages/commands/src/ids.ts:createNextRecord",
  "packages/commands/src/ids.ts:ensureRealDirectory",
]);

// Inventory C — every raw date parse. After W-163 four remain: the strict
// UTC profile's own ordering parse, and the browser bundle's three reads of
// times the server already sent it.
const PINNED_C: PinnedSite[] = [
  {
    key: "apps/web/src/lib/board.ts:instantMs:new Date#1",
    disposition: "listed",
    why: "browser bundle: parses a display-only active-ask instant for the Board waiting-age rail; it shares no code with the server, so it cannot import the schema parser (W-410)",
  },
  {
    key: "apps/web/src/lib/board.ts:formatBoardTimestamp:new Date#1",
    disposition: "listed",
    why: "browser bundle: formats a timestamp the server already sent; it shares no code with the server, so it cannot import the schema parser. Follow-on: none (default 5)",
  },
  {
    key: "apps/web/src/lib/board.ts:liveLabel:new Date#1",
    disposition: "listed",
    why: "browser bundle: same as formatBoardTimestamp#1 — a server-sent time, no shared code (default 5)",
  },
  {
    key: "apps/web/src/lib/officinaTruth.ts:healthStamp:Date.parse#1",
    disposition: "listed",
    why: "browser bundle: a health stamp the server already sent, read for display only (default 5)",
  },
  {
    key: "packages/cli/src/launch.ts:readStarts:Date.parse#1",
    disposition: "outside",
    why: "W-543: parses the launch's own start times (starts.jsonl under ${XDG_STATE_HOME:-~/.local/state}/bisellium/launch/) and a clock it was handed, never an officina record's time",
  },
  {
    key: "packages/cli/src/launch.ts:runLaunch:Date.parse#1",
    disposition: "outside",
    why: "W-543: parses the launch's own start times (starts.jsonl under ${XDG_STATE_HOME:-~/.local/state}/bisellium/launch/) and a clock it was handed, never an officina record's time",
  },
  {
    key: "packages/commands/src/opus-model.ts:instant:Date.parse#1",
    disposition: "helper",
    why: "the exact-UTC profile's ordering instant: it runs only after utcTimestampProblem has accepted the string",
  },
];

const PINNED_D: PinnedSite[] = [
  { key: "adapters/native/src/index.ts:readFront:readFileSync#1", disposition: "listed", why: "reads a record by an absolute path the caller built; follow-on: read through readContainedRegularFile (the snapshot reader, Seams S1/S2)" },
  { key: "adapters/native/src/index.ts:readManifest:readFileSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (bisellium.yml); follow-on: read through readContainedRegularFile (the snapshot reader, Seams S1/S2)" },
  { key: "adapters/native/src/index.ts:readMilestones:readFileSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (milestones.yml); follow-on: read through readContainedRegularFile (the snapshot reader, Seams S1/S2)" },
  { key: "adapters/native/src/index.ts:snapshotDir:readFileSync#1", disposition: "listed", why: "reads each record found by a directory listing; follow-on: read through readContainedRegularFile (the snapshot reader, Seams S1/S2)" },
  { key: "adapters/native/src/index.ts:readUsageProviders:readFileSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (usage.yml); follow-on: read through readContainedRegularFile (the snapshot reader, Seams S1/S2)" },
  { key: "apps/server/src/branchRecords.ts:readBoundedRegular:open#1", disposition: "listed", why: "the server's own bounded reader: lstat, then open with O_NOFOLLOW, size-capped; follow-on: read through readContainedRegularFile or the server's bounded reader" },
  { key: "apps/server/src/http.ts:sendFile:readFileSync#1", disposition: "outside", why: "serves the built web assets from the package's own dist; never an officina file" },
  { key: "apps/server/src/http.ts:route:writeFileSync#1", disposition: "outside", why: "W-666: the posted receipt to a fresh mkdtemp directory under the OS tmp dir (flag wx, mode 0600), never an officina file" },
  { key: "apps/server/src/http.ts:route:rmSync#1", disposition: "outside", why: "W-666: removes that mkdtemp directory once the answer returns" },
  { key: "apps/server/src/store.ts:readOpusBody:openSync#1", disposition: "listed", why: "opens the opus record with O_NOFOLLOW; follow-on: read through readContainedRegularFile or the server's bounded reader" },
  { key: "apps/server/src/store.ts:readPausedAt:readFileSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (PAUSED); follow-on: read through readContainedRegularFile or the server's bounded reader" },
  { key: "apps/server/src/store.ts:readModelsRecord:readFileSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (models.json); follow-on: read through readContainedRegularFile or the server's bounded reader" },
  { key: "apps/server/src/store.ts:health:readFileSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (health.json); follow-on: read through readContainedRegularFile or the server's bounded reader" },
  { key: "apps/server/src/store.ts:timeline:readFileSync#1", disposition: "listed", why: "reads timeline/patron.jsonl, a fixed name under timeline/; follow-on: read through readContainedRegularFile or the server's bounded reader" },
  { key: "apps/server/src/store.ts:receipts:readFileSync#1", disposition: "listed", why: "reads receipts found by a directory listing; follow-on: read through readContainedRegularFile or the server's bounded reader" },
  { key: "packages/cli/src/branch.ts:rebaseOntoTrunk:rmSync#1", disposition: "outside", why: "removes a scratch directory it made under OS temp for the rebase" },
  { key: "packages/cli/src/branch.ts:rebaseOntoTrunk:rmSync#2", disposition: "outside", why: "removes a scratch directory it made under OS temp for the rebase" },
  { key: "packages/cli/src/check.ts:safeYaml:readFileSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (bisellium.yml, usage.yml); every listed name (aerarium/) goes through readContainedRegularFile instead" },
  { key: "packages/cli/src/docs.ts:collectDocFiles:readFileSync#1", disposition: "outside", why: "reads the repo's docs/ files, not an officina" },
  { key: "packages/cli/src/docs.ts:runDocs:mkdirSync#1", disposition: "outside", why: "writes docs/registry.json in the repo (--repo), not an officina" },
  { key: "packages/cli/src/docs.ts:runDocs:writeFileSync#1", disposition: "outside", why: "writes docs/registry.json in the repo (--repo), not an officina" },
  { key: "packages/cli/src/guard.ts:scriptText:readFileSync#1", disposition: "outside", why: "reads a shell script a Bash command runs (any path the session names), a regular file of at most 256 KiB, to judge its text; read only, never written" },
  { key: "packages/cli/src/guard.ts:ownLiveWork:readFileSync#1", disposition: "outside", why: "reads the stopping subagent's transcript at the hook input's agent_transcript_path, a Claude Code file outside every officina; read only, never written" },
  { key: "packages/cli/src/guard.ts:callerLiveRuns:readFileSync#1", disposition: "outside", why: "W-494: reads the calling subagent's own transcript, at the path the PreToolUse input's transcript_path and agent_id name, a Claude Code file outside every officina; read only, never written" },
  { key: "packages/cli/src/guard.ts:guardRefusal:readFileSync#1", disposition: "outside", why: "W-494: reads the stopping subagent's transcript at the SubagentStop input's agent_transcript_path to see whether its last tool call hands back, a Claude Code file outside every officina; read only, never written" },
  { key: "packages/cli/src/hand-merge.ts:recordSeries:openSync#1", disposition: "guarded", why: "W-787: creates the series certificate's gate log in ci/, which ensureRealDirectory proves a real directory of the officina first; every destination is proven absent before any write, O_EXCL never opens an existing log (so never truncates one) and O_NOFOLLOW refuses a symlink planted at the log's name" },
  { key: "packages/cli/src/hand-merge.ts:recordSeries:writeFileSync#1", disposition: "guarded", why: "W-787: writes only to the descriptor opened with O_EXCL and O_NOFOLLOW just before in ci/, never to a path" },
  { key: "packages/cli/src/hooks.ts:countLogLines:readFileSync#1", disposition: "outside", why: "reads .bisellium/events.jsonl, the runtime event log beside the officina" },
  { key: "packages/cli/src/hooks.ts:handleCompact:appendFileSync#1", disposition: "contained", why: "timeline/<sella>.jsonl in a real timeline/ checked by ensureRealDirectory before the append" },
  { key: "packages/cli/src/init.ts:initStudio:mkdirSync#1", disposition: "listed", why: "init creates the officina tree from nothing and writes only fixed names; follow-on: refuse a symlinked root component before the first write" },
  { key: "packages/cli/src/init.ts:initStudio:mkdirSync#2", disposition: "listed", why: "init creates the officina tree from nothing and writes only fixed names; follow-on: refuse a symlinked root component before the first write" },
  { key: "packages/cli/src/init.ts:initStudio:writeFileSync#1", disposition: "listed", why: "init creates the officina tree from nothing and writes only fixed names; follow-on: refuse a symlinked root component before the first write" },
  { key: "packages/cli/src/init.ts:initStudio:writeFileSync#2", disposition: "listed", why: "init creates the officina tree from nothing and writes only fixed names; follow-on: refuse a symlinked root component before the first write" },
  { key: "packages/cli/src/init.ts:initStudio:writeFileSync#3", disposition: "listed", why: "init creates the officina tree from nothing and writes only fixed names; follow-on: refuse a symlinked root component before the first write" },
  { key: "packages/cli/src/init.ts:initStudio:writeFileSync#4", disposition: "listed", why: "init creates the officina tree from nothing and writes only fixed names; follow-on: refuse a symlinked root component before the first write" },
  { key: "packages/cli/src/init.ts:initStudio:writeFileSync#5", disposition: "listed", why: "init creates the officina tree from nothing and writes only fixed names; follow-on: refuse a symlinked root component before the first write" },
  { key: "packages/cli/src/init.ts:initStudio:writeFileSync#6", disposition: "listed", why: "init creates the officina tree from nothing and writes only fixed names; follow-on: refuse a symlinked root component before the first write" },
  { key: "packages/cli/src/instructions.ts:readManifestLoosely:readFileSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (bisellium.yml); no id or flag builds the path" },
  { key: "packages/cli/src/instructions.ts:renderInstructions:readFileSync#1", disposition: "outside", why: "reads the instructions template shipped in the package" },
  { key: "packages/cli/src/instructions.ts:runInstructions:writeFileSync#1", disposition: "outside", why: "writes CLAUDE.md, AGENTS.md and GLOSSARY.md at the repo root (--repo), not an officina" },
  { key: "packages/cli/src/instructions.ts:runInstructions:writeFileSync#2", disposition: "outside", why: "writes CLAUDE.md, AGENTS.md and GLOSSARY.md at the repo root (--repo), not an officina" },
  { key: "packages/cli/src/instructions.ts:runInstructions:writeFileSync#3", disposition: "outside", why: "writes CLAUDE.md, AGENTS.md and GLOSSARY.md at the repo root (--repo), not an officina" },
  { key: "packages/cli/src/integrate.ts:requestSync:writeFileSync#1", disposition: "contained", why: "W-369: writes the sync request file <common>/bisellium/sync under the Git common directory (W-423: through the shared containment helper, so a symlinked level below the common directory refuses)" },
  { key: "packages/cli/src/integrate.ts:writeBinding:writeFileSync#1", disposition: "contained", why: "writes the merge-queue binding file <common>/bisellium/queue/<branch> under the Git common directory (W-423: through the shared containment helper, so a symlinked level below the common directory refuses)" },
  { key: "packages/cli/src/integrate.ts:unbind:unlinkSync#1", disposition: "contained", why: "removes the merge-queue binding after a direct-mode push, its directory proved real again by requireRealDirectory, under the Git common directory (W-423: through the shared containment helper, so a symlinked level below the common directory refuses)" },
  { key: "packages/cli/src/integrate.ts:keepCertifyLog:openSync#1", disposition: "guarded", why: "W-697: keeps a failed queue run's certify.log at <repo>/.bisellium/certify/<opus>-queue-<run>/: the directory is proved real by ensureRealDirectory and O_NOFOLLOW refuses a symlink planted at the log's name, a non-regular leaf refused by fstat" },
  { key: "packages/cli/src/integrate.ts:keepCertifyLog:writeFileSync#1", disposition: "contained", why: "W-697: writes the kept certify.log through the descriptor keepCertifyLog opened with O_NOFOLLOW in a real directory (ensureRealDirectory)" },
  { key: "packages/cli/src/integrate.ts:keepCertifyLog:rmSync#1", disposition: "outside", why: "W-697: removes the mkdtemp directory under OS temp it downloaded the certify artifact into" },
  { key: "packages/cli/src/integrate.ts:clearLeftover:rmdirSync#1", disposition: "contained", why: "W-227: removes an empty, unregistered <repo>/.worktrees/<id> with one non-recursive rmdir, after existingRealDirectory proves .worktrees and <id> real directories directly below the real repository (no symlinked level) and readdir finds it empty" },
  { key: "packages/cli/src/ladder-read.ts:withoutGitWrites:rmSync#1", disposition: "outside", why: "removes the mkdtemp scratch object directory this read made under the OS tmp dir" },
  { key: "packages/cli/src/land.ts:buildTree:rmSync#1", disposition: "outside", why: "W-509: removes the mkdtemp temporary index directory this call made under the OS tmp dir" },
  { key: "packages/cli/src/land.ts:checkCommit:rmSync#1", disposition: "outside", why: "W-509: removes the mkdtemp throwaway check worktree directory this call made under the OS tmp dir" },
  { key: "packages/cli/src/launch.ts:stat:readFileSync#1", disposition: "outside", why: "W-543: reads /proc/<pid>/stat, comm or cmdline of a process on this host, never an officina path" },
  { key: "packages/cli/src/launch.ts:agentProcesses:readFileSync#1", disposition: "outside", why: "W-543: reads /proc/<pid>/stat, comm or cmdline of a process on this host, never an officina path" },
  { key: "packages/cli/src/launch.ts:agentProcesses:readFileSync#2", disposition: "outside", why: "W-543: reads /proc/<pid>/stat, comm or cmdline of a process on this host, never an officina path" },
  { key: "packages/cli/src/launch.ts:readStarts:readFileSync#1", disposition: "outside", why: "W-543: reads the launch's patron-owned config or prompt in the Patron's clone, or its own lock, starts or last result under ${XDG_STATE_HOME:-~/.local/state}/bisellium/launch/; never an officina path" },
  { key: "packages/cli/src/launch.ts:runLaunch:readFileSync#1", disposition: "outside", why: "W-543: reads the launch's patron-owned config or prompt in the Patron's clone, or its own lock, starts or last result under ${XDG_STATE_HOME:-~/.local/state}/bisellium/launch/; never an officina path" },
  { key: "packages/cli/src/launch.ts:runLaunch:readFileSync#2", disposition: "outside", why: "W-543: reads the launch's patron-owned config or prompt in the Patron's clone, or its own lock, starts or last result under ${XDG_STATE_HOME:-~/.local/state}/bisellium/launch/; never an officina path" },
  { key: "packages/cli/src/launch.ts:runLaunch:readFileSync#3", disposition: "outside", why: "W-543: reads the launch's patron-owned config or prompt in the Patron's clone, or its own lock, starts or last result under ${XDG_STATE_HOME:-~/.local/state}/bisellium/launch/; never an officina path" },
  { key: "packages/cli/src/launch.ts:runLaunch:readFileSync#4", disposition: "outside", why: "W-543: reads the launch's patron-owned config or prompt in the Patron's clone, or its own lock, starts or last result under ${XDG_STATE_HOME:-~/.local/state}/bisellium/launch/; never an officina path" },
  { key: "packages/cli/src/launch.ts:runLaunch:mkdirSync#1", disposition: "outside", why: "W-543: writes only the launch's own state (lock.json, starts.jsonl, session.json) under ${XDG_STATE_HOME:-~/.local/state}/bisellium/launch/, which it refuses inside an agent-writable folder; never an officina path (WRITE_LIMITS LAUNCH)" },
  { key: "packages/cli/src/launch.ts:runLaunch:writeFileSync#1", disposition: "outside", why: "W-543: writes only the launch's own state (lock.json, starts.jsonl, session.json) under ${XDG_STATE_HOME:-~/.local/state}/bisellium/launch/, which it refuses inside an agent-writable folder; never an officina path (WRITE_LIMITS LAUNCH)" },
  { key: "packages/cli/src/launch.ts:runLaunch:appendFileSync#1", disposition: "outside", why: "W-543: writes only the launch's own state (lock.json, starts.jsonl, session.json) under ${XDG_STATE_HOME:-~/.local/state}/bisellium/launch/, which it refuses inside an agent-writable folder; never an officina path (WRITE_LIMITS LAUNCH)" },
  { key: "packages/cli/src/launch.ts:runLaunch:writeFileSync#2", disposition: "outside", why: "W-543: writes only the launch's own state (lock.json, starts.jsonl, session.json) under ${XDG_STATE_HOME:-~/.local/state}/bisellium/launch/, which it refuses inside an agent-writable folder; never an officina path (WRITE_LIMITS LAUNCH)" },
  { key: "packages/cli/src/launch.ts:runLaunch:rmSync#1", disposition: "outside", why: "W-543: writes only the launch's own state (lock.json, starts.jsonl, session.json) under ${XDG_STATE_HOME:-~/.local/state}/bisellium/launch/, which it refuses inside an agent-writable folder; never an officina path (WRITE_LIMITS LAUNCH)" },
  { key: "packages/cli/src/new.ts:waitAtIdsTestBarrier:writeFileSync#1", disposition: "outside", why: "test barrier file in a directory named by a test-only environment variable" },
  { key: "packages/cli/src/new.ts:newItem:readFileSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (bisellium.yml)" },
  { key: "packages/cli/src/new.ts:runNew:readFileSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (bisellium.yml)" },
  { key: "packages/cli/src/new.ts:runNew:writeFileSync#1", disposition: "contained", why: "briefs/<id>.md in a real briefs/ checked by ensureRealDirectory; the id comes from createNextRecord" },
  { key: "packages/cli/src/new.ts:runNew:unlinkSync#1", disposition: "contained", why: "removes the opus record createNextRecord just made in the same call" },
  { key: "packages/cli/src/next.ts:readProc:readFileSync#1", disposition: "outside", why: "reads /proc/<pid>/stat" },
  { key: "packages/cli/src/next.ts:readOutput:openSync#1", disposition: "outside", why: "reads the step output file under .bisellium/, opened with O_NOFOLLOW after an lstat of every parent" },
  { key: "packages/cli/src/next.ts:installMarker:mkdirSync#1", disposition: "outside", why: "writes the step marker under .bisellium/, exclusive create" },
  { key: "packages/cli/src/next.ts:installMarker:unlinkSync#1", disposition: "outside", why: "writes the step marker under .bisellium/, exclusive create" },
  { key: "packages/cli/src/next.ts:installMarker:writeFileSync#1", disposition: "outside", why: "writes the step marker under .bisellium/, exclusive create" },
  { key: "packages/cli/src/next.ts:reviewSteps:rmSync#1", disposition: "outside", why: "writes the review packet under <repo>/.bisellium/reviews/<id>/, whose containment packetBase proves first; never an officina" },
  { key: "packages/cli/src/next.ts:reviewSteps:mkdirSync#1", disposition: "outside", why: "writes the review packet under <repo>/.bisellium/reviews/<id>/, whose containment packetBase proves first; never an officina" },
  { key: "packages/cli/src/next.ts:reviewSteps:writeFileSync#1", disposition: "outside", why: "writes the review packet under <repo>/.bisellium/reviews/<id>/, whose containment packetBase proves first; never an officina" },
  { key: "packages/cli/src/next.ts:reviewSteps:writeFileSync#2", disposition: "outside", why: "writes the review packet under <repo>/.bisellium/reviews/<id>/, whose containment packetBase proves first; never an officina" },
  { key: "packages/cli/src/next.ts:reviewSteps:writeFileSync#3", disposition: "outside", why: "W-571: writes failed-to-run.json in the review packet under <repo>/.bisellium/reviews/<id>/, whose containment packetBase proves first; never an officina" },
  { key: "packages/cli/src/next.ts:fixCheckSteps:rmSync#1", disposition: "outside", why: "writes the fix-check packet under <repo>/.bisellium/reviews/<id>/, whose containment packetBase proves first; never an officina" },
  { key: "packages/cli/src/next.ts:fixCheckSteps:mkdirSync#1", disposition: "outside", why: "writes the fix-check packet under <repo>/.bisellium/reviews/<id>/, whose containment packetBase proves first; never an officina" },
  { key: "packages/cli/src/next.ts:fixCheckSteps:writeFileSync#1", disposition: "outside", why: "writes the fix-check packet under <repo>/.bisellium/reviews/<id>/, whose containment packetBase proves first; never an officina" },
  { key: "packages/cli/src/next.ts:fixCheckSteps:writeFileSync#2", disposition: "outside", why: "writes the fix-check packet under <repo>/.bisellium/reviews/<id>/, whose containment packetBase proves first; never an officina" },
  { key: "packages/cli/src/next.ts:fixCheckSteps:writeFileSync#3", disposition: "outside", why: "writes the fix-check packet under <repo>/.bisellium/reviews/<id>/, whose containment packetBase proves first; never an officina" },
  { key: "packages/cli/src/next.ts:fixCheckSteps:writeFileSync#4", disposition: "outside", why: "W-571: writes failed-to-run.json in the fix-check packet under <repo>/.bisellium/reviews/<id>/, whose containment packetBase proves first; never an officina" },
  { key: "packages/cli/src/next.ts:checkpointHold:openSync#1", disposition: "guarded", why: "W-495: opens the repo's history page docs/design/dossier/progress-body.html, a fixed path outside every officina, after existingRealDirectory proves docs/design/dossier real; O_NOFOLLOW refuses a symlink planted at the page's name" },
  { key: "packages/cli/src/next.ts:checkpointHold:writeFileSync#1", disposition: "guarded", why: "W-495: writes only to the descriptor opened with O_NOFOLLOW just before, never to a path" },
  { key: "packages/cli/src/next.ts:recordCertify:openSync#1", disposition: "guarded", why: "creates certify's gate log in ci/, which ensureRealDirectory proves a real directory of the officina first; O_NOFOLLOW refuses a symlink planted at the log's name" },
  { key: "packages/cli/src/next.ts:recordCertify:writeFileSync#1", disposition: "guarded", why: "writes only to the descriptor opened with O_NOFOLLOW just before in ci/, never to a path" },
  { key: "packages/cli/src/next.ts:artifactCertificate:rmSync#1", disposition: "outside", why: "removes the downloaded certify artifact under <repo>/.bisellium/certify/; never an officina" },
  { key: "packages/cli/src/next.ts:once:readFileSync#1", disposition: "outside", why: "reads, appends to and removes the step marker and its output under .bisellium/" },
  { key: "packages/cli/src/next.ts:log:appendFileSync#1", disposition: "outside", why: "appends to the step output file under .bisellium/" },
  { key: "packages/cli/src/next.ts:once:readFileSync#2", disposition: "outside", why: "reads, appends to and removes the step marker and its output under .bisellium/" },
  { key: "packages/cli/src/next.ts:once:unlinkSync#1", disposition: "outside", why: "reads, appends to and removes the step marker and its output under .bisellium/" },
  { key: "packages/cli/src/prototype-replay.ts:writeAttempt:writeFileSync#1", disposition: "outside", why: "writes the replay's attempt marker under <repo>/.bisellium/prototype-replay/, whose real directories ensureRealDirectory proves first, exclusive create; never an officina" },
  { key: "packages/cli/src/prune.ts:pruneCiLogs:unlinkSync#1", disposition: "contained", why: "the log was just read through readContainedRegularFile, which refuses a symlink and an escape; its absolute path is what is unlinked" },
  { key: "packages/cli/src/prune.ts:saveWorktreeDiff:writeFileSync#1", disposition: "outside", why: "W-489: writes a removed worktree's patch under <repo>/.bisellium/worktree-diffs/, whose real directories ensureRealDirectory proves first, exclusive create; never an officina" },
  { key: "packages/cli/src/queue-release.ts:write:writeFileSync#1", disposition: "contained", why: "W-806: the temporary file .queue.yml.<pid>.tmp (exclusive create) in the officina, which requireRealDirectory proves a real directory just before" },
  { key: "packages/cli/src/queue-release.ts:write:renameSync#1", disposition: "contained", why: "W-806: renames the temporary file onto queue.yml, a fixed name readContainedRegularFile has just read as a regular file, in the same real directory" },
  { key: "packages/cli/src/retro.ts:draftRetro:writeFileSync#1", disposition: "contained", why: "acta/<date>-retro-<n>.md in a real acta/ checked by ensureRealDirectory before the write" },
  { key: "packages/cli/src/retro.ts:readRetroSetting:readFileSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (bisellium.yml)" },
  { key: "packages/cli/src/retro.ts:claim:openSync#1", disposition: "contained", why: "a write-capable probe open of opera/<fix>.md or .bisellium/events.jsonl, after requireRealDirectory on its parent; O_NOFOLLOW refuses a symlinked last component, and the bytes go through editOpusFrontMatter and emitEvent" },
  { key: "packages/cli/src/retro.ts:draftOpusRetro:writeFileSync#1", disposition: "contained", why: "acta/<date>-retro-<id>.md in a real acta/ checked by ensureRealDirectory, exclusive create" },
  { key: "packages/cli/src/retro.ts:runDailyRetro:openSync#1", disposition: "contained", why: "W-459: appends to acta/improvements.md, a fixed name the contained reader has just read as a regular file, in an acta/ requireRealDirectory proves real; O_APPEND | O_NOFOLLOW" },
  { key: "packages/cli/src/retro.ts:runRetro:readFileSync#1", disposition: "outside", why: "reads the user-named --from file" },
  { key: "packages/cli/src/retro.ts:runRetro:readFileSync#2", disposition: "outside", why: "reads the user-named --from file" },
  { key: "packages/cli/src/review-notice.ts:writeNotice:writeFileSync#1", disposition: "contained", why: "W-418: writes the temporary file of a review notice <common>/bisellium/notice/<pr> in a directory ensureRealDirectory makes or proves, under the Git common directory (W-423: through the shared containment helper, so a symlinked level below the common directory refuses)" },
  { key: "packages/cli/src/review-notice.ts:writeNotice:renameSync#1", disposition: "contained", why: "W-418: renames the temporary file onto a review notice <common>/bisellium/notice/<pr>, a PR number checked against PR_NUMBER, in the same real directory, under the Git common directory (W-423: through the shared containment helper, so a symlinked level below the common directory refuses)" },
  { key: "packages/cli/src/review-notice.ts:takeNotices:readFileSync#1", disposition: "outside", why: "W-418: the guard reads a review notice, a regular file of at most 4 KiB named by a PR number, under the Git common directory (<common>/bisellium/notice), never an officina" },
  { key: "packages/cli/src/review-notice.ts:takeNotices:unlinkSync#1", disposition: "contained", why: "W-418: the guard removes a review notice <common>/bisellium/notice/<pr> it handed over, in a directory existingRealDirectory proves real, under the Git common directory (W-423: through the shared containment helper, so a symlinked level below the common directory refuses)" },
  { key: "packages/cli/src/review-snapshot.ts:writeReviewSnapshot:writeFileSync#1", disposition: "contained", why: "W-702: writes the temporary file .<pr>.<pid> (flag wx, never through an existing entry) of a review snapshot <common>/bisellium/review-requests/<pr>.json, in a directory ensureRealDirectory makes or proves, under the Git common directory; the PR number is checked against PR_NUMBER" },
  { key: "packages/cli/src/review-snapshot.ts:writeReviewSnapshot:renameSync#1", disposition: "contained", why: "W-702: renames that temporary file onto <common>/bisellium/review-requests/<pr>.json in the same real directory (a rename replaces an entry, never follows it)" },
  { key: "packages/cli/src/review-snapshot.ts:writeReviewSnapshot:unlinkSync#1", disposition: "contained", why: "W-702: removes its own temporary file .<pr>.<pid> after a failed write or rename, in that real directory" },
  { key: "packages/cli/src/review-snapshot.ts:dropReviewSnapshot:unlinkSync#1", disposition: "contained", why: "W-702 retention: removes <common>/bisellium/review-requests/<pr>.json, in a directory existingRealDirectory proves real; the entry is unlinked, never followed" },
  { key: "packages/cli/src/rules/design.ts:checkDesign:readFileSync#1", disposition: "outside", why: "reads docs/design/DIRECTION.md in the repo (opts.repo)" },
  { key: "packages/cli/src/rules/docs.ts:checkDossierShrink:readFileSync#1", disposition: "outside", why: "reads the dossier under docs/ in the repo" },
  { key: "packages/cli/src/rules/instructions.ts:checkInstructions:readFileSync#1", disposition: "outside", why: "reads the generated CLAUDE.md, AGENTS.md and GLOSSARY.md at the repo root" },
  { key: "packages/cli/src/rules/milestones.ts:readDeclared:readFileSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (milestones.yml)" },
  { key: "packages/cli/src/rules/tests.ts:fileSet:readFileSync#1", disposition: "outside", why: "reads package.json and source files in the repo" },
  { key: "packages/cli/src/rules/tests.ts:scanTests:readFileSync#1", disposition: "outside", why: "reads test files in the repo" },
  { key: "packages/cli/src/rules/tests.ts:readCandidate:readFileSync#1", disposition: "outside", why: "reads a candidate test file and package.json in the repo (W-178)" },
  { key: "packages/cli/src/test.ts:<module>:readFileSync#1", disposition: "outside", why: "acceptance run: reads the fixtures under examples/ in the repo" },
  { key: "packages/cli/src/tick.ts:writeHealthFile:writeFileSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (health.json)" },
  { key: "packages/cli/src/tick.ts:writeTickReceipt:writeFileSync#1", disposition: "contained", why: "receipts/tick/<session>.json in a real receipts/tick/ checked by ensureRealDirectory" },
  { key: "packages/cli/src/tick.ts:writeDailyActum:mkdirSync#1", disposition: "contained", why: "acta/<date>-<sella>-daily.md in a real acta/ checked by ensureRealDirectory before the turn is spent" },
  { key: "packages/cli/src/tick.ts:writeDailyActum:writeFileSync#1", disposition: "contained", why: "acta/<date>-<sella>-daily.md in a real acta/ checked by ensureRealDirectory before the turn is spent" },
  { key: "packages/cli/src/usage-reading.ts:appendReading:openSync#1", disposition: "contained", why: "W-430: opens <home>/.bisellium-evidence/usage/readings.jsonl O_APPEND|O_NOFOLLOW (a symlinked final file is refused at the open), in a real usage/ folder checked by ensureRealDirectory, and appends through the fd after an fstat regular-file check; outside every officina and Git directory" },
  { key: "packages/commands/src/builder-run.ts:gitWriteProbe:openSync#1", disposition: "outside", why: "creates and removes .git/index.lock to probe git writability" },
  { key: "packages/commands/src/builder-run.ts:gitWriteProbe:unlinkSync#1", disposition: "outside", why: "creates and removes .git/index.lock to probe git writability" },
  { key: "packages/commands/src/builder-run.ts:acquireProducerLease:mkdirSync#1", disposition: "outside", why: "the producer lease under .bisellium/leases/" },
  { key: "packages/commands/src/builder-run.ts:acquireProducerLease:mkdirSync#2", disposition: "outside", why: "the producer lease under .bisellium/leases/" },
  { key: "packages/commands/src/builder-run.ts:acquireProducerLease:writeFileSync#1", disposition: "outside", why: "the producer lease under .bisellium/leases/" },
  { key: "packages/commands/src/builder-run.ts:acquireProducerLease:rmSync#1", disposition: "outside", why: "the producer lease under .bisellium/leases/" },
  { key: "packages/commands/src/builder-run.ts:readOptional:readFileSync#1", disposition: "outside", why: "reads the lease pid file under .bisellium/leases/" },
  { key: "packages/commands/src/builder-run.ts:cleanupAbandonedRuntime:readFileSync#1", disposition: "outside", why: "reads the host result file and removes a runner-made directory directly under OS temp" },
  { key: "packages/commands/src/builder-run.ts:cleanupAbandonedRuntime:rmSync#1", disposition: "outside", why: "reads the host result file and removes a runner-made directory directly under OS temp" },
  { key: "packages/commands/src/builder-run.ts:runBuilderCommand:readFileSync#1", disposition: "outside", why: "reads the host result file and removes the result directory and lease under OS temp and .bisellium/" },
  { key: "packages/commands/src/builder-run.ts:runBuilderCommand:rmSync#1", disposition: "outside", why: "reads the host result file and removes the result directory and lease under OS temp and .bisellium/" },
  { key: "packages/commands/src/builder-run.ts:runBuilderCommand:rmSync#2", disposition: "outside", why: "reads the host result file and removes the result directory and lease under OS temp and .bisellium/" },
  { key: "packages/commands/src/ci.ts:testCommand:readFileSync#1", disposition: "outside", why: "reads the checkout's own package.json, a fixed repo file, never an officina" },
  { key: "packages/commands/src/ci.ts:defaultInstallDeps:rmSync#1", disposition: "outside", why: "removes a cache directory the run made under OS temp" },
  { key: "packages/commands/src/class-census.ts:regular:readFileSync#1", disposition: "outside", why: "W-563: reads a census script or output the brief names by absolute or ~/ path, a host evidence file outside any officina, after statSync proves it a regular file under the cap" },
  { key: "packages/commands/src/codex-run.ts:sessionRan:readFileSync#1", disposition: "outside", why: "W-571: reads one Codex rollout under Codex's own home (CODEX_HOME or ~/.codex), lstat-checked a regular file, matched by name to a session id; never an officina file" },
  { key: "packages/commands/src/delegate.ts:runDelegate:readFileSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (bisellium.yml), read and rewritten; no id or flag builds the path" },
  { key: "packages/commands/src/delegate.ts:runDelegate:writeFileSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (bisellium.yml), read and rewritten; no id or flag builds the path" },
  { key: "packages/commands/src/delegate.ts:runDelegate:writeFileSync#2", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (bisellium.yml), read and rewritten; no id or flag builds the path" },
  { key: "packages/commands/src/frontmatter.ts:editOpusFrontMatter:writeFileSync#1", disposition: "contained", why: "the record was just read through readContainedRegularFile; requireRealDirectory checks its directory before the write" },
  { key: "packages/commands/src/ids.ts:ensureRealDirectory:mkdirSync#1", disposition: "helper", why: "the containment helper's own mkdir, one level at a time, each level checked by requireRealDirectory" },
  { key: "packages/commands/src/ids.ts:createNextRecord:mkdirSync#1", disposition: "helper", why: "the shared allocator: requireRealDirectory before the exclusive create" },
  { key: "packages/commands/src/ids.ts:createNextRecord:writeFileSync#1", disposition: "helper", why: "the shared allocator: requireRealDirectory before the exclusive create" },
  { key: "packages/commands/src/lifecycle.ts:runRed:writeFileSync#1", disposition: "contained", why: "ci/reds/<opus>/<nn>.log in a real directory chain checked by ensureRealDirectory; nothing is created below a symlink" },
  { key: "packages/commands/src/lifecycle.ts:runConclude:readFileSync#1", disposition: "outside", why: "reads the user-named --from report, lstat-checked regular; its bytes are copied, never parsed" },
  { key: "packages/commands/src/lifecycle.ts:runConclude:writeFileSync#1", disposition: "contained", why: "acta/<date>-report-<opus>.md in a real directory checked by ensureRealDirectory, opened wx so no symlink or file there is followed" },
  { key: "packages/commands/src/lifecycle.ts:declaredMilestoneIds:readFileSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (milestones.yml)" },
  { key: "packages/commands/src/light-gates.ts:runLightGates:writeFileSync#1", disposition: "contained", why: "W-610: ci/<opus>-light-<8 hex>.log in a real directory chain checked by ensureRealDirectory; the opus id is validated by runNext (ID_RE), the hex is the source tree hash" },
  { key: "packages/commands/src/opus-model.ts:readContainedRegularFile:openSync#1", disposition: "helper", why: "the contained reader's own open and read" },
  { key: "packages/commands/src/opus-model.ts:readContainedRegularFile:readFileSync#1", disposition: "helper", why: "the contained reader's own open and read" },
  { key: "packages/commands/src/patron-receipt.ts:takeAnswerLock:writeFileSync#1", disposition: "outside", why: "W-666 r5: the answer lock, an exclusive create (flag wx) at the fixed name .answer.lock in the officina's root, which already exists, holding the owner's pid" },
  { key: "packages/commands/src/patron-receipt.ts:release:unlinkSync#1", disposition: "outside", why: "W-666 r5: removes that answer lock when the answer ends, at the same fixed path" },
  { key: "packages/commands/src/pause.ts:readPauseState:readFileSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (PAUSED)" },
  { key: "packages/commands/src/pause.ts:runPause:mkdirSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (PAUSED)" },
  { key: "packages/commands/src/pause.ts:runPause:writeFileSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (PAUSED)" },
  { key: "packages/commands/src/pause.ts:runResume:rmSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (PAUSED)" },
  { key: "packages/commands/src/presign-gate.ts:treeOfSeries:rmSync#1", disposition: "outside", why: "W-563: the pre-sign gate's temporary index or reads-log directory, made by mkdtemp under OS temp and removed after; never an officina" },
  { key: "packages/commands/src/presign-gate.ts:gateLogProblems:readFileSync#1", disposition: "outside", why: "W-563: reads the gate log the signature cites by absolute or ~/ path, a host evidence file outside any officina, after statSync proves it a regular file under the cap" },
  { key: "packages/commands/src/presign-gate.ts:runGate:readFileSync#1", disposition: "outside", why: "W-563: the gate runner reads the series file its operator names (an evidence file), outside any officina" },
  { key: "packages/commands/src/presign-gate.ts:runGate:rmSync#1", disposition: "outside", why: "W-563: the pre-sign gate's temporary index or reads-log directory, made by mkdtemp under OS temp and removed after; never an officina" },
  { key: "packages/commands/src/presign-gate.ts:runGate:writeFileSync#1", disposition: "outside", why: "W-563: the gate runner writes its log at the path its operator names (an evidence folder); no verb runs it, never an officina" },
  { key: "packages/commands/src/probe.ts:probeBattery:writeFileSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (models.json) and its .tmp sibling, atomic rename" },
  { key: "packages/commands/src/probe.ts:probeBattery:renameSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (models.json) and its .tmp sibling, atomic rename" },
  { key: "packages/commands/src/probe.ts:readModelsRecord:readFileSync#1", disposition: "listed", why: "a fixed-name file at the officina root, not built from an id, a listed name or a flag (models.json)" },
  { key: "packages/commands/src/prototype-line.ts:loadSeries:readFileSync#1", disposition: "outside", why: "reads the architect's prototype series the signed brief names by absolute or ~/ path, a host evidence file outside any officina, after statSync proves it a regular file under the cap" },
  { key: "packages/commands/src/red-cell.ts:close:rmSync#1", disposition: "outside", why: "W-573: the red verb's empty-HOME cell, a directory it makes by mkdtemp under OS temp, with its home/ and tmp/, its removal attempted after the run; never an officina" },
  { key: "packages/commands/src/red-cell.ts:openCell:mkdirSync#1", disposition: "outside", why: "W-573: the red verb's empty-HOME cell, a directory it makes by mkdtemp under OS temp, with its home/ and tmp/, its removal attempted after the run; never an officina" },
  { key: "packages/commands/src/red-cell.ts:openCell:mkdirSync#2", disposition: "outside", why: "W-573: the red verb's empty-HOME cell, a directory it makes by mkdtemp under OS temp, with its home/ and tmp/, its removal attempted after the run; never an officina" },
  { key: "packages/commands/src/scratch.ts:link:symlinkSync#1", disposition: "outside", why: "W-474: links the copy's node_modules entries to the repository's, inside the scratch copy run --scratch made by mkdtemp under the caller's folder; never an officina" },
  { key: "packages/commands/src/scratch.ts:link:symlinkSync#2", disposition: "outside", why: "W-474: links the copy's node_modules entries to the repository's, inside the scratch copy run --scratch made by mkdtemp under the caller's folder; never an officina" },
  { key: "packages/commands/src/scratch.ts:linkModules:mkdirSync#1", disposition: "outside", why: "W-474: the copy's node_modules directory (and a scope folder in it), inside the scratch copy run --scratch made by mkdtemp under the caller's folder; never an officina" },
  { key: "packages/commands/src/scratch.ts:linkModules:mkdirSync#2", disposition: "outside", why: "W-474: the copy's node_modules directory (and a scope folder in it), inside the scratch copy run --scratch made by mkdtemp under the caller's folder; never an officina" },
  { key: "packages/commands/src/scratch.ts:remove:rmSync#1", disposition: "outside", why: "W-474: removes the scratch copy run --scratch made by mkdtemp under the caller's folder, and nothing else; never an officina" },
  { key: "packages/commands/src/talk.ts:writeSession:openSync#1", disposition: "contained", why: "sessions/<sella>.json in a real sessions/ made by ensureRealDirectory, opened with O_NOFOLLOW; talk refuses a symlinked sessions/ or session file before the turn is spent" },
  { key: "packages/commands/src/talk.ts:writeSession:writeFileSync#1", disposition: "contained", why: "sessions/<sella>.json in a real sessions/ made by ensureRealDirectory, opened with O_NOFOLLOW; talk refuses a symlinked sessions/ or session file before the turn is spent" },
  { key: "packages/commands/src/talk.ts:appendTimeline:appendFileSync#1", disposition: "contained", why: "timeline/<sella>.jsonl in a real timeline/ checked by ensureRealDirectory" },
  { key: "packages/commands/src/talk.ts:writeActum:writeFileSync#1", disposition: "contained", why: "acta/<date>-<slug>.md in a real acta/ checked by ensureRealDirectory" },
  { key: "packages/commands/src/ticket.ts:setPendingTicket:unlinkSync#1", disposition: "contained", why: "deletes a step ticket in the step-ticket store <common>/bisellium/tickets, a directory existingRealDirectory proves real, under the Git common directory (W-423: through the shared containment helper, so a symlinked level below the common directory refuses)" },
  { key: "packages/commands/src/ticket.ts:setPendingTicket:writeFileSync#1", disposition: "contained", why: "stages a step ticket in the step-ticket store <common>/bisellium/tickets, made or proved by ensureRealDirectory, under the Git common directory (W-423: through the shared containment helper, so a symlinked level below the common directory refuses)" },
  { key: "packages/commands/src/ticket.ts:setPendingTicket:renameSync#1", disposition: "contained", why: "renames the staged step ticket onto <opus>.json in the same real directory, under the Git common directory (W-423: through the shared containment helper, so a symlinked level below the common directory refuses)" },
  { key: "packages/commands/src/ticket.ts:claimTicket:renameSync#1", disposition: "contained", why: "claims a step ticket in the step-ticket store <common>/bisellium/tickets, its directory proved real by requireRealDirectory first, under the Git common directory (W-423: through the shared containment helper, so a symlinked level below the common directory refuses)" },
  { key: "packages/commands/src/ticket.ts:dropClaim:unlinkSync#1", disposition: "contained", why: "deletes a claimed step ticket in the step-ticket store <common>/bisellium/tickets, its directory proved real by requireRealDirectory first, under the Git common directory (W-423: through the shared containment helper, so a symlinked level below the common directory refuses)" },
  { key: "packages/commands/src/verdict.ts:promiseLedgerProblems:readFileSync#1", disposition: "outside", why: "reads the promise ledger an architect spec signature names (an absolute or ~/ path), never an officina file" },
  { key: "packages/commands/src/verdict.ts:evidenceText:readFileSync#1", disposition: "outside", why: "reads a kill's patch or output that a spec signature's ledger names (an absolute or ~/ path), never an officina file" },
  { key: "packages/commands/src/verdict.ts:runVerdict:readFileSync#1", disposition: "outside", why: "reads the user-named --from findings file" },
  { key: "packages/commands/src/verdict.ts:runVerdict:readFileSync#2", disposition: "outside", why: "reads the findings from stdin (fd 0)" },
  { key: "packages/commands/src/verdict.ts:runVerdict:writeFileSync#1", disposition: "contained", why: "ci/<opus>-<phase>-<round>.log in a real ci/ checked by ensureRealDirectory, exclusive create" },
  { key: "packages/commands/src/web-build.ts:webBuild:rmSync#1", disposition: "contained", why: "W-461: removes the ignored web bundle file apps/web/dist/index.html only after existingRealDirectory proved apps, web and dist real directories and lstat a regular file; a symlinked parent refuses as cleanup, nothing removed" },
  { key: "packages/commands/src/writes.ts:appendPatronTimeline:appendFileSync#1", disposition: "contained", why: "timeline/patron.jsonl in a real timeline/ checked by ensureRealDirectory" },
  { key: "packages/commands/src/writes.ts:runAnswer:writeFileSync#1", disposition: "contained", why: "acta/<date>-<slug>.md in a real acta/ checked by ensureRealDirectory before any write" },
  { key: "packages/commands/src/writes.ts:runAnswer:writeFileSync#2", disposition: "contained", why: "restores the petitio bytes just read through readContainedRegularFile; editOpusFrontMatter checked its directory" },
  { key: "packages/commands/src/writes.ts:runAnswer:unlinkSync#1", disposition: "contained", why: "removes the acta this call created in the real acta/ it checked" },
  { key: "packages/commands/src/writes.ts:answerReceipt:readFileSync#1", disposition: "outside", why: "W-666: the receipt file --receipt names, outside the officina: lstat as a regular file of at most RECEIPT_MAX_BYTES, read once, never written" },
  { key: "packages/commands/src/writes.ts:runGreenlight:writeFileSync#1", disposition: "contained", why: "restores the opus bytes just read through readContainedRegularFile; editOpusFrontMatter checked its directory" },
  { key: "packages/commands/src/writes.ts:runBudget:writeFileSync#1", disposition: "contained", why: "aerarium/<period>.yml in a real aerarium/ checked by ensureRealDirectory; the period is matched against YYYY-Www" },
  { key: "packages/commands/src/writes.ts:runBudget:writeFileSync#2", disposition: "contained", why: "restores the aerarium bytes read through readContainedRegularFile" },
  { key: "packages/commands/src/writes.ts:runBudget:unlinkSync#1", disposition: "contained", why: "removes the aerarium file this call created in the real aerarium/ it checked" },
  { key: "packages/core/src/index-db.ts:<module>:mkdirSync#1", disposition: "outside", why: "creates the .bisellium/ directory for the SQLite index" },
  { key: "packages/core/src/index-db.ts:openOrRecreate:rmSync#1", disposition: "outside", why: "removes a corrupt SQLite index file under .bisellium/" },
  { key: "packages/core/src/log.ts:appendEvents:mkdirSync#1", disposition: "listed", why: "the event log under .bisellium/, opened with O_NOFOLLOW; follow-on: move the real-parent check below core/shim, then contain this write" },
  { key: "packages/core/src/log.ts:appendEvents:openSync#1", disposition: "listed", why: "the event log under .bisellium/, opened with O_NOFOLLOW; follow-on: move the real-parent check below core/shim, then contain this write" },
  { key: "packages/core/src/log.ts:readLog:readFileSync#1", disposition: "listed", why: "the event log under .bisellium/; follow-on: move the real-parent check below core/shim, then contain this write" },
  { key: "packages/core/src/store.ts:loadPersistedSnapshots:readFileSync#1", disposition: "listed", why: "persisted snapshots under .bisellium/; follow-on: move the real-parent check below core/shim, then contain this write" },
  { key: "packages/core/src/store.ts:persistSnapshot:mkdirSync#1", disposition: "listed", why: "persisted snapshots under .bisellium/; follow-on: move the real-parent check below core/shim, then contain this write" },
  { key: "packages/core/src/store.ts:persistSnapshot:writeFileSync#1", disposition: "listed", why: "persisted snapshots under .bisellium/; follow-on: move the real-parent check below core/shim, then contain this write" },
  { key: "packages/pipeline/src/index.ts:run:mkdirSync#1", disposition: "guarded", why: "writes the gate logs into logDir; its only caller, runVerify, passes ci/ and refuses a symlinked ci/ before any state is written" },
  { key: "packages/pipeline/src/index.ts:run:writeFileSync#1", disposition: "guarded", why: "writes the gate logs into logDir; its only caller, runVerify, passes ci/ and refuses a symlinked ci/ before any state is written" },
  { key: "packages/shim/src/harness/claude-code.ts:start:writeFileSync#1", disposition: "outside", why: "writes a system-prompt file in a temp directory and removes it" },
  { key: "packages/shim/src/harness/claude-code.ts:start:rmSync#1", disposition: "outside", why: "writes a system-prompt file in a temp directory and removes it" },
  { key: "packages/shim/src/hooks/claude-code.ts:claudeCodeHooksBlock:readFileSync#1", disposition: "outside", why: "reads the hooks template shipped in the package" },
  { key: "packages/shim/src/hooks/receiptStatus.ts:readSellaReceipts:openSync#1", disposition: "listed", why: "reads receipts/<sella>/*.json, opened with O_NOFOLLOW; follow-on: move the real-parent check below core/shim, then contain this write" },
  { key: "packages/shim/src/hooks/receiptStatus.ts:readSellaReceipts:readFileSync#1", disposition: "listed", why: "reads receipts/<sella>/*.json, opened with O_NOFOLLOW; follow-on: move the real-parent check below core/shim, then contain this write" },
  { key: "packages/shim/src/receipts.ts:writeReceiptStart:mkdirSync#1", disposition: "listed", why: "receipts/<sella>/<session>.json; follow-on: move the real-parent check below core/shim, then contain this write" },
  { key: "packages/shim/src/receipts.ts:writeReceiptStart:writeFileSync#1", disposition: "listed", why: "receipts/<sella>/<session>.json; follow-on: move the real-parent check below core/shim, then contain this write" },
  { key: "packages/shim/src/receipts.ts:writeReceiptEnd:readFileSync#1", disposition: "listed", why: "receipts/<sella>/<session>.json; follow-on: move the real-parent check below core/shim, then contain this write" },
  { key: "packages/shim/src/receipts.ts:writeReceiptEnd:writeFileSync#1", disposition: "listed", why: "receipts/<sella>/<session>.json; follow-on: move the real-parent check below core/shim, then contain this write" },
  { key: "packages/shim/src/worktree.ts:acquire:mkdirSync#1", disposition: "outside", why: "creates the worktrees root under .bisellium/" },
  { key: "packages/shim/src/worktree.ts:reclaimWorktrees:rmSync#1", disposition: "outside", why: "removes a reclaimed worktree directory under .bisellium/worktrees/" },
  { key: "scripts/agent-settings-merge.mjs:<module>:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/agent-settings-merge.mjs:<module>:copyFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/agent-settings-merge.mjs:<module>:mkdirSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/agent-settings-merge.mjs:<module>:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/arch-graph.mjs:<module>:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/arch-graph.mjs:<module>:readFileSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/capture-gh-fixtures.mjs:save:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/capture-gh-fixtures.mjs:<module>:mkdirSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/capture-gh-fixtures.mjs:<module>:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/changelog.mjs:main:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/ci-certificate.mjs:readArtifact:readFileSync#1", disposition: "outside", why: "the merge queue's certificate job reads the certify artifact it downloaded on the runner; never an officina" },
  { key: "scripts/ci-scope.mjs:<module>:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/ci-scope.mjs:<module>:readFileSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/concise-stop.mjs:<module>:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/concise-stop.mjs:<module>:readFileSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/gemini.mjs:loadKey:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/gemini.mjs:parseArgs:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/gemini.mjs:<module>:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/git-broker.mjs:openCellChannel:openSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/git-broker.mjs:openCellChannel:openSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/git-cell-client.mjs:acquire:mkdirSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/git-cell-client.mjs:acquire:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/git-cell-client.mjs:acquire:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/git-cell-client.mjs:acquire:renameSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/git-cell-client.mjs:acquire:rmSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/git-cell-client.mjs:call:openSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/git-cell-client.mjs:call:openSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/git-cell-client.mjs:<module>:rmSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/installed-inventory.mjs:startFolders:readFileSync#1", disposition: "outside", why: "W-477: reads the checkout's root package.json (its workspaces) to start the installed-inventory walk, or a test's temp install; a repo file, never an officina; read only" },
  { key: "scripts/installed-inventory.mjs:visit:readFileSync#1", disposition: "outside", why: "W-477: reads each installed package's package.json under the checkout's node_modules, or a test's temp install, to find every minimatch; never an officina; read only" },
  { key: "scripts/milestones-seed.mjs:stateOf:readFileSync#1", disposition: "listed", why: "reads record files (opera, milestones, history) to build a report; follow-on: scripts that read records go through readContainedRegularFile" },
  { key: "scripts/milestones-seed.mjs:main:readFileSync#1", disposition: "listed", why: "reads record files (opera, milestones, history) to build a report; follow-on: scripts that read records go through readContainedRegularFile" },
  { key: "scripts/milestones-seed.mjs:main:writeFileSync#1", disposition: "listed", why: "reads record files (opera, milestones, history) to build a report; follow-on: scripts that read records go through readContainedRegularFile" },
  { key: "scripts/milestones-seed.mjs:main:readFileSync#2", disposition: "listed", why: "reads record files (opera, milestones, history) to build a report; follow-on: scripts that read records go through readContainedRegularFile" },
  { key: "scripts/no-vendor.mjs:preflightBisDir:mkdirSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/no-vendor.mjs:acquireLock:mkdirSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/no-vendor.mjs:acquireLock:openSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/no-vendor.mjs:acquireLock:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/no-vendor.mjs:acquireLock:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/no-vendor.mjs:releaseLock:unlinkSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/no-vendor.mjs:readLogLines:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/no-vendor.mjs:clearLog:mkdirSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/no-vendor.mjs:clearLog:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/no-vendor.mjs:scanBareVendorSpawns:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/no-vendor.mjs:scanTestFilesForVendorNames:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/no-vendor.mjs:scanTestSuppliedPaths:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/no-vendor.mjs:main:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/probe-builder-runtime.mjs:<module>:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/probe-builder-runtime.mjs:<module>:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/probe-builder-runtime.mjs:<module>:readFileSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/probe-builder-runtime.mjs:<module>:rmSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/review-packet.mjs:diffTexts:mkdirSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/review-packet.mjs:diffTexts:mkdirSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/review-packet.mjs:diffTexts:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/review-packet.mjs:diffTexts:writeFileSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/review-packet.mjs:diffTexts:rmSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/review-packet.mjs:buildPacket:readFileSync#1", disposition: "outside", why: "under --packets, which parsePacketArgs refuses at or under --studio" },
  { key: "scripts/review-packet.mjs:main:mkdirSync#1", disposition: "outside", why: "under --packets, which parsePacketArgs refuses at or under --studio" },
  { key: "scripts/review-packet.mjs:main:writeFileSync#1", disposition: "outside", why: "under --packets, which parsePacketArgs refuses at or under --studio" },
  { key: "scripts/review-packet.mjs:main:rmSync#1", disposition: "outside", why: "under --packets, which parsePacketArgs refuses at or under --studio" },
  { key: "scripts/run-builder-host.mjs:flush:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:flush:renameSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:rebaseWorkspaceLinks:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:rebaseWorkspaceLinks:mkdirSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:rebaseWorkspaceLinks:rmSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:rebaseWorkspaceLinks:symlinkSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:etcFor:mkdirSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:etcFor:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:etcFor:writeFileSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:removeScratch:rmSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:teardownAll:rmSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:teardownAll:rmSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:<module>:mkdirSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:<module>:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:<module>:writeFileSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:<module>:mkdirSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:<module>:mkdirSync#3", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:<module>:writeFileSync#3", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:<module>:rmSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:copyModules:cpSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:<module>:copyFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:<module>:symlinkSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:<module>:copyFileSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:<module>:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:<module>:readFileSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:<module>:rmSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:<module>:rmSync#3", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:<module>:readFileSync#3", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:identifyRebased:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:<module>:readFileSync#4", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:<module>:mkdirSync#4", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/run-builder-host.mjs:<module>:mkdirSync#5", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/safe-item-path-mutants.mjs:siteEdits:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/safe-item-path-mutants.mjs:contractEdit:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/safe-item-path-mutants.mjs:censusInsertHelperCallEdit:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/safe-item-path-mutants.mjs:censusInsertRawJoinEdit:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/safe-item-path-mutants.mjs:censusInsertInFunctionEdit:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/safe-item-path-mutants.mjs:censusReformatEdit:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/safe-item-path-mutants.mjs:<module>:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/safe-item-path-mutants.mjs:<module>:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/safe-item-path-mutants.mjs:<module>:writeFileSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/safe-item-path-mutants.mjs:<module>:readFileSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/served-e2e.mjs:<module>:rmSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/served-e2e.mjs:<module>:mkdirSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/served-e2e.mjs:<module>:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/served-e2e.mjs:<module>:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/split-adoption.mjs:main:readFileSync#1", disposition: "outside", why: "W-288: reads docs/ADOPTION.md in the repo, never an officina" },
  { key: "scripts/split-adoption.mjs:main:writeFileSync#1", disposition: "outside", why: "W-288: writes the seven docs/*.md files in the repo, never an officina" },
  { key: "scripts/status-page.mjs:readFrontMatter:readFileSync#1", disposition: "listed", why: "reads record files (opera, milestones, history) to build a report; follow-on: scripts that read records go through readContainedRegularFile" },
  { key: "scripts/status-page.mjs:readOfficina:readFileSync#1", disposition: "listed", why: "reads record files (opera, milestones, history) to build a report; follow-on: scripts that read records go through readContainedRegularFile" },
  { key: "scripts/status-page.mjs:readMilestones:readFileSync#1", disposition: "listed", why: "reads record files (opera, milestones, history) to build a report; follow-on: scripts that read records go through readContainedRegularFile" },
  { key: "scripts/status-page.mjs:readHistoryRows:readFileSync#1", disposition: "listed", why: "reads record files (opera, milestones, history) to build a report; follow-on: scripts that read records go through readContainedRegularFile" },
  { key: "scripts/status-page.mjs:main:readFileSync#1", disposition: "listed", why: "reads record files (opera, milestones, history) to build a report; follow-on: scripts that read records go through readContainedRegularFile" },
  { key: "scripts/status-page.mjs:main:writeFileSync#1", disposition: "listed", why: "reads record files (opera, milestones, history) to build a report; follow-on: scripts that read records go through readContainedRegularFile" },
  { key: "scripts/sweep-traditio-stage.mjs:readFrontMatter:readFileSync#1", disposition: "listed", why: "reads record files (opera, milestones, history) to build a report; follow-on: scripts that read records go through readContainedRegularFile" },
  { key: "scripts/test-reads.mjs:<module>:rmSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/usage-from-workflow.mjs:readJson:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/usage-from-workflow.mjs:main:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w030-usage-guard-mutation.mjs:mutate:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w030-usage-guard-mutation.mjs:mutate:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w030-usage-guard-mutation.mjs:revert:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w041-mutation-check.mjs:<module>:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w041-mutation-check.mjs:<module>:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w041-mutation-check.mjs:<module>:writeFileSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w041-mutation-check.mjs:<module>:readFileSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w044-mutation-check.mjs:<module>:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w044-mutation-check.mjs:<module>:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w044-mutation-check.mjs:<module>:writeFileSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w049-mutation-check.mjs:<module>:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w049-mutation-check.mjs:<module>:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w049-mutation-check.mjs:<module>:writeFileSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w057-behaviour7-mutation-check.mjs:<module>:copyFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w057-behaviour7-mutation-check.mjs:<module>:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w057-behaviour7-mutation-check.mjs:<module>:rmSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w057-behaviour7-mutation-check.mjs:<module>:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w057-behaviour7-mutation-check.mjs:<module>:writeFileSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w057-behaviour7-mutation-check.mjs:<module>:rmSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w079-mutation-check.mjs:<module>:copyFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w079-mutation-check.mjs:<module>:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w079-mutation-check.mjs:<module>:rmSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w079-mutation-check.mjs:<module>:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w079-mutation-check.mjs:<module>:copyFileSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w079-mutation-check.mjs:<module>:rmSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w079-mutation-check.mjs:<module>:readFileSync#2", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w084-citation-census.mjs:<module>:readFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w084-citation-census.mjs:<module>:writeFileSync#1", disposition: "outside", why: "dev tooling: reads and writes repo files and temp scratch, never an officina" },
  { key: "scripts/w704-patron-owned.mjs:<module>:readFileSync#1", disposition: "outside", why: "W-704: the kept rename script reads tracked repo files git grep lists, never an officina" },
  { key: "scripts/w704-patron-owned.mjs:<module>:writeFileSync#1", disposition: "outside", why: "W-704: the kept rename script writes tracked repo files git grep lists, never an officina" },
];

const filesCD = sourceFilesCD(repo);
check("source set C/D is non-empty", filesCD.length > 0, String(filesCD.length));
const scanCD_ = scanCD(repo, filesCD);
const w163Failures: string[] = [];
const checkW = (name: string, ok: boolean, detail = ""): void => {
  check(name, ok, detail);
  if (!ok) w163Failures.push(name);
};
const REMEDY_CD =
  "a raw date parse or raw file access changed — see studio/briefs/W-163.md; fix it through the approved helper, or pin it here with a disposition and a reason";

for (const [letter, scanned, pinned, what] of [
  ["C", scanCD_.c, PINNED_C, "raw date parse"],
  ["D", scanCD_.d, PINNED_D, "raw file access"],
] as const) {
  const keys = pinned.map((p) => p.key);
  const scanKeys = scanned.map((x) => x.key);
  checkW(`inventory ${letter}: pinned list length matches the scan's own count`, pinned.length === scanned.length, `pinned=${pinned.length} scan=${scanned.length}`);
  const { added, removed } = diffLists(scanKeys, keys);
  checkW(
    `inventory ${letter}: every ${what} is pinned, none missing`,
    added.length === 0 && removed.length === 0,
    added.length || removed.length ? `${REMEDY_CD} — added: ${JSON.stringify(added)} removed: ${JSON.stringify(removed)}` : "",
  );
  checkW(`inventory ${letter}: scan order matches the pinned order exactly`, JSON.stringify(scanKeys) === JSON.stringify(keys));
  checkW(`inventory ${letter}: pinned keys are unique`, new Set(keys).size === keys.length);
  checkW(`inventory ${letter}: every pinned disposition comes from the table`, pinned.every((p) => ["helper", "contained", "guarded", "outside", "listed"].includes(p.disposition)));
}
const allPins = [...PINNED_C, ...PINNED_D];
checkW(
  "every helper pin is inside an approved helper",
  allPins.filter((p) => p.disposition === "helper").every((p) => {
    const [rel, fn] = p.key.split(":");
    return APPROVED_HELPERS.has(`${rel}:${fn}`);
  }),
);
checkW(
  "every contained pin's function calls a containment helper",
  allPins.filter((p) => p.disposition === "contained").every((p) => {
    const [rel, fn] = p.key.split(":");
    return scanCD_.helperCallers.has(`${rel}:${fn}`);
  }),
);
checkW("every why is non-empty", allPins.every((p) => p.why.trim().length > 0));
// A whole fs module handed on is a form the scan cannot follow, so it fails closed. These are the reviewed exceptions: each
// must still be found (a stale one fails) and nothing else may be (a new one fails).
const PINNED_ESCAPES: { key: string; why: string }[] = [
  {
    key: "scripts/record-reads.mjs:<module>: the fs module is used where the scan cannot follow it",
    why: "dev tooling: the read-tracing preload (W-139) patches fs and fs.promises with logging wrappers that call the originals with the traced process's own paths; it opens no officina path itself",
  },
  {
    key: "scripts/record-reads.mjs:<module>: appendFileSync is used other than as a direct call",
    why: "dev tooling: the same preload keeps the original appendFileSync before it patches fs, so its own log lines never pass through a wrapper",
  },
];
{
  const pinnedEscapes = PINNED_ESCAPES.map((e) => e.key);
  const unexpected = scanCD_.outOfDomain.filter((o) => !pinnedEscapes.includes(o));
  const stale = pinnedEscapes.filter((k) => !scanCD_.outOfDomain.includes(k));
  checkW("no out-of-domain fs binding", unexpected.length === 0 && stale.length === 0, JSON.stringify({ unexpected, stale }));
  checkW("every pinned escape has a why", PINNED_ESCAPES.every((e) => e.why.trim().length > 0));
}

// One node:test row so `--test-name-pattern=W-163-b6` yields an assertion-level TAP line.
test("W-163-b6 behaviour 6: the census lists every raw date parse and raw file access, and a new one fails the build", () => {
  assert.deepEqual(w163Failures, []);
});

// ---------------------------------------------------------------------------
// W-163 review round 1 — the scan's own mutants. Each fixture is a synthetic
// source file in a scratch tree, scanned once with the real scanCD; each row
// states what that form must do to the census: become a pinned-or-fail site,
// or fail the scan closed (out-of-domain). A form the scan does not see here
// is a hole in the build gate.
// ---------------------------------------------------------------------------
const FIXTURES: Record<string, string> = {
  // inventory D: member and binding forms of an fs module
  "d-computed-ns": `import * as fs from "node:fs";\nexport function f(p: string) { return fs["readFileSync"](p); }\n`,
  "d-computed-default": `import fs from "fs";\nexport function f(p: string) { fs["writeFileSync"](p, ""); }\n`,
  "d-default-specifier": `import { default as fs } from "node:fs";\nexport function f(p: string) { return fs.readFileSync(p); }\n`,
  "d-non-literal-member": `import * as fs from "node:fs";\nexport function f(name: string, p: string) { return (fs as any)[name](p); }\n`,
  // fail closed: a binding the scan cannot follow
  "o-escape-fs": `import * as fs from "node:fs";\ndeclare function use(x: unknown): void;\nuse(fs);\n`,
  "o-create-require-alias": `import { createRequire as cr } from "node:module";\nconst r = cr(import.meta.url);\nexport function f() { return r("node:fs"); }\n`,
  "o-create-require-namespace": `import * as m from "node:module";\nconst r = m.createRequire(import.meta.url);\nexport function f() { return r("node:fs"); }\n`,
  "o-create-require-literal-member": `import * as m from "node:module";\nconst r = m["createRequire"](import.meta.url);\nexport function f() { return r("node:fs"); }\n`,
  "o-create-require-computed": `import * as m from "node:module";\nexport function f(k: string) { return (m as any)[k](import.meta.url); }\n`,
  "o-dynamic-import": `export async function f(x: string) { return import(x); }\n`,
  "o-get-builtin-module": `export function f() { return process.getBuiltinModule("fs"); }\n`,
  // inventory C: member and binding forms of Date
  "c-computed-parse": `export function f(x: string) { return Date["parse"](x); }\n`,
  "c-non-literal-member": `export function f(k: string, x: string) { return (Date as any)[k](x); }\n`,
  "c-global-date": `export function f(x: string) { return globalThis.Date.parse(x) + Number(new globalThis["Date"](x)); }\n`,
  "o-escape-date": `declare function use(x: unknown): void;\nuse(Date);\n`,
  // direct calls: the form the census follows
  "direct": `import * as fs from "node:fs";\nimport { writeFile } from "node:fs/promises";\nexport async function f(p: string, x: string) { fs.readFileSync(p); await writeFile(p, ""); return [Date.parse(x), new Date(x)]; }\n`,
  // controls: ordinary uses that must stay out of the scan
  "ok-control": `import { readdirSync } from "node:fs";\nexport function f(p: string, a: unknown) { return [readdirSync(p), Date.now(), new Date(5), new Date("2026-01-01"), a instanceof Date, typeof Date, Date.UTC(2000, 0, 1)]; }\n`,
};

// W-163 review round 2: the census follows a direct call and nothing else. Any other use of an fs function or namespace,
// Date.parse or the Date constructor (aliased, destructured, stored, passed, returned, exported) fails by rule, so the
// scan never has to track an alias; only a reviewed PINNED_ESCAPES entry can excuse one.
const NO_ALIAS_FIXTURES: Record<string, string> = {
  // an extracted fs function
  "named-alias": `import { readFileSync } from "node:fs";\nconst r = readFileSync;\nexport function f(p: string) { return r(p); }\n`,
  "destructured-alias": `import * as fs from "node:fs";\nconst { readFileSync } = fs;\nexport function f(p: string) { return readFileSync(p, "utf8"); }\n`,
  "destructured-rename-promises": `import { promises } from "node:fs";\nconst { readFile: rd } = promises;\nexport async function f(p: string) { return rd(p); }\n`,
  "destructured-rest": `import * as fs from "node:fs";\nconst { ...all } = fs;\nexport function f(p: string) { return all.readFileSync(p); }\n`,
  "destructured-computed-key": `import * as fs from "node:fs";\nconst key = "read" + "FileSync";\nconst { [key]: rd } = fs as any;\nexport function f(p: string) { return rd(p); }\n`,
  "property-alias": `import fs from "node:fs";\nconst r = fs.readFileSync;\nexport function f(p: string) { return r(p); }\n`,
  "literal-computed-alias": `import fs from "node:fs";\nconst r = fs["readFileSync"];\nexport function f(p: string) { return r(p); }\n`,
  "assignment-alias": `import { readFileSync } from "node:fs";\nlet r: any;\nr = readFileSync;\nexport function f(p: string) { return r(p); }\n`,
  "assignment-destructure": `import * as fs from "node:fs";\nlet rd: any;\n({ readFileSync: rd } = fs);\nexport function f(p: string) { return rd(p); }\n`,
  "inline-exported-alias": `import { readFileSync } from "node:fs";\nexport const read = readFileSync;\n`,
  "inline-exported-property": `import fs from "node:fs";\nexport const read = fs.readFileSync;\n`,
  "export-specifier": `import { readFileSync } from "node:fs";\nexport { readFileSync };\n`,
  "export-specifier-renamed": `import { readFileSync } from "node:fs";\nexport { readFileSync as read };\n`,
  "reexport-named": `export { readFileSync } from "node:fs";\n`,
  "reexport-star": `export * from "node:fs";\n`,
  "reexport-namespace": `export * as fs from "node:fs";\n`,
  "passed-as-argument": `import { readFileSync } from "node:fs";\ndeclare function use(x: unknown): void;\nuse(readFileSync);\n`,
  "returned": `import { readFileSync } from "node:fs";\nexport function f() { return readFileSync; }\n`,
  "stored-on-property": `import { readFileSync } from "node:fs";\nexport const o = { read: readFileSync };\n`,
  "stored-shorthand": `import { readFileSync } from "node:fs";\nexport const o = { readFileSync };\n`,
  "bound-call": `import { readFileSync } from "node:fs";\nexport function f(p: string) { return readFileSync.call(undefined, p); }\n`,
  // an fs namespace
  "namespace-alias": `import * as fs from "node:fs";\nconst g = fs;\nexport function f(p: string) { return g.readFileSync(p); }\n`,
  "namespace-alias-chain": `import fs from "node:fs";\nconst a = fs.promises;\nconst b = a;\nexport async function f(p: string) { return b["readFile"](p); }\n`,
  "namespace-assignment": `import * as fs from "node:fs";\nlet g: typeof fs;\ng = fs;\nexport function f(p: string) { return g.rmSync(p); }\n`,
  "namespace-stored": `import fs from "node:fs";\nexport const o = { fs };\n`,
  "namespace-exported": `import fs from "node:fs";\nexport { fs };\n`,
  "namespace-default-exported": `import fs from "node:fs";\nexport default fs;\n`,
  // Date.parse and the Date constructor
  "date-parse-alias": `export const p = Date.parse;\nexport function f(x: string) { return p(x); }\n`,
  "date-parse-destructured": `const { parse } = Date;\nexport function f(x: string) { return parse(x); }\n`,
  "date-parse-literal-computed": `const p = Date["parse"];\nexport function f(x: string) { return p(x); }\n`,
  "date-parse-assignment": `let p: any;\np = Date.parse;\nexport function f(x: string) { return p(x); }\n`,
  "date-parse-argument": `export function f(xs: string[]) { return xs.map(Date.parse); }\n`,
  "date-parse-bound-call": `export function f(x: string) { return Date.parse.call(undefined, x); }\n`,
  "date-ctor-alias": `const D = Date;\nexport function f(x: string) { return new D(x); }\n`,
  "date-ctor-assignment": `let D: any;\nD = Date;\nexport function f(x: string) { return new D(x); }\n`,
  "date-ctor-exported": `export { Date as D };\n`,
  "date-ctor-inline-exported": `export const D = Date;\n`,
  "date-ctor-stored": `export const o = { Date };\n`,
  "global-object-alias": `const g = globalThis;\nexport function f(x: string) { return g.Date.parse(x); }\n`,
};
for (const name of Object.keys(NO_ALIAS_FIXTURES)) FIXTURES[`na-${name}`] = NO_ALIAS_FIXTURES[name]!;

// W-163 spec round 2: on Date the only member uses are the direct calls Date.parse(...), Date.UTC(...) and Date.now();
// any other member access is an out-of-domain finding (reflection and the prototype chain beyond it are out of scope).
const DATE_MEMBER_FIXTURES: Record<string, string> = {
  "date-prototype": `export const p = Date.prototype;\n`,
  "date-prototype-constructor-parse": `export function f(x: string) { return (Date.prototype.constructor as DateConstructor).parse(x); }\n`,
  "date-prototype-constructor-new": `export function f(x: string) { return new (Date.prototype.constructor as DateConstructor)(x); }\n`,
  "date-global-prototype": `export const p = globalThis.Date.prototype;\n`,
  "date-other-member": `export const n = Date.length;\n`,
  "date-now-uncalled": `export const f = Date.now;\n`,
};
// W-163 review round 4: a computed Date member whose key is not a string literal is off the allowlist, never a pinnable C site.
DATE_MEMBER_FIXTURES["computed-member"] = `export function f(k: string, x: string) { return (Date as any)[k](x); }\n`;
DATE_MEMBER_FIXTURES["global-computed-member"] = `export function f(k: string, x: string) { return (globalThis.Date as any)[k](x); }\n`;
for (const name of Object.keys(DATE_MEMBER_FIXTURES)) FIXTURES[`dm-${name}`] = DATE_MEMBER_FIXTURES[name]!;
let fixtureScan: CDScan | undefined;
function fixtureSites(name: string): { d: string[]; c: string[]; out: string[] } {
  const rel = (n: string): string => `packages/m/src/${n}.ts`;
  if (!fixtureScan) {
    const dir = mkdtempSync(join(tmpdir(), "w163-census-"));
    try {
      for (const [n, text] of Object.entries(FIXTURES)) {
        mkdirSync(dirname(join(dir, rel(n))), { recursive: true });
        writeFileSync(join(dir, rel(n)), text);
      }
      fixtureScan = scanCD(dir, Object.keys(FIXTURES).map(rel));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  const mine = (xs: Site[]): string[] => xs.filter((x) => x.rel === rel(name)).map((x) => x.key.slice(rel(name).length + 1)).sort();
  return { d: mine(fixtureScan.d), c: mine(fixtureScan.c), out: fixtureScan.outOfDomain.filter((o) => o.startsWith(rel(name))) };
}

for (const [name, want] of [
  ["d-computed-ns", ["f:readFileSync#1"]],
  ["d-computed-default", ["f:writeFileSync#1"]],
  ["d-default-specifier", ["f:readFileSync#1"]],
  ["d-non-literal-member", ["f:<computed>#1"]],
] as const) {
  test(`W-163-b6 round 2: inventory D lists the ${name} form`, () => {
    const got = fixtureSites(name);
    assert.deepEqual(got.d, [...want]);
    assert.deepEqual(got.out, []);
  });
}
for (const [name, want] of [
  ["c-computed-parse", ["f:Date.parse#1"]],
  ["c-global-date", ["f:Date.parse#1", "f:new Date#1"]],
] as const) {
  test(`W-163-b6 round 2: inventory C lists the ${name} form`, () => {
    const got = fixtureSites(name);
    assert.deepEqual(got.c, [...want]);
    assert.deepEqual(got.out, []);
  });
}
for (const name of [
  "o-escape-fs",
  "o-create-require-alias",
  "o-create-require-namespace",
  "o-create-require-literal-member",
  "o-create-require-computed",
  "o-dynamic-import",
  "o-get-builtin-module",
  "o-escape-date",
]) {
  test(`W-163-b6 round 2: the scan fails closed on the ${name} form`, () => {
    assert.ok(fixtureSites(name).out.length > 0, "an out-of-domain finding names the file");
  });
}
for (const name of Object.keys(NO_ALIAS_FIXTURES)) {
  test(`W-163-b6 round 3: the scan refuses the ${name} form`, () => {
    assert.ok(fixtureSites(`na-${name}`).out.length > 0, "an out-of-domain finding names the file");
  });
}
const round = (name: string): number => (name.endsWith("computed-member") ? 5 : 4);
for (const name of Object.keys(DATE_MEMBER_FIXTURES)) {
  test(`W-163-b6 round ${round(name)}: the scan refuses the ${name} form`, () => {
    assert.ok(fixtureSites(`dm-${name}`).out.length > 0, "an out-of-domain finding names the file");
  });
}
test("W-163-b6 round 3: a direct call stays the one followed form", () => {
  assert.deepEqual(fixtureSites("direct"), { d: ["f:readFileSync#1", "f:writeFile#1"], c: ["f:Date.parse#1", "f:new Date#1"], out: [] });
});
test("W-163-b6 round 2: ordinary Date and fs uses stay out of the scan", () => {
  assert.deepEqual(fixtureSites("ok-control"), { d: [], c: [], out: [] });
});
test("W-163-b6 round 2: the bright line's two raw reads left the pins and the session write is a contained pin", () => {
  const pin = (key: string): string | undefined => PINNED_D.find((p) => p.key === key)?.disposition;
  assert.equal(pin("packages/cli/src/prune.ts:walk:readFileSync#1"), undefined, "prune's walk reads through readContainedRegularFile");
  assert.equal(pin("packages/commands/src/talk.ts:readSession:readFileSync#1"), undefined, "talk's readSession reads through readContainedRegularFile");
  assert.equal(pin("packages/commands/src/talk.ts:writeSession:mkdirSync#1"), undefined, "talk's writeSession makes sessions/ through ensureRealDirectory");
  assert.equal(pin("packages/commands/src/talk.ts:writeSession:openSync#1"), "contained");
  assert.equal(pin("packages/commands/src/talk.ts:writeSession:writeFileSync#1"), "contained");
});

// W163_DUMP=1 prints the scan (C, D, out-of-domain, helper callers) as one JSON line: the input of the PINNED_D generator.
if (process.env["W163_DUMP"]) console.log("DUMP" + JSON.stringify({ c: scanCD_.c.map((x) => x.key), d: scanCD_.d.map((x) => x.key), out: scanCD_.outOfDomain, hc: [...scanCD_.helperCallers] }));
process.exitCode = failed ? 1 : 0;

// ---------------------------------------------------------------------------
// W-423 (studio/briefs/W-423.md) — behaviour 5: a governed write goes through the shared containment helper. Every direct
// node:fs or node:fs/promises call in packages/cli/src and packages/commands/src (scanCD's `fs` list, RAW_FS or not) is
// classified, read-only or write-capable, and an unclassified one fails; each write-capable one sits in a function that calls a
// containment helper (CONTAINMENT_HELPERS, so its directory is made or proved real below its anchor), or in an approved
// helper's own body, or is one of WRITE_LIMITS: a stated limit of a named class. A new direct write anywhere else fails
// here, and so does a limit that no longer names such a write.
// ---------------------------------------------------------------------------
const W423_GOVERNED = ["packages/cli/src/", "packages/commands/src/"];
/** The fs functions that change no file system name or content: a read, a stat, a listing, a check, a close (W-425: and the
 * ReadStream class, constructed). */
const W423_READ_ONLY = new Set(["readFileSync", "readFile", "createReadStream", "ReadStream", "existsSync", "exists", "statSync", "stat", "lstatSync", "lstat", "fstatSync", "fstat", "statfsSync", "statfs", "readdirSync", "readdir", "opendirSync", "opendir", "realpathSync", "realpath", "readlinkSync", "readlink", "accessSync", "access", "readSync", "read", "readvSync", "readv", "closeSync", "close", "fsyncSync", "fsync", "fdatasyncSync", "fdatasync", "watch", "watchFile", "unwatchFile", "glob", "globSync"]);
/** The fs functions that can create, change, rename or remove a name or its content (an open, with a write flag; W-425: and
 * the WriteStream class, constructed). */
const W423_WRITES = new Set(["writeFileSync", "writeFile", "appendFileSync", "appendFile", "createWriteStream", "WriteStream", "writeSync", "write", "writevSync", "writev", "openSync", "open", "openAsBlob", "mkdirSync", "mkdir", "mkdtempSync", "mkdtemp", "rmSync", "rm", "rmdirSync", "rmdir", "unlinkSync", "unlink", "renameSync", "rename", "copyFileSync", "copyFile", "cpSync", "cp", "linkSync", "link", "symlinkSync", "symlink", "truncateSync", "truncate", "ftruncateSync", "ftruncate", "chmodSync", "chmod", "lchmodSync", "lchmod", "fchmodSync", "fchmod", "chownSync", "chown", "lchownSync", "lchown", "fchownSync", "fchown", "utimesSync", "utimes", "lutimesSync", "lutimes", "futimesSync", "futimes"]);
const w423Name = (s: Site): string => s.key.split(":")[2]!.replace(/#\d+$/, "");
const w423Governed = (s: Site): boolean => W423_GOVERNED.some((g) => s.key.startsWith(g));
const W423_LIMIT = {
  TEMP: "writes under OS temp, in a directory it made itself (and, for the builder run, its lease under <repo>/.bisellium/): never the officina or the Git common directory",
  REPO: "writes a fixed repository file (docs/registry.json, the generated root instructions): never the officina or the Git common directory",
  DOT: "writes under <repo>/.bisellium/, the runtime directory beside the officina: never the officina or the Git common directory; follow-on: route it through the helper",
  SEAM: "a test seam: a barrier in a directory a test-only variable names, or the provider fixture's <cwd>/.git/index.lock probe",
  READ: "an open with O_RDONLY | O_NOFOLLOW: it writes nothing",
  ROOT: "a fixed-name file directly in the officina root (health.json, bisellium.yml, PAUSED, models.json): no directory level below the anchor for the helper to prove",
  INIT: "init creates the officina from nothing; follow-on: refuse a symlinked root component before the first write",
  LAUNCH: "W-543: launch writes only its own state, lock.json, starts.jsonl and session.json under ${XDG_STATE_HOME:-~/.local/state}/bisellium/launch/, and refuses a state folder inside an agent-writable folder: never the officina or the Git common directory",
  GATE: "W-563: the pre-sign gate runner writes only its log at the path its operator names (an evidence folder); no verb runs it: never the officina or the Git common directory",
  SCRATCH: "W-474: run --scratch writes only inside the copy it made by mkdtemp in the folder its caller names (an evidence folder), and removes that copy: never the officina or the Git common directory",
} as const;
const WRITE_LIMITS: readonly (readonly [key: string, limit: keyof typeof W423_LIMIT])[] = [
  ["packages/commands/src/presign-gate.ts:runGate:writeFileSync#1", "GATE"],
  ["packages/commands/src/presign-gate.ts:runGate:rmSync#1", "TEMP"],
  ["packages/commands/src/presign-gate.ts:runGate:mkdtempSync#1", "TEMP"],
  ["packages/commands/src/presign-gate.ts:treeOfSeries:rmSync#1", "TEMP"],
  ["packages/commands/src/presign-gate.ts:treeOfSeries:mkdtempSync#1", "TEMP"],
  ["packages/cli/src/branch.ts:rebaseOntoTrunk:rmSync#1", "TEMP"],
  ["packages/cli/src/branch.ts:rebaseOntoTrunk:rmSync#2", "TEMP"],
  ["packages/cli/src/docs.ts:runDocs:mkdirSync#1", "REPO"],
  ["packages/cli/src/docs.ts:runDocs:writeFileSync#1", "REPO"],
  ["packages/cli/src/init.ts:initStudio:mkdirSync#1", "INIT"],
  ["packages/cli/src/init.ts:initStudio:mkdirSync#2", "INIT"],
  ["packages/cli/src/init.ts:initStudio:writeFileSync#1", "INIT"],
  ["packages/cli/src/init.ts:initStudio:writeFileSync#2", "INIT"],
  ["packages/cli/src/init.ts:initStudio:writeFileSync#3", "INIT"],
  ["packages/cli/src/init.ts:initStudio:writeFileSync#4", "INIT"],
  ["packages/cli/src/init.ts:initStudio:writeFileSync#5", "INIT"],
  ["packages/cli/src/init.ts:initStudio:writeFileSync#6", "INIT"],
  ["packages/cli/src/instructions.ts:runInstructions:writeFileSync#1", "REPO"],
  ["packages/cli/src/instructions.ts:runInstructions:writeFileSync#2", "REPO"],
  ["packages/cli/src/instructions.ts:runInstructions:writeFileSync#3", "REPO"],
  ["packages/cli/src/ladder-read.ts:withoutGitWrites:mkdtempSync#1", "TEMP"],
  ["packages/cli/src/ladder-read.ts:withoutGitWrites:rmSync#1", "TEMP"],
  ["packages/cli/src/land.ts:buildTree:mkdtempSync#1", "TEMP"],
  ["packages/cli/src/land.ts:buildTree:rmSync#1", "TEMP"],
  ["packages/cli/src/land.ts:checkCommit:mkdtempSync#1", "TEMP"],
  ["packages/cli/src/land.ts:checkCommit:rmSync#1", "TEMP"],
  ["packages/cli/src/launch.ts:runLaunch:mkdirSync#1", "LAUNCH"],
  ["packages/cli/src/launch.ts:runLaunch:writeFileSync#1", "LAUNCH"],
  ["packages/cli/src/launch.ts:runLaunch:appendFileSync#1", "LAUNCH"],
  ["packages/cli/src/launch.ts:runLaunch:writeFileSync#2", "LAUNCH"],
  ["packages/cli/src/launch.ts:runLaunch:rmSync#1", "LAUNCH"],
  ["packages/cli/src/new.ts:waitAtIdsTestBarrier:writeFileSync#1", "SEAM"],
  ["packages/commands/src/patron-receipt.ts:takeAnswerLock:writeFileSync#1", "ROOT"],
  ["packages/commands/src/patron-receipt.ts:release:unlinkSync#1", "ROOT"],
  ["packages/cli/src/next.ts:readOutput:openSync#1", "READ"],
  ["packages/cli/src/next.ts:installMarker:mkdirSync#1", "DOT"],
  ["packages/cli/src/next.ts:installMarker:unlinkSync#1", "DOT"],
  ["packages/cli/src/next.ts:installMarker:writeFileSync#1", "DOT"],
  ["packages/cli/src/next.ts:log:appendFileSync#1", "DOT"],
  ["packages/cli/src/next.ts:once:unlinkSync#1", "DOT"],
  ["packages/cli/src/tick.ts:writeHealthFile:writeFileSync#1", "ROOT"],
  ["packages/commands/src/builder-run.ts:gitWriteProbe:openSync#1", "SEAM"],
  ["packages/commands/src/builder-run.ts:gitWriteProbe:unlinkSync#1", "SEAM"],
  ["packages/commands/src/builder-run.ts:acquireProducerLease:mkdirSync#1", "DOT"],
  ["packages/commands/src/builder-run.ts:acquireProducerLease:mkdirSync#2", "DOT"],
  ["packages/commands/src/builder-run.ts:acquireProducerLease:writeFileSync#1", "DOT"],
  ["packages/commands/src/builder-run.ts:acquireProducerLease:rmSync#1", "DOT"],
  ["packages/commands/src/builder-run.ts:cleanupAbandonedRuntime:rmSync#1", "TEMP"],
  ["packages/commands/src/builder-run.ts:runBuilderCommand:rmSync#1", "TEMP"],
  ["packages/commands/src/builder-run.ts:runBuilderCommand:rmSync#2", "TEMP"],
  ["packages/commands/src/ci.ts:defaultInstallDeps:rmSync#1", "TEMP"],
  ["packages/commands/src/delegate.ts:runDelegate:writeFileSync#1", "ROOT"],
  ["packages/commands/src/delegate.ts:runDelegate:writeFileSync#2", "ROOT"],
  ["packages/commands/src/pause.ts:runPause:mkdirSync#1", "ROOT"],
  ["packages/commands/src/pause.ts:runPause:writeFileSync#1", "ROOT"],
  ["packages/commands/src/pause.ts:runResume:rmSync#1", "ROOT"],
  ["packages/commands/src/probe.ts:probeBattery:writeFileSync#1", "ROOT"],
  ["packages/commands/src/probe.ts:probeBattery:renameSync#1", "ROOT"],
  ["packages/cli/src/branch.ts:rebaseOntoTrunk:mkdtempSync#1", "TEMP"],
  ["packages/commands/src/builder-run.ts:runBuilderCommand:mkdtempSync#1", "TEMP"],
  ["packages/commands/src/ci.ts:defaultInstallDeps:mkdtempSync#1", "TEMP"],
  ["packages/commands/src/red-cell.ts:openCell:mkdtempSync#1", "TEMP"],
  ["packages/commands/src/red-cell.ts:openCell:mkdirSync#1", "TEMP"],
  ["packages/commands/src/red-cell.ts:openCell:mkdirSync#2", "TEMP"],
  ["packages/commands/src/red-cell.ts:close:rmSync#1", "TEMP"],
  ["packages/commands/src/scratch.ts:link:symlinkSync#1", "SCRATCH"],
  ["packages/commands/src/scratch.ts:link:symlinkSync#2", "SCRATCH"],
  ["packages/commands/src/scratch.ts:linkModules:mkdirSync#1", "SCRATCH"],
  ["packages/commands/src/scratch.ts:linkModules:mkdirSync#2", "SCRATCH"],
  ["packages/commands/src/scratch.ts:runScratch:mkdtempSync#1", "SCRATCH"],
  ["packages/commands/src/scratch.ts:remove:rmSync#1", "SCRATCH"],
];

/** The governed direct fs calls whose function is in neither class (a computed member included): out of the rule's domain. */
function w423Unclassified(sites: readonly Site[]): string[] {
  return sites.filter((s) => w423Governed(s) && !W423_READ_ONLY.has(w423Name(s)) && !W423_WRITES.has(w423Name(s))).map((s) => s.key);
}
/** The governed direct writes (W-425: a read whose options may name a write flag included) neither in a containment-helper
 * caller, nor in an approved helper's body, nor listed. */
function w423Unrouted(sites: readonly Site[], callers: ReadonlySet<string>, listed: readonly string[]): string[] {
  return sites
    .filter((s) => w423Governed(s) && (W423_WRITES.has(w423Name(s)) || s.writeFlag === true))
    .filter((s) => !callers.has(`${s.rel}:${s.fn}`) && !APPROVED_HELPERS.has(`${s.rel}:${s.fn}`))
    .map((s) => s.key)
    .filter((k) => !listed.includes(k));
}
/** The listed limits that do not name a governed direct write outside every helper caller (gone, moved or now contained). */
function w423Stale(sites: readonly Site[], callers: ReadonlySet<string>, listed: readonly string[]): string[] {
  const open = new Set(w423Unrouted(sites, callers, []));
  return listed.filter((k) => !open.has(k));
}

test("W-423-b5 behaviour 5: every governed direct fs call is classified, and every write calls the shared containment helper, is the helper's own, or is a stated limit; a new one fails", () => {
  const listed = WRITE_LIMITS.map(([k]) => k);
  assert.deepEqual(w423Unclassified(scanCD_.fs), [], "every governed direct fs call is classified read-only or write-capable");
  assert.deepEqual(scanCD_.fsUses.filter((u) => W423_GOVERNED.some((g) => u.startsWith(g))), [], "no governed fs function is used other than as a direct call");
  assert.deepEqual(w423Unrouted(scanCD_.fs, scanCD_.helperCallers, listed), [], "every governed direct write calls the shared containment helper or is a stated limit");
  assert.deepEqual(w423Stale(scanCD_.fs, scanCD_.helperCallers, listed), [], "every stated limit names a governed direct write outside the helper");
  assert.deepEqual([new Set(listed).size, WRITE_LIMITS.every(([, c]) => W423_LIMIT[c].trim() !== ""), [...W423_READ_ONLY].filter((n) => W423_WRITES.has(n))], [listed.length, true, []], "every limit is listed once, with its class's reason, and no name is in both classes");
  // the real scan of a governed fixture: a write outside RAW_FS (linkSync, fs/promises chmod) is a site; an alias fails
  const dir = mkdtempSync(join(tmpdir(), "w423-census-"));
  let fixture: CDScan;
  try {
    const rel = "packages/cli/src/w423-fixture.ts";
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), `import { linkSync, lutimesSync } from "node:fs";
import * as fsp from "node:fs/promises";
export async function f(a: string, b: string) { linkSync(a, b); await fsp.chmod(a, 0o600); return fsp.statfs(a); }
export const g = lutimesSync;
`);
    fixture = scanCD(dir, [rel]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  assert.deepEqual([fixture.fs.map((x) => x.key), fixture.fsUses], [["packages/cli/src/w423-fixture.ts:f:linkSync#1", "packages/cli/src/w423-fixture.ts:f:chmod#1", "packages/cli/src/w423-fixture.ts:f:statfs#1"], ["packages/cli/src/w423-fixture.ts:<module>: lutimesSync is used other than as a direct call"]], "the full scan finds a write outside RAW_FS, and an alias of one");
  assert.deepEqual(w423Unrouted(fixture.fs, fixture.helperCallers, listed), ["packages/cli/src/w423-fixture.ts:f:linkSync#1", "packages/cli/src/w423-fixture.ts:f:chmod#1"], "a governed linkSync or chmod outside the helper fails");
  // the rule bites on synthetic sites: an unclassified name fails; a read and an ungoverned file are not judged
  const site = (key: string): Site => ({ key, rel: key.split(":")[0]!, fn: key.split(":")[1]! });
  const added = [site("packages/cli/src/integrate.ts:newBinding:writeFileSync#1"), site("packages/commands/src/ticket.ts:newTicket:openSync#1"), site("packages/cli/src/integrate.ts:newRead:readFileSync#1"), site("packages/core/src/log.ts:newLog:appendFileSync#1"), site("packages/cli/src/integrate.ts:newKind:frobSync#1")];
  assert.deepEqual(w423Unclassified([...scanCD_.fs, ...added]), ["packages/cli/src/integrate.ts:newKind:frobSync#1"], "an unclassified governed fs function fails");
  assert.deepEqual(w423Unrouted([...scanCD_.fs, ...added], scanCD_.helperCallers, listed), ["packages/cli/src/integrate.ts:newBinding:writeFileSync#1", "packages/commands/src/ticket.ts:newTicket:openSync#1"], "a new governed direct write fails; a read and an ungoverned file are not judged");
  assert.deepEqual(w423Unrouted([...scanCD_.fs, ...added], new Set([...scanCD_.helperCallers, "packages/cli/src/integrate.ts:newBinding", "packages/commands/src/ticket.ts:newTicket"]), listed), [], "a new governed direct write in a function that calls the helper passes");
  assert.deepEqual(w423Stale(scanCD_.fs, scanCD_.helperCallers, [...listed, "packages/cli/src/integrate.ts:gone:writeFileSync#1"]), ["packages/cli/src/integrate.ts:gone:writeFileSync#1"], "a limit naming no such write is stale");
});

// ---------------------------------------------------------------------------
// W-425 (studio/briefs/W-425.md): W-423's remainder. A stream class constructed on a path is a direct fs site (WriteStream a
// write, ReadStream a read), any other use of one fails, and a read whose options may name a write flag is judged a write.
// Each row scans one governed fixture file with the real scanCD and judges it with W-423-b5's own rule.
// ---------------------------------------------------------------------------
function w425Scan(src: string): CDScan {
  const dir = mkdtempSync(join(tmpdir(), "w425-census-"));
  try {
    const rel = "packages/cli/src/w425-fixture.ts";
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), src);
    const scan = scanCD(dir, [rel]);
    if (scan.outOfDomain.length > 0) throw new Error(`w425 fixture is out of domain: ${scan.outOfDomain.join("; ")}`);
    return scan;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const w425Key = (s: string): string => `packages/cli/src/w425-fixture.ts:${s}`;

test("W-425-b1 behaviour 1: a stream class constructed on a path is a direct fs site, a WriteStream a write, and any other use of one fails", () => {
  const listed = WRITE_LIMITS.map(([k]) => k);
  const scan = w425Scan(`import { ReadStream, WriteStream } from "node:fs";
import * as fs from "node:fs";
import { ensureRealDirectory } from "@bisellium/commands/ids.js";
export function w(p: string) { return new WriteStream(p); }
export function m(p: string) { return new fs.WriteStream(p, { flags: "a" }); }
export function r(p: string) { return new ReadStream(p); }
export function h(root: string) { return new WriteStream(ensureRealDirectory(root, "notice") + "/x"); }
export function t(s: WriteStream): ReadStream | undefined { void s; return undefined; }
export const keep = fs.WriteStream;
export function i(x: unknown) { return x instanceof ReadStream; }
`);
  assert.deepEqual([scan.fs.map((x) => x.key), scan.fsUses], [[w425Key("w:WriteStream#1"), w425Key("m:WriteStream#1"), w425Key("r:ReadStream#1"), w425Key("h:WriteStream#1")], [w425Key("<module>: WriteStream is used other than as a direct call"), w425Key("i: ReadStream is used other than as a direct call")]], "a stream class constructed on a path is a direct fs site, and any other use of one fails");
  assert.deepEqual(w423Unclassified(scan.fs), [], "both stream classes are classified");
  assert.deepEqual(w423Unrouted(scan.fs, scan.helperCallers, listed), [w425Key("w:WriteStream#1"), w425Key("m:WriteStream#1")], "a governed WriteStream outside the helper fails; a ReadStream with no flags and one in a helper caller do not");
});

test("W-425-b2 behaviour 2: a read called with a literal write flag is a write, and a read flag, an encoding or no options stays a read", () => {
  const listed = WRITE_LIMITS.map(([k]) => k);
  const scan = w425Scan(`import { createReadStream, readFileSync, ReadStream } from "node:fs";
import * as fsp from "node:fs/promises";
import { ensureRealDirectory } from "@bisellium/commands/ids.js";
export function a(p: string) { return readFileSync(p, { flag: "w+" }); }
export function b(p: string) { return createReadStream(p, { flags: "a" }); }
export function c(p: string) { return new ReadStream(p, { "flags": "r+" }); }
export async function d(p: string) { return fsp.readFile(p, { encoding: "utf8", flag: \`wx\` }); }
export function e(p: string) { return [readFileSync(p), readFileSync(p, "utf8"), readFileSync(p, { encoding: "utf8", flag: "r" }), createReadStream(p, { flags: "rs" }), new ReadStream(p, { flags: "sr" })]; }
export function h(root: string) { return readFileSync(ensureRealDirectory(root, "notice") + "/x", { flag: "a+" }); }
`);
  assert.deepEqual(scan.fs.map((x) => x.key), ["a:readFileSync#1", "b:createReadStream#1", "c:ReadStream#1", "d:readFile#1", "e:readFileSync#1", "e:readFileSync#2", "e:readFileSync#3", "e:createReadStream#1", "e:ReadStream#1", "h:readFileSync#1"].map(w425Key), "every direct read in the fixture is a site, the accepted ones included");
  assert.deepEqual(w423Unrouted(scan.fs, scan.helperCallers, listed), [w425Key("a:readFileSync#1"), w425Key("b:createReadStream#1"), w425Key("c:ReadStream#1"), w425Key("d:readFile#1")], "a read with a literal write flag outside the helper fails; a read flag, an encoding, no options or a helper caller does not");
  assert.deepEqual(w423Unclassified(scan.fs), [], "every read is classified");
});

test("W-425-b3 behaviour 3: a read whose options the rule cannot read is judged a write, failing closed", () => {
  const listed = WRITE_LIMITS.map(([k]) => k);
  const scan = w425Scan(`import { constants, createReadStream, readFile, readFileSync } from "node:fs";
declare const opts: { flag?: string };
declare const mode: string;
declare const args: [string, { flag: string }];
export function a(p: string) { return readFileSync(p, opts); }
export function b(p: string, flag: string) { return readFileSync(p, { flag }); }
export function c(p: string) { return readFileSync(p, { flag: mode }); }
export function d(p: string) { return readFileSync(p, { ...opts }); }
export function e(p: string) { return readFileSync(p, { ["flag"]: "r" }); }
export function f(p: string) { return createReadStream(p, { flags: constants.O_RDWR }); }
export function g(p: string) { return readFileSync(p, { flag: 0 }); }
export function h() { return readFileSync(...args); }
export function k(p: string, cb: (e: unknown) => void) { readFile(p, (err) => cb(err)); return readFileSync(p, { encoding: "utf8" }); }
`);
  assert.deepEqual(scan.fs.map((x) => x.key), ["a:readFileSync#1", "b:readFileSync#1", "c:readFileSync#1", "d:readFileSync#1", "e:readFileSync#1", "f:createReadStream#1", "g:readFileSync#1", "h:readFileSync#1", "k:readFile#1", "k:readFileSync#1"].map(w425Key), "every direct read in the fixture is a site, the accepted callback and encoding ones included");
  assert.deepEqual(w423Unrouted(scan.fs, scan.helperCallers, listed), ["a:readFileSync#1", "b:readFileSync#1", "c:readFileSync#1", "d:readFileSync#1", "e:readFileSync#1", "f:createReadStream#1", "g:readFileSync#1", "h:readFileSync#1"].map(w425Key), "a variable, shorthand, non-literal, spread, computed or numeric flag outside the helper fails; a callback or an encoding does not");
  assert.deepEqual(w423Unclassified(scan.fs), [], "every read is classified");
});

test("W-425-b4 fix 1: an inherited or non-plain options property counts as a write", () => {
  const listed = WRITE_LIMITS.map(([k]) => k);
  const scan = w425Scan(`import { createReadStream, ReadStream, readFile, readFileSync } from "node:fs";
declare const x: object;
export function a(p: string) { return readFileSync(p, { __proto__: { flag: "w+" } }); }
export function b(p: string) { return readFileSync(p, { "__proto__": { flag: "w+" } }); }
export function c(p: string) { return readFileSync(p, { ["__proto__"]: { flag: "w+" } }); }
export function d(p: string) { return readFileSync(p, { get flag() { return "w+"; } }); }
export function e(p: string) { return readFileSync(p, { flag() { return "r"; } }); }
export function f(p: string, flag: string) { return readFileSync(p, { flag }); }
export function g(p: string) { return readFileSync(p, { 0: "x", flag: "r" }); }
export function h(p: string) { return readFileSync(p, { get encoding() { return "utf8" as const; } }); }
export function k(p: string) { return readFileSync(p, { encoding() { return "utf8"; } }); }
export function m(p: string) { return readFileSync(p, { __proto__: null, flag: "r" }); }
export function n(p: string) { return readFile(p, { "__proto__": null, flag: "r" }, () => undefined); }
export function o(p: string) { return createReadStream(p, { __proto__: null, flags: "r" }); }
export function q(p: string) { return new ReadStream(p, { __proto__: null, flags: "rs" }); }
export function r(p: string) { return readFileSync(p, { __proto__: {}, flag: "r" }); }
export function t(p: string) { return readFileSync(p, { __proto__: x, flag: "r" }); }
`);
  assert.deepEqual(scan.fs.map((x) => x.key), ["a", "b", "c", "d", "e", "f", "g", "h", "k", "m", "n", "o", "q", "r", "t"].map((f) => w425Key(`${f}:${{ n: "readFile", o: "createReadStream", q: "ReadStream" }[f] ?? "readFileSync"}#1`)), "every direct read in the fixture is a site, the accepted controls included");
  assert.deepEqual(w423Unrouted(scan.fs, scan.helperCallers, listed), "abcdefrt".split("").map((f) => w425Key(`${f}:readFileSync#1`)), "an inherited __proto__ flag (any value but null), or a getter, method or shorthand flag outside the helper fails; a numeric key, a getter or a method on another name, or a null __proto__, does not");
  assert.deepEqual(w423Unclassified(scan.fs), [], "every read is classified");
});

test("W-425-b5 fix 1: a malformed fixture is rejected, not scanned", () => {
  assert.throws(() => w425Scan("export const x = ;\n"), /out of domain/, "an unparseable source is rejected");
  assert.throws(() => w425Scan(`import { readFileSync } from "node:fs";\nexport const r = require("node:fs");\nexport const s = readFileSync("x");\n`), /out of domain/, "an fs binding the scan cannot follow is rejected");
});
