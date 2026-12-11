---
kind: guide
owner: producer
tier: reference
review: 2026-12-18
kill: when every item here is enforced by a lex clause or a check rule
---

# Session handoff

Current state only, after CLAUDE.md. Rules: lex `production.md`.

## Boot (every fresh session, before any dispatch)

1. Read lex `studio/leges/production.md` §1-§8, §10-§11; SessionStart injects §9 and runbook once `bisellium` is at master.
2. Run: `bash scripts/agent-workspace.sh verify --inside`; `npm run -s bisellium -- next --all --studio studio --repo .` (read-only); `git status --short`; `node ~/.bisellium-evidence/handoff-check.mjs .`.
3. Roles. `ladder-runner` runs every record write (`next --perform`, `verdict`, `review`, `red`, `ready`, `done`, `branch`, `merge`); guard (W-364) refuses main-thread ladder writes, §9 step 0 too (lex fix owed). Engineering: Sonnet builders, Opus 5.5 architect, Codex `gpt-5.6-sol` review (D-066 C, D-072). `kind: ui`: Codex Sol drafts/signs, Opus 5.5 reviews spec, Codex `gpt-5.6-terra` builds; `next` names build reviewer (D-150 C). `clerk` edits text only.
4. Known traps (line opens `Standing:` or `Until W-<n>:`, its retiring opus; max 12; `check` refuses a done opus's line):
- Until W-631: build-review prints no model/prompt; `run --sella builder --opus` fails ci (fresh clone: no node_modules/audit/master ref); `run --sella producer --no-worktree … ci --opus <id>` works after `npm ci --cache ~/.bisellium-evidence/npm-cache`; branch-only opus packet/verdict/review print main studio (use clone's); runner write passes classifier only if in brief.
- Standing: `next` may hold a signature/red on stale handover: `npm run -s bisellium -- handoff --opus <id> --sella producer --next … --studio <worktree>/studio`, commit it. Every record write (incl. builder `red`) needs `next` first, same head. Spec signature findings: `n. advisory — … — check: …` or `No findings`.
- Standing: ui master `verify` runs on worktree `verify/<id>-<date>` at master, logs land by records PR; kit ~/.bisellium-evidence/ui-verify-1104/run.sh <opus> <base> <tag> (W-364); main studio takes failed records; dirty tree refused; 3 heavy-job slots; no master move during. design_digest = opus `currentDesign`, never review log's.
- Standing: GitHub flagged (D-289): no push/land/PR. Records land by a kept `commit.sh` (model commit-meet2502-2509) a ladder-runner runs after `npm run -s check -- studio --repo .`, as `bisellium-producer`, never `-c user.*`. A signed unbranched spec leaves `??` files in main: review kits pin main's status line by line. Branch rung: Patron's `! ~/.bisellium-evidence/gh-standin/run-branch.sh <id>` (D-290); `/srv` merge-kit steps run as patron on the box, never `!` (L-436). Main source dirs read-only: ci in a clone; clone performs take absolute main `--studio`/`--repo` (kit-2438).
- Until W-622: after a branch, BEFORE ready: ladder-runner runs `worktree-bridge-meet-2042/bridge.sh <id>`, then `fetchback.sh` after a clone commit.
- Standing: QUIET RULE (L-444): during a codex-ro seat no write under the evidence dir except `usage/` and the kit folder (current-state.md included), none in main, no `next`; write state, wait 130 s, dispatch. A runner never stops a chain; read `chain.rc` first (L-445). codex-ro needs `NODE_OPTIONS=--max-old-space-size=6144` till the walk fix. `next <id>` takes `--budget 400000` (L-446). A brief's `## Out of scope` heading stays bare or the sign voids. Kit numbers: one counter, next free in current-state.md; never rerun in a kit folder. `verify --inside` FAILs its GitHub rows: expected.
- Standing: build verdict `## Earlier findings` names only previous round; Ruling never pairs with it. Spec review ≤2 rounds. Fresh reviewer/ui-lead session needs `--session-reason`; ui-lead verdict after revise needs `## Earlier findings` (W-410-spec/ui-input-6-reissue.sh). Subagent refused on kept record script stops, reports.
- Standing: `--expect pr --body-file` takes file under repo or `$TMPDIR`; `--expect spec` is two performs; tracked main edits block spec/merge performs: `git stash push -m <tag> -- <paths>`, rerun, `git stash apply <sha>`; drop stash only by sha, after kept script shows tree/master changes. Tracked record edits don't stay in main (guard refuses); land now. `next` naming `git -C <main> pull --ff-only origin master` means run it; no spec review while stashes main.
- Until W-283: publish refused for newer live version: read live page, merge, publish; status republish reads whole saved live page. Done reads certify's certificate from its check run, else artifact host (named once if refused).
- Until W-371: Codex UI builder gets `-c 'sandbox_workspace_write.writable_roots=["<evidence dir>"]'`, edits only; ladder-runner commits, takes `next`, records each red. `worktree add -b` needs `--no-track`.
- Standing: Codex UI builder runs `codex-passes/ui-run.sh`; sandboxed `claude -p` reviewer can't be resumed: reissue shape refusal in fresh session. Brief spells record writes `npm run -s bisellium -- …`, never bare `bisellium`; run ~/.bisellium-evidence/declared-reds-check.mts <brief> <id> before any sign. Codex (Claude sandbox) workspace-write: `-c sandbox_workspace_write.exclude_slash_tmp=true`; read-only: codex-ro, never plain `codex exec`; census by hand.
- Standing: launch timer off (s148); every session Patron-opened. Session waiting on Patron asks in current-state.md, push-notifies once, continues other lanes, never decides Patron-only call. Long steps: background call + exit file, until-loop wait.
5. Standing until their opus lands:
- D-085 F: fix census + daily retro.
- D-258 (11-22): W-667 proof buttons, no signer; passkey W-716.
- D-262 (11-22): spec signer, UI-ruling holder; qa-lead routes.
- D-269 (11-23): qa-lead row/reviewer via PR #1399; W-720 halted.
- D-278/D-279 (11-26): W-742 halted till W-743 pt B merges.
- D-281 (11-27): trust anchor, folder to guard; W-726 rev7.
- D-282 (11-27, am. 11-29): W-739 slice 1 order, bar, glob.
- D-283 (11-27): wind-down 250k; guard holds 200k.
- D-284 (11-28): forge to Forgejo (tailnet); GH/Codeberg mirrors.
- D-285 (11-28/29): CI on box, bar ~40min. No laptop: evidence lost.
- D-288 (11-30): W-751 keeps 10 behaviours, dissent.
- w751-cap-meet-1937 (11-30): no 3rd W-751 spec round; rows to W-763.
- D-289 am.22-24: W-520 slice 1, before W-751, slices W-799-W-803; W-804 after W-795, W-805 after W-791; W-806, W-807 after W-804.
- D-290 (12-01): gh stand-in at branch rung, till W-769.
6. Kept models: architect brief ~/.bisellium-evidence/architect-dispatch-model.md; builder brief `studio/prompts/builder-brief.md` (model: builder-brief-model.md); spec review `studio/prompts/spec-review.md` via spec-review-d076/rn-run.sh <ID> (no packet: W-241-specreview/r8/run.sh); checkpoint checkpoint-w608.py (row 236); daily retro kit dr-lane/run.sh (refuses, see Owed); usage usage/usage-reading.sh <label>.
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

D-233: interim rank (superseded W-183/W-529/W-250); heavy jobs take the `heavy.lock` flock; UI never pauses.

Lanes: `next --all`. Progress: ~/.bisellium-evidence/current-state.md (updates 1375 on); older: current-state-archive-2026-12-11.md beside it.

Sol reviews: interim host /opt/bisellium-interim (D-270 s154); verdicts provisional till land.

Records PR (post-forge): archive updates 569-612.

Patron items: `! ~/.bisellium-evidence/gh-standin/run-branch.sh W-795` (asked s267); unanswered: /opt/bisellium hand patch for 250k + W-758 re-scope (1312), qa-lead audit ownership (1269), lex production.md:123 repo-local identity (1275); managed-settings gaps; box patching.

Owed filings: kit never run (1242, 1249c): W-381 kill-rule fix, `next` proves read-only holds before first write (L-434, L-439), W-466 gate summary (L-443), W-580 re-rank after W-763, W-771 record line; D-289 amendment "Subject in body" (1243); identity fix (w786-identity-route-2432); hermeticity (1155, 1162); census kept-script refusal + sweep (1147, 1154); merge-kit "as patron, no `!`" line (1348); daily retro waits on W-807; 12-04..12-10 run as one span retro.

Owed meets: codexro-walk-meet-2429, zero-hand-steps-meet-2434: qa seat absent, no collated.md (1262, 1274, 1278-1286); meet 2442 follow-ups (1297, 1302): wider ops opus, ENOENT ruling, W-781 amend (w781-draft-2446), body-amend gap, Patron items. Lessons unfiled: 1253 1255 1259 1266 1287 1299 1331 1332 1338 1350 1354 1358 1365.

Owed work: W-783 parts (routes 2493, 2498, 2500; meet 2502 item 3); code audit audit-2431 36/251 (1267-1271, 1314); W-798 measuring kit + spec (1324, 1337); W-780 spec; W-751 scope amend, stage 1 rev 10 w751-draft-2439 (1294, 1320, 1328); box-measure-2387 never run (1200); W-739/W-756 stage 2 (1181-1186); D-192 watch W-795/W-520 branch (1368).

Next (s270; not branched unless said):
1. D-289 am.22-24: ten done (W-770, W-761, W-779, W-774, W-784, W-793, W-794, W-786, W-792 ex-W-787, W-797); order W-763 (parked at f343e668 till W-795 lands, then round 3 kit), W-795, W-804, W-806, W-807, W-798, W-520, W-751, W-781, W-780, W-799, W-802, W-801, W-800, W-796, W-790, W-803, W-791, W-805.
2. Also greenlit; rank and scope in queue.yml: W-771, W-783, W-785, W-776, W-772, W-773, W-775, W-777, W-778, W-782.
Greenlit (pending): W-074 W-157 W-169 W-183 W-185 W-242 W-245 W-254 W-261 W-281 W-283 W-289 W-290 W-301 W-304 W-308 W-331 W-332 W-349 W-363 W-372 W-374 W-380 W-383 W-394 W-395 W-399 W-400 W-401 W-414 W-429 W-431 W-432 W-434 W-439 W-440 W-453 W-455 W-458 W-460 W-464 W-469 W-470 W-476 W-478 W-480 W-616 W-617 W-618 W-620 W-621 W-622 W-520 W-521 W-522 W-623 W-624 W-625 W-626 W-627 W-628 W-631 W-632.
W-286 W-291 W-324 W-356 W-378 W-391 W-437 W-481 W-482 W-500 W-506 W-510 W-511 W-513 W-514 W-516 W-518 W-519 W-529 W-534 W-535 W-536 W-537 W-540 W-544 W-545 W-548 W-549 W-551 W-553 W-554 W-555 W-556 W-557 W-559 W-560 W-561 W-564 W-565 W-567 W-569 W-570 W-574 W-575 W-577 W-578 W-579 W-580 W-581 W-584 W-585 W-587 W-588 W-590 W-593 W-594 W-595 W-596 W-597 W-598 W-599 W-600 W-602 W-605 W-606 W-607 W-609 W-611 W-612 W-613 W-615 W-644.
W-636, W-662, W-665, W-681/W-682.
11-14..16: W-646 W-649 W-650 W-651 W-652 W-653 W-654 W-656 W-657 W-658 W-659 W-663 W-667 W-668 W-670 W-672 W-676 W-677 W-678 W-679 W-680.
11-17: W-284 W-051 W-683 W-684 W-685 W-686 W-687 W-688 W-689 W-690 W-691 W-692 W-693 W-694 W-695 W-696 W-698.
11-21: W-709. 11-23: W-716 W-717 W-718 W-721 W-722. 11-24: W-725; lifted (D-275): W-249 W-068. 11-25: W-739 W-740 W-742 W-743. 11-26: W-749 W-724 W-726.
11-27: W-092 W-148 W-202 W-216 W-285 W-294 W-295 W-321 W-329 W-357 W-359 W-367 W-385 W-387 W-388 W-389 W-397 W-441 W-447 W-475 W-515 W-524 W-634 W-637 W-638 W-639 W-640 W-641 W-642 W-643 W-674 W-701 W-703 W-705 W-706 W-707 W-708 W-710 W-711 W-713 W-715 W-719 W-728 W-729 W-731 W-732 W-733 W-734 W-736 W-737 W-744 W-745 W-746 W-747 W-748 W-752 W-753 W-754 W-755 W-756 W-758. 11-28: W-750. 11-29: W-762. 11-30: W-763 W-764 W-765 W-766 W-767 W-768 W-769.
12-02: W-777 W-778 W-781. 12-04: W-788. 12-05: W-789. 12-06: W-790 W-791. 12-10: W-795 W-796 W-797 W-798. 12-11: W-799 W-800 W-801 W-802 W-803 W-804 W-805 W-806 W-807.
