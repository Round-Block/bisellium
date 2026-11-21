/**
 * W-697 behaviour 4 (studio/briefs/W-697.md): the kept light-gate list runs lint and format:check, and lex production §9
 * step 4 states the queue-mode light path, the hold on an unreadable merge mode and QUEUE_FAILED, its log kept only when it
 * can be downloaded and validated. It reads the kept texts
 * under studio/, so it is a test:record file, apart from w697.test.ts's fixture rows. Select it with
 * --test-name-pattern='^W-697-b4\s'.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { lightGateCommands } from "@bisellium/commands/light-gates.js";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/** A row whose failing assertion's message opens with the row's title (`<title>: <message>`), the pin the brief names. */
function row(name: string, body: () => void | Promise<void>): void {
  const title = name.replace(/^W-697-b[1-9] /, "");
  test(name, { timeout: 1_800_000 }, async () => {
    try {
      await body();
    } catch (e) {
      if (!(e instanceof assert.AssertionError)) throw e;
      throw new assert.AssertionError({ message: `${title}: ${e.message}`, actual: e.actual, expected: e.expected, operator: e.operator });
    }
  });
}

row("W-697-b4 the kept light gates run lint and format:check", () => {
  const manifest = parse(readFileSync(join(REPO_ROOT, "studio", "bisellium.yml"), "utf8")) as Record<string, unknown>;
  const cmds = lightGateCommands(manifest, "studio", "");
  assert.ok(Array.isArray(cmds), `studio/bisellium.yml declares a well-formed light_gates: ${JSON.stringify(cmds)}`);
  assert.deepEqual((manifest["light_gates"] as string[]).slice(-2), ["npm run -s lint", "npm run -s format:check"], "lint and format:check close the kept list");
  assert.deepEqual((manifest["light_gates"] as string[]).slice(0, 2), ["npm run -s typecheck", 'npm run -s check -- "$BISELLIUM_STUDIO" --repo .'], "the two existing entries stay first");
});

row("W-697-b4 lex 9 step 4 states the queue-mode light path", () => {
  const lex = readFileSync(join(REPO_ROOT, "studio", "leges", "production.md"), "utf8");
  // r5: a boolean per assertion, never assert.match, whose failure prints the whole lex into the red, where the classifier reads it
  assert.ok(/With master in `mode: merge-queue`, a passed review of an opus that is not `kind: ui` goes to `pr` on those light gates/.test(lex), "the light path in queue mode");
  assert.ok(/`certify` is the one full suite and the one mint/.test(lex), "certify is the one full suite");
  assert.ok(/`next` holds, naming the read's error, when master's merge mode cannot be read/.test(lex), "the hold on an unreadable mode");
  assert.ok(/`state=QUEUE_FAILED`/.test(lex), "the queue failure");
  assert.ok(/enqueues the same head again on purpose/.test(lex), "a merge rerun re-enqueues on purpose");
  assert.ok(/\(typecheck, lint, `format:check`, `check --repo`/.test(lex), "step 3 names lint and format:check");
});

row("W-697-b4 queue-failure text permits an unavailable log", () => {
  // r4 (Codex spec round 4 #2): the log is kept only when it can be downloaded and validated; step 4 and its amendment row say so
  const lex = readFileSync(join(REPO_ROOT, "studio", "leges", "production.md"), "utf8");
  const when = "when it can be downloaded and validated, otherwise `log: unavailable (<why>)`";
  assert.ok(lex.includes(`keeps its \`certify.log\` under \`.bisellium/certify/\` ${when}`), "step 4 keeps the log only when it can be");
  assert.ok(lex.includes(`a queue failure stops with its certify log kept ${when}`), "the amendment row keeps the log only when it can be");
  assert.ok(!/keeps its `certify\.log` under `\.bisellium\/certify\/`,/.test(lex), "no unconditional keep in step 4");
});
