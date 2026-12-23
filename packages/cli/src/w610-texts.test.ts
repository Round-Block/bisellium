/**
 * W-610 behaviour 6 (studio/briefs/W-610.md): build-review.md and lex production §9 steps 3-4 state review on the light
 * gates before the one ci. It reads the two kept texts under studio/, so it is a test:record file, apart from
 * w610.test.ts's fixture rows; it also pins that studio/bisellium.yml declares a well-formed light_gates. Select it with --test-name-pattern='^W-610-b6\s'.
 * W-834-b1 (studio/briefs/W-834.md) follows: the spec.review_ceiling switch over a sample-studio copy and on the real studio.
 */
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { lightGateCommands } from "@bisellium/commands/light-gates.js";
import { checkStudio } from "./check.js";
import { RULE_IDS } from "./rules/ids.js";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/** A row whose failing assertion's message opens with the row's title (`<title>: <message>`), the pin the brief names. */
function row(name: string, body: () => void | Promise<void>): void {
  const title = name.replace(/^W-610-b[1-9] /, "");
  test(name, { timeout: 1_800_000 }, async () => {
    try {
      await body();
    } catch (e) {
      if (!(e instanceof assert.AssertionError)) throw e;
      throw new assert.AssertionError({ message: `${title}: ${e.message}`, actual: e.actual, expected: e.expected, operator: e.operator });
    }
  });
}

row("W-610-b6 build-review.md and lex production 9 steps 3-4 state review on the light gates before the one ci", () => {
  const prompt = readFileSync(join(REPO_ROOT, "studio", "prompts", "build-review.md"), "utf8");
  const lex = readFileSync(join(REPO_ROOT, "studio", "leges", "production.md"), "utf8");
  assert.match(prompt, /<WORKTREE>\/studio\/ci\/<ID>-light-<8 hex>\.log/, "the prompt names the light-gate log");
  assert.doesNotMatch(prompt, /automated gates were passed at the reviewed head's source tree/, "the prompt no longer says the full gates ran before review");
  assert.match(lex, /4\. \*\*Review:\*\* `next` orders review when the light gates/, "lex §9 step 4 orders review on the light gates");
  assert.match(lex, /after a passed review, one `ci --opus` at the reviewed tree/, "lex §9 orders one ci after the pass");
  // the real officina declares a well-formed light_gates, so it takes the new order (absent, it keeps the old one silently)
  const rawManifest = readFileSync(join(REPO_ROOT, "studio", "bisellium.yml"), "utf8");
  assert.ok(!rawManifest.includes("{studio}"), "no line of the manifest, a comment included, advertises {studio}");
  const manifest = parse(readFileSync(join(REPO_ROOT, "studio", "bisellium.yml"), "utf8")) as Record<string, unknown>;
  const cmds = lightGateCommands(manifest, "studio", "");
  assert.ok(Array.isArray(cmds) && cmds.length > 0, `studio/bisellium.yml declares a well-formed light_gates: ${JSON.stringify(cmds)}`);
  assert.ok(!(manifest["light_gates"] as string[]).some((c) => c.includes("{studio}")), "no light_gates entry splices {studio} (D-196): the officina path is BISELLIUM_STUDIO");
});

// W-834 slice 1 (studio/briefs/W-834.md, D-302 ruling 3): the Sol spec review ceiling's switch and its check rule over a copy of
// examples/sample-studio, then the real studio's switch row. Select it with --test-name-pattern='^W-834-b1\s'.
test("W-834-b1 behaviour 1: spec.review_ceiling is the switch: a missing or malformed value blocks check; the real studio pins 2", { timeout: 600_000 }, () => {
  const studio = join(mkdtempSync(join(tmpdir(), "w834-b1-")), "studio");
  cpSync(join(REPO_ROOT, "examples", "sample-studio"), studio, { recursive: true });
  const manifest = join(studio, "bisellium.yml");
  const plain = readFileSync(manifest, "utf8");
  const found = () => checkStudio(studio, new Date("2026-12-19T12:00:00Z")).findings.filter((f) => f.rule === "spec.review_ceiling").map((f) => [f.level, f.where, f.message]);
  // a spec reviewer declared (the rule's scope), then the spec line under test (none: the key is missing)
  const ruled = (line?: string) => {
    writeFileSync(manifest, `${plain}spec_reviewer: qa-lead\n${line === undefined ? "spec: { delta_review: on }" : line}\n`);
    return found();
  };
  const why = (problem: string) => [["block", "bisellium.yml#spec.review_ceiling", `${problem}: the Sol spec review ceiling (D-302 ruling 3); next reads it as no ceiling`]];
  assert.deepEqual(ruled(), why("spec.review_ceiling is missing (a whole number of Sol spec reviews, at least 1)"), "a missing switch blocks");
  assert.ok(RULE_IDS.has("spec.review_ceiling"), "spec.review_ceiling is in the rule-id registry (the switch: a rule check can print)");
  assert.deepEqual(ruled("spec: { delta_review: on, review_ceiling: 0 }"), why("spec.review_ceiling must be a whole number of at least 1, not 0"), "a ceiling of 0 blocks");
  for (const [v, shown] of [["-1", "-1"], ["1.5", "1.5"], ['"2"', '"2"'], ["two", '"two"'], ["[2]", "[2]"]] as const)
    assert.deepEqual(ruled(`spec: { delta_review: on, review_ceiling: ${v} }`), why(`spec.review_ceiling must be a whole number of at least 1, not ${shown}`), `review_ceiling ${v} blocks`);
  assert.deepEqual(ruled("spec: { delta_review: on, review_ceiling: 2 }"), [], "2 is well formed");
  assert.deepEqual(ruled("spec: { delta_review: on, review_ceiling: 1 }"), [], "1 is well formed");
  writeFileSync(manifest, plain);
  assert.deepEqual(found(), [], "an officina with no spec reviewer: the rule is inert");
  // the switch's real-studio row: studio/bisellium.yml declares the ceiling 2 and check finds nothing for it there
  const real = join(REPO_ROOT, "studio");
  const spec = (parse(readFileSync(join(real, "bisellium.yml"), "utf8")) as { spec?: Record<string, unknown> }).spec;
  assert.equal(spec?.["review_ceiling"], 2, "the real studio's spec.review_ceiling is 2 (D-302 ruling 3)");
  assert.deepEqual(checkStudio(real, new Date()).findings.filter((f) => f.rule === "spec.review_ceiling"), [], "the real studio: no spec.review_ceiling finding");
});
