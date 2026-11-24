#!/usr/bin/env node
// W-704 behaviour 6 (Patron s71): the term "code-owned" becomes "patron-owned" in every tracked kept text and source file
// (packages, apps, adapters, scripts, docs, studio/leges, studio/prompts, .claude, .github, CLAUDE.md, AGENTS.md). Records
// keep the old term byte for byte: the dossier pages here, and everything else under studio/ is outside the list. This
// script and the W-704-b6 row (packages/cli/src/w704-texts.test.ts) name the old term to find it, so they are skipped.
// Usage: node scripts/w704-patron-owned.mjs [<repo>]; prints each file it changed. All or none: `git grep` must exit 0 and
// every listed file must be readable and writable; each is checked, and every new text computed, before the first write, and
// a rejection exits 2 naming it, with nothing written.
import { spawnSync } from "node:child_process";
import { accessSync, constants, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
const refuse = (why) => {
  console.error(`w704-patron-owned: refused: ${why}; nothing written`);
  process.exit(2);
};
const repo = resolve(process.argv[2] ?? ".");
const FORMS = [
  ["code-owned", "patron-owned"],
  ["Code-owned", "Patron-owned"],
  ["codeOwned", "patronOwned"],
  ["code_owned", "patron_owned"],
  ["CODE_OWNED", "PATRON_OWNED"],
];
const SKIP = new Set(["scripts/w704-patron-owned.mjs", "packages/cli/src/w704-texts.test.ts"]);
const paths = [
  "packages",
  "apps",
  "adapters",
  "scripts",
  "docs",
  "studio/leges",
  "studio/prompts",
  ".claude",
  ".github",
  "CLAUDE.md",
  "AGENTS.md",
  ":!docs/design/dossier",
];
const grep = spawnSync("git", ["grep", "-l", "-E", FORMS.map(([a]) => a).join("|"), "--", ...paths], {
  cwd: repo,
  encoding: "utf8",
});
if (grep.status !== 0)
  refuse(`git grep exited ${grep.status ?? grep.signal} (${(grep.stderr ?? "").trim() || "no file holds the term"})`);
const listed = grep.stdout.split("\n").filter((f) => f !== "" && !SKIP.has(f));
// preflight: every file readable and writable, every new text computed, before the first write
const planned = [];
for (const rel of listed) {
  const p = join(repo, rel);
  try {
    accessSync(p, constants.R_OK | constants.W_OK);
  } catch {
    refuse(`${rel} is not readable and writable`);
  }
  const before = readFileSync(p, "utf8");
  const after = FORMS.reduce((t, [a, b]) => t.split(a).join(b), before);
  if (after !== before) planned.push([rel, p, after]);
}
for (const [rel, p, after] of planned) {
  writeFileSync(p, after);
  console.log(rel);
}
