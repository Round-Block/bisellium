/**
 * `checkGuardImports` (W-546, D-189) — `guard.imports`, block. With `--repo`, each fence module (`FENCE_IMPORTS`'s keys,
 * repo-relative) imports only `node:` builtins and the modules on its list, so an unowned helper cannot be pulled in to
 * loosen the guard. Read: static `import … from "…"`, `import "…"` and `export … from "…"` at a line's start, and
 * `import("…")` with a string literal; `import(` with any other argument and `require(` block. One block per unlisted
 * specifier; an absent or unreadable fence module blocks once; a repo with no `packages/cli/src/guard.ts` is not judged.
 * Direct imports only: what a listed module imports is not judged. Reads only the checked repo's fence modules; never throws.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { readContainedRegularFile } from "@bisellium/commands/opus-model.js";
import type { Finding, RuleOpts } from "../check.js";

/** W-546: each fence module's import list, beyond `node:` builtins. */
export const FENCE_IMPORTS: Record<string, readonly string[]> = {
  "packages/cli/src/guard.ts": ["./review-notice.js", "./usage-reading.js", "./fix-route.js"],
  "packages/cli/src/fix-route.ts": ["@bisellium/adapter-native", "@bisellium/commands/opus-model.js"],
};

/** The import forms read, each with its specifier (or the form's own name when it carries none) and where it stands. */
const FORMS: { re: RegExp; spec: (m: RegExpExecArray) => string }[] = [
  // one-sided: a fence module's identifiers are ASCII (lint and house style); a non-ASCII identifier beside import, from or require is a stated limit
  { re: /^[ \t]*import[ \t]+(?:type[ \t]+)?[\w$*{}\s,]*?\bfrom[ \t]*(["'])([^"'\n]+)\1/gm, spec: (m) => m[2]! },
  { re: /^[ \t]*import[ \t]*(["'])([^"'\n]+)\1/gm, spec: (m) => m[2]! },
  { re: /^[ \t]*export[ \t]+(?:type[ \t]+)?(?:\*(?:[ \t]+as[ \t]+[\w$]+)?|\{[\w$\s,]*\})[ \t]*from[ \t]*(["'])([^"'\n]+)\1/gm, spec: (m) => m[2]! },
  // one-sided: a fence module's identifiers are ASCII (lint and house style); a non-ASCII identifier beside import, from or require is a stated limit
  { re: /\bimport[ \t]*\([ \t]*(?:(["'])([^"'\n]*)\1[ \t]*\))?/g, spec: (m) => m[2] ?? "import(<not a string literal>)" },
  // one-sided: a fence module's identifiers are ASCII (lint and house style); a non-ASCII identifier beside import, from or require is a stated limit
  { re: /\brequire[ \t]*\(/g, spec: () => "require(" },
];

/** The specifiers `text` imports, in the order they stand. */
function specifiers(text: string): string[] {
  const found: { at: number; spec: string }[] = [];
  for (const { re, spec } of FORMS) for (const m of text.matchAll(re)) found.push({ at: m.index, spec: spec(m as RegExpExecArray) });
  return found.sort((a, b) => a.at - b.at).map((f) => f.spec);
}

export function checkGuardImports(_root: string, opts: RuleOpts): Finding[] {
  if (!opts.repo || !existsSync(join(opts.repo, "packages", "cli", "src", "guard.ts"))) return [];
  const out: Finding[] = [];
  for (const [where, listed] of Object.entries(FENCE_IMPORTS)) {
    const block = (message: string): Finding => ({ rule: "guard.imports", level: "block", where, message });
    const file = readContainedRegularFile(opts.repo, where, "packages");
    if ("error" in file) {
      out.push(block(`the fence module is unreadable: ${file.error} (W-546)`));
      continue;
    }
    for (const spec of specifiers(file.bytes.toString("utf8")))
      if (!spec.startsWith("node:") && !listed.includes(spec))
        out.push(block(`${where} imports ${spec}, not on its list (${listed.join(", ")}) (W-546): a fence module imports only listed modules, so an unowned helper cannot loosen the guard; a new import is the Patron's review (.github/CODEOWNERS)`));
  }
  return out;
}
