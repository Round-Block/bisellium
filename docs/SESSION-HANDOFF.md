---
kind: guide
owner: producer
tier: reference
review: 2026-12-22
kill: when every item here is enforced by a lex clause or a check rule
---

# Session handoff

Current state only, after CLAUDE.md. Rules: lex `production.md`.

## Boot (every fresh session, before any dispatch)

1. Read lex `studio/leges/production.md` §1-§8, §10-§11; SessionStart injects §9, runbook once `bisellium` is at master.
2. Run: `bash ~/.bisellium-evidence/boot/boot.sh <sN>` (verify, lane table, status, handoff check against boot/known-fail.txt; GREEN, or only the new rows).
3. Roles. `ladder-runner` runs every record write (`next --perform`, `verdict`, `review`, `red`, `ready`, `done`, `branch`, `merge`); guard (W-364) refuses main-thread ladder writes, §9 step 0 too (lex fix owed). Engineering: Sonnet builders, Opus 5.5 architect, Codex `gpt-6.2-sol` review (D-066 C, D-072, D-333). `kind: ui`: Codex Sol drafts/signs, Opus 5.5 reviews spec, Codex `gpt-6.1-terra` builds; `next` names build reviewer (D-150 C, D-333). `clerk` edits text only.
4. Known traps (line opens `Standing:` or `Until W-<n>:`, retiring opus; max 12; `check` refuses done opus's line):
- Until W-631: build-review prints no model/prompt; `run --sella builder --opus` fails ci (fresh clone); `run --sella producer --no-worktree … ci --opus <id>` ok after `npm ci --offline --cache ~/.bisellium-evidence/npm-cache`; branch-only packet/verdict/review: main studio (clone's); runner write passes classifier iff in brief; failed-review seat=`deciderOf`(production-architect); cause 1st line(L-580,L-582).
- Standing: `next` may hold signature/red on stale handover: `npm run -s bisellium -- handoff --opus <id> --sella producer --next … --studio <worktree>/studio`, commit it; after rebase: builder no-change handover L-531. Record writes need `next` first, same head. Spec findings: `n. advisory — … — check: …` or `No findings`.
- Standing: ui master `verify` runs on worktree `verify/<id>-<date>` at master, logs land by records PR; kit ~/.bisellium-evidence/ui-verify-1104/run.sh <opus> <base> <tag> (W-364); main studio takes failed records; dirty tree refused; 3 heavy-job slots; no master move during. design_digest = opus `currentDesign`, never review log's.
- Standing: /srv master, no agent route till cutover (D-340): no push/land/PR/fetch/sync pre-tip, bar the item-0 probe. Records land by `commit.sh` (ladder-runner, after check); ladder orders: kept run.sh, run once (L-567); commit kits: handoff-check 600s. Unbranched signed specs leave `??` files; kits pin status lines. Branch rung: `next <id>` under gh stand-in first, ask only if it names branch step alone; Patron `! ~/.bisellium-evidence/gh-standin/run-branch.sh <id>`; `/srv` merge-kit as patron, never `!` (L-436). Main read-only; ci in clone, absolute `--studio`/`--repo` (kit-2438).
- Until W-622: after branch, BEFORE ready: ladder-runner runs `worktree-bridge-meet-2042/bridge.sh <id>`, fetchback via ~/.bisellium-evidence/ladder-fetchback-guard-2899/B/guarded-fetchback.sh <kit> <id> only.
- Until W-751: no quiet wait (D-270 s306). Every Codex seat/review runs `bisellium codex-ro` with BISELLIUM_EVIDENCE_DIR=~/.bisellium-scratch/seat-root-<kit> (packet in, answer+receipt back, reviews add targeted hash: D-270 s305). Codex calls declare allowed_domains *.openai.com, chatgpt.com. Runner never stops chain; read `chain.rc` first (L-445). `next <id>` takes `--budget 400000` (L-446). `verify --inside` GitHub+guard rows FAIL, hook `sync: refused: PATRON_DIR`: expected till W-788. Handoff review: handoff-review-kit-3633/run.sh (gpt-6.1-terra). Codex: `--effort`.
- Standing: build verdict `## Earlier findings` names only previous round; Ruling never pairs with it. Sol spec review: 2 rounds/opus across revisions (D-302). Fresh reviewer/ui-lead session needs `--session-reason`; ui-lead verdict after revise needs `## Earlier findings` (W-410-spec/ui-input-6-reissue.sh). Subagent refused on kept record script stops, reports. fix-check perform: Patron's hand run (`npm --prefix <clone>`), never runner (W-833 removes it).
- Standing: `--expect pr --body-file` takes file under repo or `$TMPDIR`; `--expect spec` is two performs; tracked main edits block spec/merge performs: `git stash push -m <tag> -- <paths>`, rerun, `git stash apply <sha>`; drop stash only by sha, after kept script shows tree/master changes. Tracked record edits don't stay in main (guard refuses); land now. `next` naming `git -C <main> pull --ff-only origin master` means run it; no spec review while stashes main.
- Until W-283: publish refused if live newer: read live page, merge, publish; status republish reads whole saved live page. Done reads certify's certificate from its check run, else artifact host (named once if refused).
- Until W-371: Codex UI builder gets `-c 'sandbox_workspace_write.writable_roots=["<evidence dir>"]'`, edits only; ladder-runner commits, takes `next`, records each red. `worktree add -b` needs `--no-track`.
- Standing: Codex UI builder runs `codex-passes/ui-run.sh`; sandboxed `claude -p` reviewer can't resume: reissue shape refusal in fresh session. Brief spells record writes `npm run -s bisellium -- …`, never bare `bisellium`; run ~/.bisellium-evidence/declared-reds-check.mts <brief> <id> before any sign. Codex workspace-write: `-c sandbox_workspace_write.exclude_slash_tmp=true`; read-only: codex-ro, never plain `codex exec`; census by hand.
- Standing: launch timer off (s148); every session Patron-opened. Patron-wait: ask in current-state.md, push-notify once, continue other lanes; never decide Patron-only call. Long steps: bg call + exit file, until-loop wait.
5. Standing till their opus lands:
- D-085 F: fix census + daily retro.
- D-258: W-667 proof buttons, no signer; passkey W-716.
- D-262: spec signer, UI-ruling holder; qa-lead routes.
- D-269: qa-lead row/reviewer via PR #1399; W-720 halted.
- D-278/D-279: W-742 held till W-743 pt B merges.
- D-281: trust anchor, folder to guard; W-726 rev7.
- D-282: W-739 slice 1 order, bar, glob.
- D-283: 250k hold (auto-compact off, Patron 12-22) till W-518 slice 1; guard: master 200k, installed 300k.
- D-340 (amends D-284): GitHub main forge; Forgejo read-only.
- D-285: CI on box, bar ~40min. No laptop: evidence lost.
- D-288: W-751 keeps 10 behaviours, dissent.
- D-312: ui greenlit at filing; plain `greenlight`, never --auto, never Patron item (W-775).
- D-314: one process slot; chores max 2 files/50 lines; W-555 landed by 12-31, 2 product by 01-07.
- w751-cap-meet-1937: no 3rd W-751 spec round; rows to W-763.
6. Kept models: architect brief architect-dispatch-model.md; builder brief `studio/prompts/builder-brief.md`; spec review `studio/prompts/spec-review.md` as LIVE KIT (W-518 r5); checkpoint checkpoint-w608.py; daily retro dr-lane/run.sh (refuses); usage usage/usage-reading.sh <label>; done rung dones-w844-3446 (Patron prune between parts, till W-622); close-out `handoff-check.mjs --close .`; review handoff-review-kit/run.sh; meets meet-runner/run.sh.
7. Use `npm run -s bisellium --` (PATH `bisellium` stale). `next` cleanup may leave empty folder (W-227); never hand-delete. After a stray `cd` into `.worktrees/`, start a new process, not `/clear`. Agent clone ff after hand merge: Patron's `!` (till cutover).

## Artifacts

- Status: https://claude.ai/code/artifact/Rnk9m3UwfP9uexz57Zw37e
- Dossier: https://claude.ai/code/artifact/d70aefcf-d87a-4918-933f-cc7b58410d4c
- Architecture: https://claude.ai/artifact/WUBAJ9JceMAX5qEhgjoyuN
- Design direction: https://claude.ai/artifact/J6LGxy2T7V7M1x3F3CrT15
- UI canvas (Patron-editable): https://claude.ai/code/artifact/a2f1b828-4648-423b-bda8-f0bc2c77fb7f

## Queue

**D-234 (End state v1): 19 kept opera ranked by v1 walk step; else deferred (queue.yml).** v1 walk 1/9 green on master.

Filing (D-234): default lesson; own opus only if it blocks kept opus, recurs 3+, or Patron asks. Slot order: queue.yml (D-268).

D-233: interim rank; heavy jobs take `heavy.lock` flock; UI never pauses.

Lanes: `next --all`. Progress: ~/.bisellium-evidence/current-state.md.

Sol reviews: interim host /opt/bisellium-interim (D-270 s154) till W-751 (D-270 s306); verdicts provisional till land.

Patron items unanswered: managed-settings gaps; sitting 2560 "Patron-only"; D-281 "written as patron" (2585: D-300, ok till W-788 stage2); 2121: slot, boot cap, W-157 slice, W-817 lift, receipts key; archive retention+cost; veto windows D-319(+am.1)/320; installed guard at 300k (2166).

Owed filings: W-381 kill-rule; RO pre-write(L-434/439); W-466 gate(L-443); W-580 re-rank/W-763; W-771; W-813(L-469); rec-commit(2733/W-831); W-775 scope-ext(2733); W-825 amend(post-W-518); input-dom census(ops-lead,2745#4); cause-seat tbl; L-542/L-543(row/cache); D-313(W-381,W-518 s3); set-aside; retro OVERDUE; 3146 discharge/greenlit; W-157 child(3150); seat-window(L-568); next.ts halted-skip(3182); s367(W-844 refused,no carrier; L-490,L-577; W-414/W-249 title cap): state 2156; s372: W-414(L-610)/W-638, s373: W-717 appends await a verb; meet 3631: mirror->W-769, hosted-CI opus, W-823 amend.
Also owed (D-301, D-304, s305, s310 lists; W-781/W-820 retire-verb): state 2150; s406: state 2541; s407: state 2551; s408: state 2559. s409: state 2574. s410: 2585. s411: 2599.

Owed work: W-783 (routes 2493-2500, meet 2502); audit-2431 36/251; W-798 kit+spec; W-780 spec; W-739/W-756 stage2.

Next (s412):
0. Order (state 2604+; D-340): (1) W-860 round 1 ran: PASS, 4 advisories, NOT recorded (W-430 hold at 200k): order kit 3720's ladder-brief-record.md first (never next's review perform nor record-review.sh); (2) agent write probe, then Patron's cutover kit, asked once (meet 3721 collated.md); (3) records canary PR, W-860 lands by PR, patron-2 restore (D-339: 6 parked), 13 released.
1. Order: W-860, W-788, W-861, W-862, W-863, W-721; W-732; halt owed (meet 3721): W-764, W-849, W-852, W-848. Slot: W-799>W-856 (D-318/319), W-831 waits; W-801 behind W-732. E2: W-157, else W-074. E1 names W-860.
2. Frozen: W-843 W-835 W-836 W-837 W-838 W-839 W-840 W-833 W-841 W-763 W-773 W-750 W-767 W-754 W-781 W-825 W-807 W-808 W-812 W-813 W-798 W-809 W-811 W-751 W-824 W-822 W-780 W-802 W-801 W-800 W-796 W-790 W-803 W-791 W-805 W-814 W-815 W-816 W-818 W-826 W-827 W-828 W-832 W-829 W-830 W-831 W-817 W-810 W-789 W-518 W-520 W-771 W-785 W-776 W-772 W-775 W-777 W-778 W-854 W-855 W-787. Unranked: W-782 W-783.
Greenlit: W-169 W-183 W-185 W-242 W-245 W-254 W-261 W-281 W-283 W-289 W-290 W-301 W-304 W-308 W-331 W-332 W-349 W-363 W-372 W-374 W-380 W-383 W-394 W-395 W-399 W-400 W-401 W-414 W-429 W-431 W-432 W-434 W-439 W-440 W-453 W-455 W-458 W-460 W-464 W-469 W-470 W-476 W-478 W-480 W-616 W-617 W-618 W-620 W-621 W-622 W-521 W-522 W-623 W-624 W-625 W-626 W-627 W-628 W-631 W-632.
W-286 W-291 W-324 W-356 W-378 W-391 W-437 W-481 W-482 W-500 W-506 W-510 W-511 W-513 W-514 W-516 W-519 W-529 W-534 W-535 W-536 W-537 W-540 W-544 W-545 W-548 W-549 W-551 W-553 W-554 W-556 W-557 W-559 W-560 W-561 W-564 W-565 W-567 W-569 W-570 W-574 W-575 W-577 W-578 W-579 W-580 W-581 W-584 W-585 W-587 W-588 W-590 W-593 W-594 W-595 W-596 W-597 W-598 W-599 W-600 W-602 W-605 W-606 W-607 W-609 W-611 W-612 W-613 W-615 W-644.
W-636 W-662 W-665 W-681 W-682 W-646 W-649 W-650 W-651 W-652 W-653 W-654 W-656 W-657 W-658 W-659 W-663 W-667 W-668 W-670 W-672 W-676 W-677 W-678 W-679 W-680.
W-284 W-051 W-683 W-684 W-685 W-686 W-687 W-688 W-689 W-690 W-691 W-692 W-693 W-694 W-695 W-696 W-698.
W-709 W-716 W-717 W-718 W-722 W-725 W-249 W-068 W-739 W-740 W-742 W-743 W-749 W-724 W-726
W-092 W-148 W-202 W-216 W-285 W-294 W-295 W-321 W-329 W-357 W-359 W-367 W-385 W-387 W-388 W-389 W-397 W-441 W-447 W-475 W-515 W-524 W-634 W-637 W-638 W-639 W-640 W-641 W-642 W-643 W-674 W-701 W-703 W-705 W-706 W-707 W-708 W-710 W-711 W-713 W-715 W-719 W-728 W-729 W-731 W-733 W-734 W-736 W-737 W-744 W-745 W-746 W-747 W-748 W-752 W-753 W-755 W-756 W-758. W-762. W-765 W-766 W-768 W-769.
W-821 W-846 W-847 W-850 W-851 W-853 W-250 W-856 W-858 W-860 W-861 W-862 W-863
