---
kind: guide
owner: producer
tier: reference
review: 2026-12-01
kill: when every item here is enforced by a lex clause or a check rule
---

# Session handoff

Current state only, after CLAUDE.md. Rules: lex `production.md`.

## Boot (every fresh session, before any dispatch)

1. Read lex `studio/leges/production.md` §1-§8, §10-§11; SessionStart injects §9 and runbook once `bisellium` is at master.
2. Run: `bash scripts/agent-workspace.sh verify --inside`; `npm run -s bisellium -- next --all --studio studio --repo .` (read-only); `git status --short`; `node ~/.bisellium-evidence/handoff-check.mjs .`.
3. Roles. `ladder-runner` runs every record write (`next --perform`, `verdict`, `review`, `red`, `ready`, `done`, `branch`, `merge`); guard (W-364) refuses main-thread ladder writes, §9 step 0 too (lex fix owed). Engineering: Sonnet builders, Opus 5.5 architect, Codex `gpt-5.6-sol` review (D-066 C, D-072). `kind: ui`: Codex Sol drafts/signs, Opus 5.5 reviews spec, Codex `gpt-5.6-terra` builds; `next` names build reviewer (D-150 C). `clerk` edits text only.
4. Known traps (each line opens `Standing:` or `Until W-<n>:`, the opus that retires it; at most 12; `check` refuses a line whose opus is done):
- Until W-631: build-review prints no model/prompt; `run --sella builder --opus` fails ci (fresh clone: no node_modules/audit/master ref); use `run --sella producer --no-worktree … ci --opus <id>` after `npm ci --cache ~/.bisellium-evidence/npm-cache` in clone; branch-only opus's packet/verdict/review print main's studio (use clone's); runner's write passes classifier only if in brief.
- Standing: `next` may hold a signature/red on stale handover: `npm run -s bisellium -- handoff --opus <id> --sella producer --next … --studio <worktree>/studio`, commit it. Every record write, incl. builder `red`, needs `next` first at same head. Spec signature findings: `n. advisory — … — check: …` or `No findings`.
- Standing: ui master `verify` runs on worktree `verify/<id>-<date>` at master, logs land by records PR; kit ~/.bisellium-evidence/ui-verify-1104/run.sh <opus> <base> <tag> (W-364); main's studio would take failed records; dirty tree refused; 3 heavy-job slots; no master move during. design_digest = opus's `currentDesign`, never a review log's.
- Standing: records land by `npm run -s bisellium -- land <path>... --title <text> --sella producer` from main on master (W-509, docs/NEXT.md). Patron-owned path: `land` arms queue, Patron approval sends it; rerun after merge absorbs files. New opus record lands with its Queue line; run `npm run -s check -- studio --repo .` first. Backtick prompts go in kept file. Hand PR leaves no sync marker: `touch .git/bisellium/sync`.
- Standing: after merged `.claude/` change Patron runs `git -C ~/agents/bisellium pull --ff-only origin master`; restore what a failed pull applied. Code-owner review gates `.github/`, `.claude/`, `studio/leges/`, `studio/decisions/`, `studio/bisellium.yml`, `studio/prompts/`, `docs/ADOPTION.md`, `scripts/ci-certify.mjs`, `scripts/ci-certificate.mjs`; push dismisses approval: `gh pr edit <n> --add-reviewer edckt`.
- Standing: build verdict's `## Earlier findings` names only previous round's; Ruling never pairs with it. Spec review ≤2 rounds. Fresh reviewer/ui-lead session needs `--session-reason`; ui-lead verdict after revise needs `## Earlier findings` (W-410-spec/ui-input-6-reissue.sh). Subagent refused on a kept record script stops, reports.
- Standing: `--expect pr --body-file` takes file under repo or `$TMPDIR`; `--expect spec` is two performs; tracked edits in main block spec/merge performs: `git stash push -m <tag> -- <paths>`, rerun, `git stash apply <sha>`; drop stash only by sha, after kept script shows changes in tree/master. No tracked record edit stays in main (guard's master sync refuses); land now. When `next` names `git -C <main> pull --ff-only origin master`, run it; no spec review while perform stashes main.
- Until W-372: orchestrator waits on isInMergeQueue; merge perform printing `QUEUE_TIMEOUT` on a still-queued PR reruns with `--poll-ms 20000 --max-polls 150`; ladder-runner enqueues with `--max-polls 2`.
- Until W-283: publish refused for newer live version: read live page, merge, publish; status republish reads whole saved live page. Done reads certify's certificate from its check run, else artifact host (named once if refused).
- Until W-371: Codex UI builder gets `-c 'sandbox_workspace_write.writable_roots=["<evidence dir>"]'`, edits only; ladder-runner commits, takes `next`, records each red. `worktree add -b` needs `--no-track`.
- Standing: Codex UI builder runs `codex-passes/ui-run.sh`; sandboxed `claude -p` reviewer cannot be resumed: reissue shape refusal in fresh session. Brief spells record writes `npm run -s bisellium -- …`, never bare `bisellium`; run ~/.bisellium-evidence/declared-reds-check.mts <brief> <id> before any sign. Codex workspace-write from Claude sandbox needs `-c sandbox_workspace_write.exclude_slash_tmp=true`; read-only needs nothing.
- Standing: launch timer off (s148); every session Patron-opened. Session waiting on Patron writes ask in current-state.md, push-notifies Patron once, continues independent lanes, never decides a Patron-only call. Long steps: background call + exit file, until-loop wait.
5. Standing until their opus lands:
- D-085 F: fix census + daily retro.
- D-256 (11-21): no-UI-change tasks skip fresh Patron approval; W-712 next in process slot.
- D-258 (11-22): W-667 answer buttons carry proof (no signer step); passkey = W-716 (s97, E1); verifier patron-owned; 2 Qs to ops-lead meet.
- D-262 (11-22): design-architect (Sol) signs specs; design-lead (Astra) holds UI rulings+input; eng-*/eng-lead interchangeable; qa-lead: Sol+Opus route, UI build review.
- D-269 (11-23): qa-lead row/reviewer via PR #1399; W-720 halted (#1400).
- D-278/D-279 (11-26): W-742 halted till W-743 part B merges; D-279 lifts it.
- D-281 (11-27): trust anchor: Patron folder -> installed guard (stamp); W-726 rev7 draft.
- D-282 (11-27; amended 11-29 s167): W-739 slice 1 after W-756, before W-724/W-726; no resize; bar<20min/box; W-249's glob stays with W-249 (outside SPLIT_ALPHABET); lands as one series.
- D-283 (11-27): wind-down 250k via W-758; guard holds 200k till then.
- D-284 (11-28): forge -> Forgejo on box (tailnet), GitHub/Codeberg read-only mirrors; W-739/W-756 then W-750.
- D-285 (11-28/29): CI on the box, own user, no added spend, bar ~40 min (amends D-282); no containers; review >= 2026-12-13. No laptop: unmigrated edckt evidence lost.
- D-286/D-287 (11-29): W-750 supersedes W-168 b3 (unread mode holds); W-739 r2 FAIL, draft 6 + qa-lead fix check, no round 3.
- D-288 (11-30): W-751 keeps 10 behaviours (2-1, qa-lead dissent).
- w751-cap-meet-1937 (11-30, 3-0): no third W-751 spec round (D-061 §4); the two process.test.ts rows go to W-763 (greenlit s174, lands first); W-763 spec+build passed Sol dry.
- meet 1954 (11-30, Patron s176): GitHub down >= 1 month: interim route = Patron-owned bare repo /srv/bisellium.git (D-289); dry depth cap one unmerged parent; six forge opera W-764..W-769 greenlit.
- D-290 (12-01, am. 2 meet 1973): gh stand-in at branch rung (W-770, W-761, W-763, W-751) till W-769.
- GitHub org flagged (11-27): no push/land/PR; interim route D-289.
- Records UTC; Patron reads SGT.
6. Kept models: architect brief ~/.bisellium-evidence/architect-dispatch-model.md; builder brief `studio/prompts/builder-brief.md` (model: builder-brief-model.md); spec review `studio/prompts/spec-review.md` via spec-review-d076/rn-run.sh <ID> (no packet: W-241-specreview/r8/run.sh); checkpoint checkpoint-w608.py (row 236); daily retro `npm run -s bisellium -- retro --daily --studio studio`; usage usage/usage-reading.sh <label>.
7. Use `npm run -s bisellium --` (PATH's `bisellium` stale). `next` cleanup names a sandbox-held empty folder but still deletes branches (W-227); never hand-delete. After a stray `cd` into `.worktrees/`, start a new process, not `/clear`.

## Artifacts

- Status: https://claude.ai/code/artifact/Rnk9m3UwfP9uexz57Zw37e
- Dossier: https://claude.ai/code/artifact/d70aefcf-d87a-4918-933f-cc7b58410d4c
- Architecture: https://claude.ai/artifact/WUBAJ9JceMAX5qEhgjoyuN
- Design direction: https://claude.ai/artifact/J6LGxy2T7V7M1x3F3CrT15
- UI canvas (Patron-editable): https://claude.ai/code/artifact/a2f1b828-4648-423b-bda8-f0bc2c77fb7f

## Queue

**D-234 (End state v1): 19 kept opera ranked by v1 walk step; else deferred (queue.yml).** v1 walk 1/9 green on master.

Filing (D-234): default lesson; else fold into opus's brief; own opus only if it blocks a kept opus, recurs 3+, or Patron asks. Slot order: queue.yml (D-268).

D-233: interim rank (superseded W-183/W-529/W-250); full-suite runs share one host lock; UI never pauses.

Lanes: `next --all`. Progress: current-state.md (~/.bisellium-evidence/).

Sol reviews: interim host /opt/bisellium-interim (D-270 s154); verdicts provisional till land.

Records PR (post-forge): current-state.md updates 569-612.

Patron items: managed-settings gaps; box patching; none for opus B till the forge works.

Next (s182):
1. W-770 (cross-spawn fix): spec signed live (draft 4, ci/W-770-spec-1.log) and Sol spec review r2 PASS (ci/W-770-spec-2.log); branched c4d47d18 on opus/W-770 over local master 97229f6b (records commit: D-290 am.2, D-289 am.1, L-413..L-423, W-770, queue E2: W-770); worktree .worktrees/W-770, reached by absolute path from the main checkout — never EnterWorktree (Patron s184: a worktree-isolated session prompts for permission on every cross-tree call). s183: probe, then ready -> reds perform -> handoff -> light gates -> Sol build review -> gh-standin/run-review-next.sh -> ci --opus -> Patron merges one sha (carries the records). Plan: current-state update 715.
2. Then W-771 (producer git identity, D-292 B/P3): agent-workspace.sh writes a repo-local producer id; D-292 E rank: above W-761; greenlit s186, not yet branched.
2b. W-779 (feature, M8/3, D-299): per-file light-gate cap (next-review.test.ts 1800 s) in light-gates.ts; unblocks W-774's light gates, then W-622; built on opus/W-779 (bridged clone), Sol build review r1 FAILED 12-03 (2 S1: light-gates.ts:170 non-ETIMEDOUT status 124; :61 manifest entry identical to the generated command), recorded at ce6fd241; route by the engineering-architect (cause spec, w779-r1-route-2101): architect brief revision 3, Sol spec delta review, builder fix, fix census, light gates, Sol r2.
2c. W-781 (bug, ops, M8/2): codex-ro quiet check ignores usage/ and the seat kit folder; code on W-751's branch; greenlit 12-02, not yet branched.
3. Then W-774 (bug, M8/3): Codex adapter stub in next-review.test.ts (W-274-b1) stalls ~35min under full-suite load, passes alone in 70s; evidence ~/.bisellium-evidence/w761-ci-2008, w761-ci3-2015, w761-131, route 2012; no known-failure waiver; greenlit s187, not yet branched.
3b. W-780 (subtask of W-739, M7/2, D-299): cut per-row next spawns in next-review.test.ts; branches after W-774 merges; greenlit 12-02, not yet branched.
3c. W-783 (task, qa, M7/2, D-076 D, route w779-r1-route-2097 Q3): spec-review prompt gains promise-rejector agreement and key-collision questions, plus a check rule for 'never <v>' kills; cause fix for W-779 r1's two recurrent S1 classes; owner qa-lead; high; greenlit 12-03, not yet branched.
4. Then W-761 rebases on W-770's merge and renews gates, review, ci (kit 1972 run.sh); stay in the main checkout and reach it by absolute path — never EnterWorktree (Patron s184) — after W-770 exits. Ci attempts 2-3 failed on the 45m tests cap (test 131 stall); waits on W-774.
5. Then W-776 (bug, M8/2, D-294 c): gate timeout kill reaches only the direct child, process-group kill (index.ts:173-176); ops-lead; below W-761, above W-772; greenlit s188, not yet branched.
5b. Then W-772 (process opus, D-292 C): branch-base refusal, next-cap hold, kit generation, path-ratio reporting; D-292 E rank: below W-761, above W-773; greenlit s186, not yet branched.
6. Then W-773 (light lane, D-292 A/P1): reduced gates for tests-only/lockfile-only opera; D-292 E rank: last; greenlit s186, not yet branched.
7. Then W-775 (feature, M8/2): new opus auto-greenlights at filing unless held, D-186 item 1 as amended by D-293 in code (meet 2011 item 3c, 5-0); below W-773, above W-739; greenlit s187, not yet branched.
8. Then W-763, W-751 (D-289 order); stay in the main checkout and reach each by absolute path — never EnterWorktree (Patron s184) — after its branch.
8b. W-777 (subtask of W-622, engineering): opus clones slice 2, scratch trees and worktree readers; W-778 (subtask of W-622, ops): opus clones slice 3, boot probe, npm, git guard, bridge scripts retire; both D-298 am.1 (route 2048); W-777 E2 directly after W-622, ahead of W-770, W-778 after W-622; both greenlit 12-02, not yet branched.
8d. W-782 (bug, M3/2, meet 2093 Q2): review hold fires on records-only conflicts (next.ts:1585) and reads a stale origin/master (:1573); below W-774 and W-622; greenlit 12-03, not yet branched.
Greenlit (pending): W-074 W-157 W-169 W-183 W-185 W-242 W-245 W-254 W-261 W-280 W-281 W-283 W-289 W-290 W-301 W-304 W-308 W-331 W-332 W-349 W-363 W-372 W-374 W-375 W-380 W-383 W-393 W-394 W-395 W-399 W-400 W-401 W-414 W-429 W-431 W-432 W-434 W-439 W-440 W-453 W-455 W-458 W-460 W-464 W-467 W-469 W-470 W-471 W-476 W-478 W-480 W-616 W-617 W-618 W-619 W-620 W-621 W-622 W-520 W-521 W-522 W-623 W-624 W-625 W-626 W-627 W-628 W-629 W-630 W-631 W-632 W-633.
W-286 W-291 W-324 W-356 W-378 W-391 W-437 W-481 W-482 W-488 W-500 W-503 W-504 W-506 W-507 W-510 W-511 W-513 W-514 W-516 W-518 W-519 W-529 W-531 W-532 W-533 W-534 W-535 W-536 W-537 W-538 W-539 W-540 W-544 W-545 W-546 W-548 W-549 W-550 W-551 W-553 W-554 W-555 W-556 W-557 W-559 W-560 W-561 W-564 W-565 W-566 W-567 W-569 W-570 W-574 W-575 W-576 W-577 W-578 W-579 W-580 W-581 W-582 W-583 W-584 W-585 W-586 W-587 W-588 W-590 W-591 W-592 W-593 W-594 W-595 W-596 W-597 W-598 W-599 W-600 W-601 W-602 W-603 W-605 W-606 W-607 W-609 W-610 W-611 W-612 W-613 W-614 W-615 W-644.
W-636, W-662, W-665, W-681/W-682.
11-14..16: W-646 W-649 W-650 W-651 W-652 W-653 W-654 W-656 W-657 W-658 W-659 W-663 W-667 W-668 W-670 W-671 W-672 W-673 W-675 W-676 W-677 W-678 W-679 W-680.
11-17: W-284 W-051 W-683 W-684 W-685 W-686 W-687 W-688 W-689 W-690 W-691 W-692 W-693 W-694 W-695 W-696 W-697 W-698 W-700.
11-21: W-709. 11-23: W-716 W-717 W-718 W-720 W-721 W-722. 11-24: W-725 W-727 W-730; lifted (D-275): W-249 W-068. 11-25: W-735 W-738 W-739 W-740 W-741 W-742 W-743. 11-26: W-749 W-724 W-726.
11-27: W-092 W-148 W-202 W-216 W-285 W-294 W-295 W-321 W-329 W-357 W-359 W-367 W-385 W-387 W-388 W-389 W-397 W-441 W-447 W-475 W-515 W-524 W-634 W-637 W-638 W-639 W-640 W-641 W-642 W-643 W-674 W-701 W-703 W-705 W-706 W-707 W-708 W-710 W-711 W-713 W-715 W-719 W-728 W-729 W-731 W-732 W-733 W-734 W-736 W-737 W-744 W-745 W-746 W-747 W-748 W-752 W-753 W-754 W-755 W-756 W-758. 11-28: W-750 W-761. 11-29: W-762. 11-30: W-763 W-764 W-765 W-766 W-767 W-768 W-769. 12-01: W-770. 12-02: W-777 W-778 W-781.
