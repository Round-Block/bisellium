---
author: producer
kind: daily
title: "Improvements tracker"
at: 2026-10-17T00:00:00Z
---
# Improvements tracker

Every process change since 2026-10-16, its expected saving and what the daily retro measured (D-076 F). The daily retro
(`~/.bisellium-evidence/retro-daily/retro.py`) appends a dated section below the table; the producer updates the
Measured and Status columns from it. Cycle = minutes from the first spec signature to done landed (D-075).

| Change | Decided | Landed | Expected | Measured | Status |
|---|---|---|---|---|---|
| D-074 seats are live settings (W-304 builds it) | 2026-10-17 | not built | no PR per seat change | not yet | queued (console group) |
| D-075 cycle minutes are the measure; one heavy job at a time | 2026-10-17 | PR 526 | speed made visible | baseline: W-302 199 min, W-303 425, W-214 ~495, W-264 ~300 | live |
| W-302 code-owner review covers seats and prompts | 2026-10-16 | PR 521 | safety, no minutes | n/a | done |
| W-303 brief admission refuses a whole-diff promise that forgets records | 2026-10-16 | PR 527 | fewer failed spec rounds | not yet | done |
| W-214 an opus closes in one records PR | 2026-10-17 | PR 530 | 10-15 min per opus | W-214 and W-264 closed with one done PR each | done |
| W-264 brief admission runs with no behaviour limit | 2026-10-17 | PR 531 | product fix (L-186) | n/a | done |
| W-306 architect signature cites a promise ledger | 2026-10-17 | PR 534 | fewer failed spec rounds | W-274 still failed 8 with a ledger | done; warning if 2 more opera fail on wording (D-076 D) |
| W-307 reader ledger | 2026-10-17 | halted | - | - | halted (D-076 D) |
| D-076 only real defects block; second spec review only after a design-changing defect | 2026-10-17 | this PR | ~20 min per opus | not yet | live |
| D-077 work state is a git record; W-299 queue.yml + next --all; W-308 timeline | 2026-10-17 | not built | no session note; cycle minutes from records | not yet | queued |
| W-305 fast lane for one-behaviour light briefs | 2026-10-17 | not built | ~35 min on a trivial opus | not yet | queued |
| W-179 split the slow test file | 2026-10-17 | not built | 60-70 min per opus | not yet | queued |
| W-259 one certify instead of mint plus verify | 2026-10-17 | part 1 done 2026-10-17 (#544, #546) | ~41 min per opus | done records certify, no local verify | parts 2, 3 queued as W-312, W-313 |
| W-292 the runner chains mint, review, PR and merge | 2026-10-17 | part 1 done 2026-10-17 (#540, #547) | 50-70 min idle per opus | used on W-259 and W-311 (mint, review, PR in one call) | remainder queued as W-310 |

## Daily retro

### 2026-10-16

| Opus | Cycle min | PR wait min | Failed rounds | Blockers by severity |
|---|---|---|---|---|
| W-302 | 174 | 24 | 1 | untagged 3 |
| W-303 | 425 | 293 | 1 | untagged 1 |

### 2026-10-17

| Opus | Cycle min | PR wait min | Failed rounds | Blockers by severity |
|---|---|---|---|---|
| W-214 | 521 | 50 | 0 |  |
| W-259 | 218 | 27 | 2 | S1 1, untagged 1 |
| W-264 | 296 | 19 | 2 | untagged 11 |
| W-274 | 162 | 25 | 2 | untagged 10 |
| W-292 | 511 | 24 | 1 | S1 2 |
| W-306 | 206 | 33 | 2 | untagged 5 |

### 2026-10-18

| Opus | Cycle min | PR wait min | Failed rounds | Blockers by severity |
|---|---|---|---|---|
| W-312 | 579 | 48 | 2 | S1 2, untagged 1 |
| W-314 | 98 | 24 | 0 |  |
| W-315 | 158 | 30 | 0 |  |
| W-316 | 205 | 24 | 1 | S1 1 |
| W-319 | 66 | 31 | 0 |  |

### 2026-10-19

| Opus | Cycle min | PR wait min | Failed rounds | Blockers by severity |
|---|---|---|---|---|
| W-178 | 11689 | 324 | 8 | S1 1, untagged 8 |
| W-322 | 173 | 34 | 2 | S2 2, untagged 1 |
| W-323 | 139 | 24 | 0 |  |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-178 | review | 3 | failed | 47 | tests×ruled-case-uncovered untagged |
| W-178 | review | 4 | failed | 76 | tests×ruled-case-uncovered untagged |
| W-178 | review | 5 | failed | 108 | tests×ruled-case-uncovered untagged |
| W-178 | review | 6 | passed | 11 |  |
| W-178 | review | 7 | passed | 23 |  |
| W-178 | review | 8 | passed | 230 |  |
| W-178 | spec | 11 | passed | 288 |  |
| W-178 | spec | 12 | passed | 5 |  |
| W-178 | spec | 13 | passed | 7 |  |
| W-178 | spec | 14 | passed | 5 |  |
| W-178 | spec | 15 | passed | 231 |  |
| W-178 | spec | 16 | passed | 3 |  |
| W-322 | review | 1 | failed | - | tests×ruled-case-uncovered S2, tests×ruled-case-uncovered S2 |
| W-322 | review | 2 | failed | 32 | spec×fix-opens-new-surface untagged |
| W-322 | review | 3 | passed | 49 |  |
| W-322 | spec | 1 | passed | - |  |
| W-322 | spec | 2 | passed | 5 |  |
| W-323 | review | 1 | passed | - |  |
| W-323 | spec | 1 | passed | - |  |
| W-323 | spec | 2 | passed | 6 |  |

- LOOP W-178 review: class tests×ruled-case-uncovered, rounds 1-4 (minutes since previous round: r1 -, r2 26, r3 47, r4 76)
- LOOP W-178 review: any class, rounds 1-5 (minutes since previous round: r1 -, r2 26, r3 47, r4 76, r5 108)

Classes in more than one opus, 2026-10-05..2026-10-19:
- class review×evidence-backfilled-or-absent seen in 2 opera: W-178, W-312
- class security×symlink-parent-write-escape seen in 2 opera: W-259, W-274
- class spec×input-domain-missing-or-unenforceable seen in 5 opera: W-274, W-292, W-306, W-312, W-316
- class spec×promise-unattainable-under-accepted-domain seen in 5 opera: W-264, W-274, W-293, W-302, W-312
- class tests×ruled-case-uncovered seen in 3 opera: W-178, W-292, W-322

### 2026-10-20

| Opus | Cycle min | PR wait min | Failed rounds | Blockers by severity |
|---|---|---|---|---|
| W-241 | 9904 | 21 | 2 | untagged 5 |
| W-268 | 232 | 19 | 1 | S1 1 |
| W-288 | 140 | 76 | 2 | S1 2 |
| W-297 | 121 | 19 | 1 | S1 1 |
| W-299 | 178 | 70 | 1 | S1 2 |
| W-313 | 107 | 30 | 0 |  |
| W-317 | 90 | 19 | 1 | S1 1 |
| W-330 | 84 | 19 | 1 | S1 1 |
| W-334 | 298 | 29 | 4 | S1 8 |
| W-335 | 200 | 19 | 1 | S1 1 |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-241 | review | 1 | passed | - |  |
| W-241 | spec | 5 | passed | 9785 |  |
| W-241 | spec | 6 | failed | 6 | spec×prose-contradiction-under-revision untagged, spec×promise-unattainable-under-accepted-domain untagged, spec×promise-unattainable-under-accepted-domain untagged |
| W-241 | spec | 7 | passed | 4 |  |
| W-241 | spec | 8 | passed | 2 |  |
| W-268 | review | 1 | passed | - |  |
| W-268 | spec | 1 | passed | - |  |
| W-268 | spec | 2 | failed | 94 | spec×promise-unattainable-under-accepted-domain S1 |
| W-268 | spec | 3 | passed | 11 |  |
| W-268 | spec | 4 | passed | 3 |  |
| W-268 | spec | 5 | passed | 48 |  |
| W-268 | spec | 6 | passed | 29 |  |
| W-288 | review | 1 | passed | - |  |
| W-288 | review | 2 | passed | 56 |  |
| W-288 | spec | 1 | passed | - |  |
| W-288 | spec | 2 | failed | 7 | spec×input-without-named-rejector S1 |
| W-288 | spec | 3 | passed | 17 |  |
| W-288 | spec | 4 | failed | 3 | spec×input-without-named-rejector S1 |
| W-297 | review | 1 | passed | - |  |
| W-299 | review | 1 | passed | - |  |
| W-299 | review | 2 | passed | 16 |  |
| W-299 | spec | 1 | passed | - |  |
| W-299 | spec | 2 | failed | 6 | spec×input-domain-missing-or-unenforceable S1, spec×promise-unattainable-under-accepted-domain S1 |
| W-299 | spec | 3 | passed | 16 |  |
| W-299 | spec | 4 | passed | 29 |  |
| W-313 | review | 1 | passed | - |  |
| W-317 | review | 1 | failed | - | tests×one-sided-bound-assertion S1 |
| W-317 | review | 2 | passed | 18 |  |
| W-317 | spec | 1 | passed | - |  |
| W-317 | spec | 2 | passed | 5 |  |
| W-330 | review | 1 | failed | - | tests×one-sided-bound-assertion S1 |
| W-330 | review | 2 | passed | 25 |  |
| W-330 | spec | 1 | passed | - |  |
| W-330 | spec | 2 | passed | 6 |  |
| W-334 | review | 1 | failed | - | mechanism×cycle-guard-not-propagated S1, mechanism×regex-metadata-counted-as-digits S1, mechanism×shadowed-global-treated-as-builtin S1 |
| W-334 | review | 2 | failed | 26 | mechanism×shadowed-global-treated-as-builtin S1 |
| W-334 | review | 3 | passed | 33 |  |
| W-334 | spec | 1 | passed | - |  |
| W-334 | spec | 2 | failed | 10 | spec×input-domain-missing-or-unenforceable S1, spec×input-domain-missing-or-unenforceable S1, spec×input-domain-missing-or-unenforceable S1 |
| W-334 | spec | 3 | passed | 31 |  |
| W-334 | spec | 4 | failed | 8 | spec×input-domain-missing-or-unenforceable S1 |
| W-334 | spec | 5 | passed | 191 |  |
| W-335 | review | 1 | failed | - | tests×ruled-case-uncovered S1 |
| W-335 | review | 2 | passed | 22 |  |
| W-335 | spec | 1 | passed | - |  |
| W-335 | spec | 2 | passed | 8 |  |
| W-335 | spec | 3 | passed | 120 |  |
| W-335 | spec | 4 | passed | 4 |  |

- LOOP W-334 review: class mechanism×shadowed-global-treated-as-builtin, rounds 1-2 (minutes since previous round: r1 -, r2 26)

Classes in more than one opus, 2026-10-06..2026-10-20:
- class review×evidence-backfilled-or-absent seen in 3 opera: W-178, W-179, W-312
- class security×symlink-parent-write-escape seen in 2 opera: W-259, W-274
- class spec×input-domain-missing-or-unenforceable seen in 8 opera: W-179, W-274, W-292, W-299, W-306, W-312, W-316, W-334
- class spec×promise-unattainable-under-accepted-domain seen in 8 opera: W-241, W-264, W-268, W-274, W-293, W-299, W-302, W-312
- class spec×prose-contradiction-under-revision seen in 2 opera: W-241, W-274
- class tests×one-sided-bound-assertion seen in 2 opera: W-317, W-330
- class tests×ruled-case-uncovered seen in 4 opera: W-178, W-292, W-322, W-335

### 2026-10-24

| Opus | Cycle min | PR wait min | Failed rounds | Blockers by severity |
|---|---|---|---|---|
| none done | | | | |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| none | | | | | |

- no loop

Classes in more than one opus, 2026-10-10..2026-10-24:
- class review×evidence-backfilled-or-absent seen in 8 opera: W-178, W-179, W-312, W-340, W-341, W-360, W-361, W-366
- class review×fail-open-on-malformed-records-patched-per-site seen in 5 opera: W-275, W-326, W-337, W-338, W-348
- class security×symlink-parent-write-escape seen in 2 opera: W-259, W-274
- class spec×fix-opens-new-surface seen in 3 opera: W-310, W-322, W-362
- class spec×input-domain-missing-or-unenforceable seen in 20 opera: W-179, W-274, W-292, W-299, W-305, W-306, W-310, W-312, W-316, W-334, W-337, W-338, W-339, W-340, W-348, W-358, W-362, W-369, W-376, W-377
- class spec×input-without-named-rejector seen in 3 opera: W-288, W-310, W-328
- class spec×promise-unattainable-under-accepted-domain seen in 15 opera: W-241, W-264, W-268, W-274, W-293, W-299, W-302, W-310, W-312, W-326, W-339, W-341, W-348, W-369, W-377
- class spec×prose-contradiction-under-revision seen in 2 opera: W-241, W-274
- class tests×one-sided-bound-assertion seen in 7 opera: W-310, W-317, W-328, W-330, W-360, W-369, W-377
- class tests×ruled-case-uncovered seen in 8 opera: W-178, W-292, W-322, W-335, W-336, W-337, W-350, W-376
- class tests×security-boundary-cases-uncovered seen in 2 opera: W-310, W-369
- class workflow×files-owned-boundary-exceeded seen in 2 opera: W-339, W-340

### 2026-10-29

| Opus | Cycle min | PR wait min | Failed rounds | Blockers by severity |
|---|---|---|---|---|
| W-407 | 2653 | 30 | 3 | S1 3 |
| W-454 | 268 | 49 | 1 | S1 1 |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-407 | review | 1 | failed | - | tests×tests-that-agree-with-the-bug S1 |
| W-407 | review | 2 | passed | 43 |  |
| W-407 | review | 3 | passed | 115 |  |
| W-407 | spec | 17 | passed | 279 |  |
| W-407 | spec | 18 | passed | 3 |  |
| W-407 | spec | 19 | passed | 2 |  |
| W-407 | spec | 20 | passed | 50 |  |
| W-450 | review | 1 | failed | - | tests×ruled-case-uncovered S1 |
| W-450 | review | 2 | failed | 81 | tests×ruled-case-uncovered S1 |
| W-450 | review | 3 | passed | 68 |  |
| W-450 | spec | 1 | passed | - |  |
| W-450 | spec | 2 | passed | 6 |  |
| W-450 | spec | 3 | passed | 131 |  |
| W-450 | spec | 4 | passed | 10 |  |
| W-454 | review | 1 | failed | - | tests×ruled-case-uncovered S1 |
| W-454 | review | 2 | passed | 123 |  |
| W-454 | spec | 1 | passed | - |  |
| W-454 | spec | 2 | passed | 46 |  |

- LOOP W-450 review: class tests×ruled-case-uncovered, rounds 1-2 (minutes since previous round: r1 -, r2 81)

Classes in more than one opus, 2026-10-15..2026-10-29:
- class review×evidence-backfilled-or-absent seen in 12 opera: W-178, W-179, W-312, W-340, W-341, W-360, W-361, W-366, W-406, W-415, W-417, W-425
- class review×fail-open-on-malformed-records-patched-per-site seen in 7 opera: W-275, W-326, W-337, W-338, W-348, W-403, W-404
- class security×symlink-parent-write-escape seen in 4 opera: W-259, W-274, W-418, W-423
- class spec×fix-opens-new-surface seen in 3 opera: W-310, W-322, W-362
- class spec×input-domain-missing-or-unenforceable seen in 24 opera: W-179, W-274, W-292, W-299, W-305, W-306, W-310, W-312, W-316, W-334, W-337, W-338, W-339, W-340, W-348, W-358, W-362, W-369, W-370, W-376, W-377, W-381, W-403, W-433
- class spec×input-without-named-rejector seen in 5 opera: W-288, W-310, W-328, W-416, W-418
- class spec×promise-unattainable-under-accepted-domain seen in 21 opera: W-241, W-264, W-268, W-274, W-293, W-299, W-302, W-310, W-312, W-326, W-339, W-341, W-348, W-355, W-369, W-377, W-379, W-398, W-407, W-417, W-425
- class spec×prose-contradiction-under-revision seen in 2 opera: W-241, W-274
- class tests×one-sided-bound-assertion seen in 10 opera: W-310, W-317, W-328, W-330, W-345, W-360, W-369, W-377, W-381, W-392
- class tests×ruled-case-uncovered seen in 12 opera: W-178, W-292, W-322, W-335, W-336, W-337, W-350, W-376, W-404, W-415, W-450, W-454
- class tests×security-boundary-cases-uncovered seen in 3 opera: W-310, W-369, W-379
- class workflow×files-owned-boundary-exceeded seen in 2 opera: W-339, W-340

### 2026-10-30

| Opus | Cycle min | PR wait min | Failed rounds | Blockers by severity |
|---|---|---|---|---|
| W-408 | 3461 | 1075 | 2 | S1 2, untagged 1 |
| W-409 | 977 | 39 | 3 | S1 3 |
| W-443 | 366 | 34 | 0 |  |
| W-444 | 210 | 40 | 2 | S1 2 |
| W-445 | 572 | 49 | 1 | S1 1 |
| W-446 | 543 | None | 0 |  |
| W-462 | 260 | 30 | 3 | S1 5 |
| W-466 | 80 | 45 | 0 |  |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-409 | review | 1 | failed | - | tests×tests-that-agree-with-the-bug S1 |
| W-409 | review | 2 | passed | 152 |  |
| W-443 | review | 1 | passed | - |  |
| W-443 | spec | 1 | passed | - |  |
| W-443 | spec | 2 | passed | 5 |  |
| W-444 | review | 1 | failed | - | tests×ruled-case-uncovered S1 |
| W-444 | review | 2 | passed | 34 |  |
| W-444 | spec | 1 | passed | - |  |
| W-444 | spec | 2 | failed | 25 | review×fail-open-on-malformed-records-patched-per-site S1 |
| W-444 | spec | 3 | passed | 45 |  |
| W-444 | spec | 4 | passed | 2 |  |
| W-446 | review | 1 | passed | - |  |
| W-446 | spec | 1 | passed | - |  |
| W-446 | spec | 2 | passed | 3 |  |
| W-462 | review | 1 | failed | - | spec×promise-unattainable-under-accepted-domain S1 |
| W-462 | review | 2 | passed | 91 |  |
| W-462 | spec | 3 | passed | 79 |  |
| W-462 | spec | 4 | failed | 3 | mechanism×replay-environment-not-pristine S1 |
| W-463 | review | 1 | failed | - | tests×ruled-case-uncovered S2 |
| W-463 | review | 2 | passed | 145 |  |
| W-463 | spec | 1 | passed | - |  |
| W-463 | spec | 2 | passed | 3 |  |
| W-463 | spec | 3 | passed | 7 | untagged untagged, untagged untagged |
| W-463 | spec | 4 | passed | 125 |  |
| W-463 | spec | 5 | passed | 3 |  |
| W-463 | spec | 6 | passed | 7 |  |
| W-463 | spec | 7 | passed | 136 |  |
| W-463 | spec | 8 | passed | 4 |  |
| W-463 | spec | 9 | passed | 11 |  |
| W-463 | spec | 10 | passed | 94 |  |
| W-463 | spec | 11 | passed | 4 |  |
| W-463 | spec | 12 | passed | 5 |  |
| W-466 | review | 1 | passed | - |  |
| W-466 | spec | 1 | passed | - |  |
| W-466 | spec | 2 | passed | 5 |  |
| W-474 | review | 1 | failed | - | interface×validation-order-masks-errors S1, tests×ruled-case-uncovered S1, tests×ruled-case-uncovered S1 |
| W-474 | review | 2 | failed | 75 | interface×validation-order-masks-errors S1 |
| W-474 | review | 3 | passed | 80 |  |
| W-474 | spec | 1 | passed | - |  |
| W-474 | spec | 2 | passed | 44 |  |
| W-474 | spec | 3 | passed | 129 |  |
| W-474 | spec | 4 | passed | 4 |  |

- LOOP W-474 review: class interface×validation-order-masks-errors, rounds 1-2 (minutes since previous round: r1 -, r2 75)

Classes in more than one opus, 2026-10-16..2026-10-30:
- class interface×validation-order-masks-errors seen in 2 opera: W-379, W-474
- class mechanism×replay-environment-not-pristine seen in 2 opera: W-360, W-462
- class review×evidence-backfilled-or-absent seen in 13 opera: W-178, W-179, W-312, W-340, W-341, W-360, W-361, W-366, W-406, W-415, W-417, W-425, W-430
- class review×fail-open-on-malformed-records-patched-per-site seen in 9 opera: W-275, W-326, W-337, W-338, W-348, W-403, W-404, W-430, W-444
- class security×symlink-parent-write-escape seen in 6 opera: W-259, W-274, W-418, W-423, W-430, W-461
- class spec×fix-opens-new-surface seen in 3 opera: W-310, W-322, W-362
- class spec×input-domain-missing-or-unenforceable seen in 28 opera: W-179, W-274, W-292, W-299, W-305, W-306, W-310, W-312, W-316, W-334, W-337, W-338, W-339, W-340, W-348, W-358, W-362, W-369, W-370, W-376, W-377, W-381, W-403, W-409, W-430, W-433, W-445, W-461
- class spec×input-without-named-rejector seen in 5 opera: W-288, W-310, W-328, W-416, W-418
- class spec×promise-unattainable-under-accepted-domain seen in 22 opera: W-241, W-264, W-268, W-274, W-293, W-299, W-302, W-310, W-312, W-326, W-339, W-341, W-348, W-355, W-369, W-377, W-379, W-398, W-407, W-417, W-425, W-462
- class spec×prose-contradiction-under-revision seen in 2 opera: W-241, W-274
- class tests×one-sided-bound-assertion seen in 10 opera: W-310, W-317, W-328, W-330, W-345, W-360, W-369, W-377, W-381, W-392
- class tests×ruled-case-uncovered seen in 15 opera: W-178, W-292, W-322, W-335, W-336, W-337, W-350, W-376, W-404, W-415, W-444, W-450, W-454, W-463, W-474
- class tests×security-boundary-cases-uncovered seen in 3 opera: W-310, W-369, W-379
- class tests×tests-that-agree-with-the-bug seen in 2 opera: W-407, W-409
- class workflow×files-owned-boundary-exceeded seen in 2 opera: W-339, W-340


### 2026-10-31

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| W-382 | 297 | 0 |  |
| W-468 | 1543 | 7 | S1 7 |
| W-472 | 1308 | 1 | S1 1 |
| W-473 | 472 | 1 | S1 1 |
| W-474 | 869 | 2 | S1 4 |
| W-477 | 305 | 3 | S1 4 |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-382 | review | 1 | passed | - |  |
| W-382 | spec | 1 | passed | - |  |
| W-382 | spec | 2 | passed | 5 |  |
| W-382 | spec | 3 | passed | 118 |  |
| W-382 | spec | 4 | passed | 2 |  |
| W-410 | review | 1 | passed | - |  |
| W-410 | spec | 1 | passed | - |  |
| W-410 | spec | 2 | passed | 3 |  |
| W-410 | spec | 3 | passed | 3 | untagged untagged, untagged untagged, untagged untagged |
| W-410 | spec | 4 | passed | 130 |  |
| W-410 | spec | 5 | passed | 3 |  |
| W-410 | spec | 6 | passed | 5 |  |
| W-410 | spec | 7 | passed | 27 |  |
| W-410 | spec | 8 | passed | 1 |  |
| W-410 | spec | 9 | passed | 2 |  |
| W-410 | spec | 10 | passed | 107 |  |
| W-410 | spec | 11 | passed | 5 |  |
| W-410 | spec | 12 | passed | 3 |  |
| W-459 | review | 1 | failed | - | review×shared-log-grammar-rejects-valid-records S1 |
| W-459 | review | 2 | passed | 161 |  |
| W-459 | spec | 1 | passed | - |  |
| W-459 | spec | 2 | failed | 108 | spec×promise-unattainable-under-accepted-domain S1, spec×input-domain-missing-or-unenforceable S1 |
| W-459 | spec | 3 | passed | 18 |  |
| W-459 | spec | 4 | passed | 1 |  |
| W-468 | review | 4 | passed | 1005 |  |
| W-468 | spec | 9 | failed | 617 | review×fail-open-on-malformed-records-patched-per-site S1 |
| W-472 | review | 2 | passed | 651 |  |
| W-473 | review | 1 | passed | - |  |
| W-473 | spec | 1 | passed | - |  |
| W-473 | spec | 2 | failed | 3 | tests×assertion-satisfied-by-the-wrong-cause S1 |
| W-473 | spec | 3 | passed | 4 |  |
| W-473 | spec | 4 | passed | 2 |  |
| W-473 | spec | 5 | passed | 236 |  |
| W-473 | spec | 6 | passed | 7 |  |
| W-477 | review | 1 | failed | - | mechanism×replay-environment-not-pristine S1 |
| W-477 | review | 2 | failed | 41 | mechanism×replay-environment-not-pristine S1, review×evidence-backfilled-or-absent S1 |
| W-477 | review | 3 | passed | 146 |  |
| W-477 | spec | 1 | passed | - |  |
| W-477 | spec | 2 | passed | 4 |  |
| W-477 | spec | 3 | passed | 135 |  |
| W-477 | spec | 4 | failed | 7 | mechanism×replay-environment-not-pristine S1 |
| W-477 | spec | 5 | passed | 7 |  |
| W-477 | spec | 6 | passed | 3 |  |
| W-477 | spec | 7 | passed | 23 |  |
| W-477 | spec | 8 | passed | 2 |  |

- LOOP W-477 review: class mechanism×replay-environment-not-pristine, rounds 1-2 (minutes since previous round: r1 -, r2 41)

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| W-477 | ci/W-477-tests-2b4071d9.log | gate×W-163 | W-163-b6 |

Classes in more than one opus, 2026-10-18..2026-10-31:
- class gate×tests seen in 2 opera: W-340, W-407
- class interface×validation-order-masks-errors seen in 2 opera: W-379, W-474
- class mechanism×replay-environment-not-pristine seen in 3 opera: W-360, W-462, W-477
- class review×evidence-backfilled-or-absent seen in 14 opera: W-178, W-179, W-312, W-340, W-341, W-360, W-361, W-366, W-406, W-415, W-417, W-425, W-430, W-477
- class review×fail-open-on-malformed-records-patched-per-site seen in 10 opera: W-275, W-326, W-337, W-338, W-348, W-403, W-404, W-430, W-444, W-468
- class security×symlink-parent-write-escape seen in 4 opera: W-418, W-423, W-430, W-461
- class spec×fix-opens-new-surface seen in 3 opera: W-310, W-322, W-362
- class spec×input-domain-missing-or-unenforceable seen in 25 opera: W-179, W-299, W-305, W-310, W-316, W-334, W-337, W-338, W-339, W-340, W-348, W-358, W-362, W-369, W-370, W-376, W-377, W-381, W-403, W-409, W-430, W-433, W-445, W-459, W-461
- class spec×input-without-named-rejector seen in 5 opera: W-288, W-310, W-328, W-416, W-418
- class spec×promise-unattainable-under-accepted-domain seen in 20 opera: W-241, W-268, W-299, W-310, W-326, W-339, W-341, W-348, W-355, W-369, W-377, W-379, W-398, W-407, W-417, W-425, W-459, W-462, W-468, W-472
- class tests×one-sided-bound-assertion seen in 10 opera: W-310, W-317, W-328, W-330, W-345, W-360, W-369, W-377, W-381, W-392
- class tests×ruled-case-uncovered seen in 14 opera: W-178, W-322, W-335, W-336, W-337, W-350, W-376, W-404, W-415, W-444, W-450, W-454, W-463, W-474
- class tests×security-boundary-cases-uncovered seen in 3 opera: W-310, W-369, W-379
- class tests×tests-that-agree-with-the-bug seen in 2 opera: W-407, W-409
- class workflow×files-owned-boundary-exceeded seen in 2 opera: W-339, W-340

#### Owed cause fixes

- OWED class gate×tests (W-340, W-407): no lesson of it names a greenlit cause-fix opus in addressed_by

### 2026-11-01

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| W-410 | 981 | 0 |  |
| W-411 | 603 | 0 |  |
| W-452 | 511 | 2 | S1 3 |
| W-459 | 799 | 2 | S1 3 |
| W-463 | 2727 | 1 | S2 1 |
| W-483 | 90 | 0 |  |
| W-489 | 314 | 5 | S1 5 |
| W-491 | 64 | 0 |  |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-411 | review | 1 | passed | - |  |
| W-411 | spec | 1 | passed | - |  |
| W-411 | spec | 2 | passed | 3 |  |
| W-411 | spec | 3 | passed | 102 | untagged untagged, untagged untagged, untagged untagged |
| W-411 | spec | 4 | passed | 18 |  |
| W-411 | spec | 5 | passed | 4 |  |
| W-411 | spec | 6 | passed | 4 | untagged untagged |
| W-411 | spec | 7 | passed | 21 |  |
| W-411 | spec | 8 | passed | 2 |  |
| W-411 | spec | 9 | passed | 11 |  |
| W-452 | review | 1 | failed | - | review×grandfathering-bypassed-on-resume S1 |
| W-452 | review | 2 | passed | 310 |  |
| W-452 | spec | 1 | passed | - |  |
| W-452 | spec | 2 | failed | 5 | spec×input-domain-missing-or-unenforceable S1, spec×promise-unattainable-under-accepted-domain S1 |
| W-452 | spec | 3 | passed | 32 |  |
| W-452 | spec | 4 | passed | 4 |  |
| W-483 | review | 1 | passed | - |  |
| W-483 | spec | 1 | passed | - |  |
| W-483 | spec | 2 | passed | 4 |  |
| W-487 | review | 1 | failed | - | tests×tests-that-agree-with-the-bug S1, tests×one-sided-bound-assertion S1, tests×one-sided-bound-assertion S1 |
| W-487 | review | 2 | failed | 249 | workflow×files-owned-boundary-exceeded S1 |
| W-487 | review | 3 | passed | 98 |  |
| W-487 | spec | 1 | passed | - |  |
| W-487 | spec | 2 | passed | 102 |  |
| W-487 | spec | 3 | passed | 4 | untagged untagged, untagged untagged, untagged untagged |
| W-487 | spec | 4 | passed | 21 |  |
| W-487 | spec | 5 | passed | 3 |  |
| W-487 | spec | 6 | passed | 8 | untagged untagged |
| W-487 | spec | 7 | passed | 7 |  |
| W-487 | spec | 8 | passed | 2 |  |
| W-487 | spec | 9 | passed | 4 |  |
| W-487 | spec | 10 | passed | 14 |  |
| W-487 | spec | 11 | passed | 8 |  |
| W-487 | spec | 12 | passed | 2 |  |
| W-487 | spec | 13 | passed | 394 |  |
| W-487 | spec | 14 | passed | 1 |  |
| W-487 | spec | 15 | passed | 2 |  |
| W-489 | review | 1 | failed | - | spec×promise-unattainable-under-accepted-domain S1 |
| W-489 | review | 2 | failed | 28 | spec×promise-unattainable-under-accepted-domain S1 |
| W-489 | review | 3 | failed | 72 | spec×promise-unattainable-under-accepted-domain S1 |
| W-489 | review | 4 | passed | 37 |  |
| W-489 | spec | 1 | passed | - |  |
| W-489 | spec | 2 | failed | 7 | spec×input-without-named-rejector S1 |
| W-489 | spec | 3 | passed | 169 |  |
| W-489 | spec | 4 | failed | 3 | spec×input-without-named-rejector S1 |
| W-489 | spec | 5 | passed | 66 |  |
| W-491 | review | 1 | passed | - |  |
| W-491 | spec | 1 | passed | - |  |
| W-491 | spec | 2 | passed | 4 |  |
| W-492 | review | 1 | failed | - | review×shared-log-grammar-rejects-valid-records S1 |
| W-492 | review | 2 | passed | 93 |  |
| W-492 | spec | 1 | passed | - |  |
| W-492 | spec | 2 | passed | 3 |  |
| W-494 | review | 1 | passed | - |  |
| W-494 | spec | 1 | passed | - |  |
| W-494 | spec | 2 | passed | 1 |  |
| W-494 | spec | 3 | passed | 3 |  |
| W-494 | spec | 4 | passed | 64 |  |
| W-494 | spec | 5 | passed | 3 |  |
| W-494 | spec | 6 | passed | 52 |  |
| W-494 | spec | 7 | failed | 4 | spec×promise-unattainable-under-accepted-domain untagged |
| W-494 | spec | 8 | passed | 4 |  |
| W-494 | spec | 9 | passed | 1 |  |

- LOOP W-489 review: class spec×promise-unattainable-under-accepted-domain, rounds 1-2 (minutes since previous round: r1 -, r2 28)
- LOOP W-489 review: any class, rounds 1-3 (minutes since previous round: r1 -, r2 28, r3 72)

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| W-463 | ci/W-463-tests-38970776.log | gate×W-339 | W-339-b1 |

Classes in more than one opus, 2026-10-19..2026-11-01:
- class gate×tests seen in 2 opera: W-340, W-407
- class interface×validation-order-masks-errors seen in 2 opera: W-379, W-474
- class mechanism×replay-environment-not-pristine seen in 3 opera: W-360, W-462, W-477
- class review×evidence-backfilled-or-absent seen in 12 opera: W-179, W-340, W-341, W-360, W-361, W-366, W-406, W-415, W-417, W-425, W-430, W-477
- class review×fail-open-on-malformed-records-patched-per-site seen in 10 opera: W-275, W-326, W-337, W-338, W-348, W-403, W-404, W-430, W-444, W-468
- class review×shared-log-grammar-rejects-valid-records seen in 2 opera: W-459, W-492
- class security×symlink-parent-write-escape seen in 4 opera: W-418, W-423, W-430, W-461
- class spec×fix-opens-new-surface seen in 3 opera: W-310, W-322, W-362
- class spec×input-domain-missing-or-unenforceable seen in 25 opera: W-179, W-299, W-305, W-310, W-334, W-337, W-338, W-339, W-340, W-348, W-358, W-362, W-369, W-370, W-376, W-377, W-381, W-403, W-409, W-430, W-433, W-445, W-452, W-459, W-461
- class spec×input-without-named-rejector seen in 6 opera: W-288, W-310, W-328, W-416, W-418, W-489
- class spec×promise-unattainable-under-accepted-domain seen in 23 opera: W-241, W-268, W-299, W-310, W-326, W-339, W-341, W-348, W-355, W-369, W-377, W-379, W-398, W-407, W-417, W-425, W-452, W-459, W-462, W-468, W-472, W-489, W-494
- class tests×one-sided-bound-assertion seen in 11 opera: W-310, W-317, W-328, W-330, W-345, W-360, W-369, W-377, W-381, W-392, W-487
- class tests×ruled-case-uncovered seen in 14 opera: W-178, W-322, W-335, W-336, W-337, W-350, W-376, W-404, W-415, W-444, W-450, W-454, W-463, W-474
- class tests×security-boundary-cases-uncovered seen in 3 opera: W-310, W-369, W-379
- class tests×tests-that-agree-with-the-bug seen in 3 opera: W-407, W-409, W-487
- class workflow×files-owned-boundary-exceeded seen in 3 opera: W-339, W-340, W-487

#### Owed cause fixes

- OWED class gate×tests (W-340, W-407): no lesson of it names a greenlit cause-fix opus in addressed_by

### 2026-11-02

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| W-412 | 455 | 1 | S1 1 |
| W-487 | 1430 | 2 | S1 4 |
| W-492 | 737 | 1 | S1 1 |
| W-493 | 541 | 0 |  |
| W-494 | 706 | 1 | untagged 1 |
| W-495 | 615 | 4 | S1 5 |
| W-497 | 114 | 0 |  |
| W-498 | 364 | 3 | S1 3 |
| W-501 | 618 | 2 | S1 2 |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-412 | review | 1 | passed | - |  |
| W-412 | spec | 1 | passed | - |  |
| W-412 | spec | 2 | failed | 4 | ui×reader-disagreement S1 |
| W-412 | spec | 3 | passed | 12 |  |
| W-412 | spec | 4 | passed | 2 |  |
| W-412 | spec | 5 | passed | 3 | untagged untagged |
| W-412 | spec | 6 | passed | 5 |  |
| W-412 | spec | 7 | passed | 2 |  |
| W-412 | spec | 8 | passed | 2 |  |
| W-412 | spec | 9 | passed | 114 |  |
| W-412 | spec | 10 | passed | 2 |  |
| W-412 | spec | 11 | passed | 4 |  |
| W-412 | spec | 12 | passed | 33 |  |
| W-412 | spec | 13 | passed | 2 |  |
| W-412 | spec | 14 | passed | 2 |  |
| W-493 | review | 1 | passed | - |  |
| W-493 | spec | 1 | passed | - |  |
| W-493 | spec | 2 | passed | 4 |  |
| W-493 | spec | 3 | passed | 5 |  |
| W-493 | spec | 4 | passed | 10 |  |
| W-493 | spec | 5 | passed | 2 |  |
| W-493 | spec | 6 | passed | 221 |  |
| W-495 | review | 1 | failed | - | tests×ruled-case-uncovered S1 |
| W-495 | review | 2 | failed | 35 | review×evidence-backfilled-or-absent S1 |
| W-495 | review | 3 | passed | 46 |  |
| W-495 | spec | 1 | passed | - |  |
| W-495 | spec | 2 | failed | 7 | spec×promise-unattainable-under-accepted-domain S1, spec×promise-unattainable-under-accepted-domain S1 |
| W-495 | spec | 3 | passed | 18 |  |
| W-495 | spec | 4 | passed | 226 |  |
| W-495 | spec | 5 | failed | 3 | spec×input-without-named-rejector S1 |
| W-495 | spec | 6 | passed | 220 |  |
| W-497 | review | 1 | passed | - |  |
| W-497 | spec | 1 | passed | - |  |
| W-497 | spec | 2 | passed | 5 |  |
| W-498 | review | 1 | failed | - | mechanism×identity-normalization-not-centralized S1 |
| W-498 | review | 2 | failed | 185 | mechanism×identity-normalization-not-centralized S1 |
| W-498 | review | 3 | passed | 75 |  |
| W-498 | spec | 1 | passed | - |  |
| W-498 | spec | 2 | failed | 6 | spec×promise-unattainable-under-accepted-domain S1 |
| W-498 | spec | 3 | passed | 26 |  |
| W-498 | spec | 4 | passed | 10 |  |
| W-498 | spec | 5 | passed | 214 |  |
| W-498 | spec | 6 | passed | 10 |  |
| W-501 | review | 1 | failed | - | tests×security-boundary-cases-uncovered S1 |
| W-501 | review | 2 | passed | 38 |  |
| W-501 | spec | 1 | passed | - |  |
| W-501 | spec | 2 | failed | 84 | spec×promise-unattainable-under-accepted-domain S1 |
| W-501 | spec | 3 | passed | 26 |  |
| W-501 | spec | 4 | passed | 2 |  |

- LOOP W-498 review: class mechanism×identity-normalization-not-centralized, rounds 1-2 (minutes since previous round: r1 -, r2 185)

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| W-487 | ci/W-487-tests-3263b289.log | gate×W-339 | W-339-b1 |
| W-494 | ci/W-494-tests-bebca299.log | gate×tests |  |

Classes in more than one opus, 2026-10-20..2026-11-02:
- class gate×W-339 seen in 2 opera: W-463, W-487
- class gate×tests seen in 3 opera: W-340, W-407, W-494
- class interface×validation-order-masks-errors seen in 2 opera: W-379, W-474
- class mechanism×replay-environment-not-pristine seen in 3 opera: W-360, W-462, W-477
- class review×evidence-backfilled-or-absent seen in 12 opera: W-340, W-341, W-360, W-361, W-366, W-406, W-415, W-417, W-425, W-430, W-477, W-495
- class review×fail-open-on-malformed-records-patched-per-site seen in 10 opera: W-275, W-326, W-337, W-338, W-348, W-403, W-404, W-430, W-444, W-468
- class review×shared-log-grammar-rejects-valid-records seen in 2 opera: W-459, W-492
- class security×symlink-parent-write-escape seen in 4 opera: W-418, W-423, W-430, W-461
- class spec×fix-opens-new-surface seen in 2 opera: W-310, W-362
- class spec×input-domain-missing-or-unenforceable seen in 24 opera: W-299, W-305, W-310, W-334, W-337, W-338, W-339, W-340, W-348, W-358, W-362, W-369, W-370, W-376, W-377, W-381, W-403, W-409, W-430, W-433, W-445, W-452, W-459, W-461
- class spec×input-without-named-rejector seen in 7 opera: W-288, W-310, W-328, W-416, W-418, W-489, W-495
- class spec×promise-unattainable-under-accepted-domain seen in 26 opera: W-241, W-268, W-299, W-310, W-326, W-339, W-341, W-348, W-355, W-369, W-377, W-379, W-398, W-407, W-417, W-425, W-452, W-459, W-462, W-468, W-472, W-489, W-494, W-495, W-498, W-501
- class tests×one-sided-bound-assertion seen in 11 opera: W-310, W-317, W-328, W-330, W-345, W-360, W-369, W-377, W-381, W-392, W-487
- class tests×ruled-case-uncovered seen in 13 opera: W-335, W-336, W-337, W-350, W-376, W-404, W-415, W-444, W-450, W-454, W-463, W-474, W-495
- class tests×security-boundary-cases-uncovered seen in 4 opera: W-310, W-369, W-379, W-501
- class tests×tests-that-agree-with-the-bug seen in 3 opera: W-407, W-409, W-487
- class workflow×files-owned-boundary-exceeded seen in 3 opera: W-339, W-340, W-487

#### Owed cause fixes

- OWED class gate×W-339 (W-463, W-487): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class gate×tests (W-340, W-407, W-494): no lesson of it names a greenlit cause-fix opus in addressed_by

### 2026-11-03

| Opus | Cycle min | PR wait min | Failed rounds | Blockers by severity |
|---|---|---|---|---|
| W-333 | 167 | 30 | 1 | S1 1 |
| W-490 | 347 | None | 0 |  |
| W-496 | 562 | 49 | 1 | S1 3 |
| W-499 | 1530 | 71 | 0 |  |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-333 | review | 1 | passed | - |  |
| W-333 | spec | 1 | passed | - |  |
| W-333 | spec | 2 | failed | 7 | spec×promise-unattainable-under-accepted-domain S1 |
| W-333 | spec | 3 | passed | 8 |  |
| W-333 | spec | 4 | passed | 4 |  |
| W-490 | review | 1 | passed | - |  |
| W-490 | review | 2 | passed | 25 |  |
| W-490 | spec | 1 | passed | - |  |
| W-490 | spec | 2 | passed | 5 |  |
| W-496 | review | 1 | failed | - | tests×ruled-case-uncovered S1, tests×ruled-case-uncovered S1, tests×ruled-case-uncovered S1 |
| W-496 | review | 2 | passed | 52 |  |
| W-499 | review | 1 | passed | - |  |
| W-499 | review | 2 | passed | 366 |  |
| W-499 | review | 3 | passed | 39 |  |
| W-499 | spec | 16 | passed | 239 |  |
| W-499 | spec | 17 | passed | 5 |  |
| W-499 | spec | 18 | passed | 4 |  |

- no loop

Classes in more than one opus, 2026-10-20..2026-11-03:
- class interface×validation-order-masks-errors seen in 2 opera: W-379, W-474
- class mechanism×replay-environment-not-pristine seen in 3 opera: W-360, W-462, W-477
- class review×evidence-backfilled-or-absent seen in 12 opera: W-340, W-341, W-360, W-361, W-366, W-406, W-415, W-417, W-425, W-430, W-477, W-495
- class review×fail-open-on-malformed-records-patched-per-site seen in 10 opera: W-275, W-326, W-337, W-338, W-348, W-403, W-404, W-430, W-444, W-468
- class review×shared-log-grammar-rejects-valid-records seen in 2 opera: W-459, W-492
- class security×symlink-parent-write-escape seen in 4 opera: W-418, W-423, W-430, W-461
- class spec×fix-opens-new-surface seen in 2 opera: W-310, W-362
- class spec×input-domain-missing-or-unenforceable seen in 24 opera: W-299, W-305, W-310, W-334, W-337, W-338, W-339, W-340, W-348, W-358, W-362, W-369, W-370, W-376, W-377, W-381, W-403, W-409, W-430, W-433, W-445, W-452, W-459, W-461
- class spec×input-without-named-rejector seen in 7 opera: W-288, W-310, W-328, W-416, W-418, W-489, W-495
- class spec×promise-unattainable-under-accepted-domain seen in 27 opera: W-241, W-268, W-299, W-310, W-326, W-333, W-339, W-341, W-348, W-355, W-369, W-377, W-379, W-398, W-407, W-417, W-425, W-452, W-459, W-462, W-468, W-472, W-489, W-494, W-495, W-498, W-501
- class tests×one-sided-bound-assertion seen in 11 opera: W-310, W-317, W-328, W-330, W-345, W-360, W-369, W-377, W-381, W-392, W-487
- class tests×ruled-case-uncovered seen in 14 opera: W-335, W-336, W-337, W-350, W-376, W-404, W-415, W-444, W-450, W-454, W-463, W-474, W-495, W-496
- class tests×security-boundary-cases-uncovered seen in 4 opera: W-310, W-369, W-379, W-501
- class tests×tests-that-agree-with-the-bug seen in 3 opera: W-407, W-409, W-487
- class workflow×files-owned-boundary-exceeded seen in 3 opera: W-339, W-340, W-487

### 2026-11-04

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| W-364 | 1152 | 2 | S1 2 |
| W-413 | 2733 | 2 | S1 4 |
| W-502 | 611 | 3 | S1 3 |
| W-505 | 370 | 0 |  |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-364 | review | 3 | passed | 521 |  |
| W-364 | review | 4 | passed | 69 |  |
| W-364 | spec | 6 | passed | 602 |  |
| W-364 | spec | 7 | passed | 12 |  |
| W-413 | review | 2 | failed | 1105 | tests×behaviour-selector-mismatches-declared-behaviour S1, review×date-parser-normalizes-impossible-record-date S1, review×evidence-backfilled-or-absent S1 |
| W-413 | review | 3 | passed | 269 |  |
| W-502 | review | 1 | failed | - | review×evidence-backfilled-or-absent S1 |
| W-502 | review | 2 | failed | 170 | spec-gate×self-signed S1 |
| W-502 | review | 3 | passed | 95 |  |
| W-502 | spec | 1 | passed | - |  |
| W-502 | spec | 2 | passed | 84 |  |
| W-502 | spec | 3 | passed | 66 |  |
| W-502 | spec | 4 | passed | 2 |  |
| W-502 | spec | 5 | passed | 109 |  |
| W-502 | spec | 6 | failed | 4 | review×evidence-backfilled-or-absent S1 |
| W-502 | spec | 7 | passed | 129 |  |
| W-502 | spec | 8 | passed | 2 |  |
| W-505 | review | 1 | passed | - |  |
| W-505 | review | 2 | passed | 205 |  |
| W-505 | spec | 1 | passed | - |  |
| W-505 | spec | 2 | passed | 7 |  |

- no loop

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| W-364 | ci/W-364-tests-5c5cc4c3.log | gate×tests |  |
| W-502 | ci/W-502-tests-99961433.log | gate×tests |  |

Classes in more than one opus, 2026-10-22..2026-11-04:
- class gate×W-339 seen in 2 opera: W-463, W-487
- class gate×tests seen in 5 opera: W-340, W-364, W-407, W-494, W-502
- class interface×validation-order-masks-errors seen in 2 opera: W-379, W-474
- class mechanism×replay-environment-not-pristine seen in 3 opera: W-360, W-462, W-477
- class review×evidence-backfilled-or-absent seen in 13 opera: W-341, W-360, W-361, W-366, W-406, W-413, W-415, W-417, W-425, W-430, W-477, W-495, W-502
- class review×fail-open-on-malformed-records-patched-per-site seen in 5 opera: W-403, W-404, W-430, W-444, W-468
- class review×shared-log-grammar-rejects-valid-records seen in 2 opera: W-459, W-492
- class security×symlink-parent-write-escape seen in 4 opera: W-418, W-423, W-430, W-461
- class spec-gate×self-signed seen in 2 opera: W-442, W-502
- class spec×fix-opens-new-surface seen in 2 opera: W-310, W-362
- class spec×input-domain-missing-or-unenforceable seen in 17 opera: W-305, W-310, W-358, W-362, W-369, W-370, W-376, W-377, W-381, W-403, W-409, W-430, W-433, W-445, W-452, W-459, W-461
- class spec×input-without-named-rejector seen in 6 opera: W-310, W-328, W-416, W-418, W-489, W-495
- class spec×promise-unattainable-under-accepted-domain seen in 21 opera: W-310, W-333, W-341, W-355, W-369, W-377, W-379, W-398, W-407, W-417, W-425, W-452, W-459, W-462, W-468, W-472, W-489, W-494, W-495, W-498, W-501
- class tests×one-sided-bound-assertion seen in 9 opera: W-310, W-328, W-345, W-360, W-369, W-377, W-381, W-392, W-487
- class tests×ruled-case-uncovered seen in 11 opera: W-364, W-376, W-404, W-415, W-444, W-450, W-454, W-463, W-474, W-495, W-496
- class tests×security-boundary-cases-uncovered seen in 4 opera: W-310, W-369, W-379, W-501
- class tests×tests-that-agree-with-the-bug seen in 3 opera: W-407, W-409, W-487

#### Owed cause fixes

- OWED class gate×W-339 (W-463, W-487): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class gate×tests (W-340, W-364, W-407, W-494, W-502): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class mechanism×replay-environment-not-pristine (W-360, W-462, W-477): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class spec-gate×self-signed (W-442, W-502): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class tests×one-sided-bound-assertion (W-310, W-328, W-345, W-360, W-369, W-377, W-381, W-392, W-487): no lesson of it names a greenlit cause-fix opus in addressed_by

### 2026-11-05

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| W-298 | 1004 | 3 | S1 6 |
| W-300 | 1123 | 3 | S1 3 |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-298 | review | 1 | failed | - | security×terminal-control-injection S1 |
| W-298 | review | 2 | passed | 152 |  |
| W-298 | review | 3 | passed | 163 |  |
| W-298 | spec | 6 | passed | 415 |  |
| W-300 | review | 2 | failed | 569 | review×evidence-backfilled-or-absent S1 |
| W-300 | review | 3 | failed | 461 | review×evidence-backfilled-or-absent S1 |
| W-300 | review | 4 | passed | 13 |  |
| W-300 | spec | 3 | passed | 444 |  |
| W-300 | spec | 4 | passed | 5 |  |
| W-300 | spec | 5 | passed | 152 |  |
| W-300 | spec | 6 | passed | 3 |  |
| W-300 | spec | 7 | passed | 23 |  |
| W-300 | spec | 8 | failed | 4 | review×evidence-backfilled-or-absent S1 |
| W-300 | spec | 9 | passed | 1 |  |
| W-300 | spec | 10 | passed | 2 |  |
| W-300 | spec | 11 | passed | 275 |  |
| W-300 | spec | 12 | passed | 25 |  |
| W-300 | spec | 13 | passed | 129 |  |
| W-300 | spec | 14 | passed | 1 |  |
| W-300 | spec | 15 | passed | 2 |  |

- no loop

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| none | | | |

Classes in more than one opus, 2026-10-23..2026-11-05:
- class gate×W-339 seen in 2 opera: W-463, W-487
- class gate×tests seen in 4 opera: W-364, W-407, W-494, W-502
- class interface×validation-order-masks-errors seen in 2 opera: W-379, W-474
- class mechanism×replay-environment-not-pristine seen in 3 opera: W-360, W-462, W-477
- class review×evidence-backfilled-or-absent seen in 12 opera: W-300, W-360, W-366, W-406, W-413, W-415, W-417, W-425, W-430, W-477, W-495, W-502
- class review×fail-open-on-malformed-records-patched-per-site seen in 5 opera: W-403, W-404, W-430, W-444, W-468
- class review×shared-log-grammar-rejects-valid-records seen in 2 opera: W-459, W-492
- class security×symlink-parent-write-escape seen in 4 opera: W-418, W-423, W-430, W-461
- class spec-gate×self-signed seen in 2 opera: W-442, W-502
- class spec×fix-opens-new-surface seen in 2 opera: W-298, W-362
- class spec×input-domain-missing-or-unenforceable seen in 14 opera: W-298, W-369, W-370, W-376, W-377, W-381, W-403, W-409, W-430, W-433, W-445, W-452, W-459, W-461
- class spec×input-without-named-rejector seen in 5 opera: W-328, W-416, W-418, W-489, W-495
- class spec×promise-unattainable-under-accepted-domain seen in 20 opera: W-298, W-333, W-355, W-369, W-377, W-379, W-398, W-407, W-417, W-425, W-452, W-459, W-462, W-468, W-472, W-489, W-494, W-495, W-498, W-501
- class tests×assertion-satisfied-by-the-wrong-cause seen in 2 opera: W-298, W-473
- class tests×one-sided-bound-assertion seen in 8 opera: W-328, W-345, W-360, W-369, W-377, W-381, W-392, W-487
- class tests×ruled-case-uncovered seen in 11 opera: W-364, W-376, W-404, W-415, W-444, W-450, W-454, W-463, W-474, W-495, W-496
- class tests×security-boundary-cases-uncovered seen in 3 opera: W-369, W-379, W-501
- class tests×tests-that-agree-with-the-bug seen in 3 opera: W-407, W-409, W-487

#### Owed cause fixes

- OWED class gate×W-339 (W-463, W-487): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class gate×tests (W-364, W-407, W-494, W-502): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class mechanism×replay-environment-not-pristine (W-360, W-462, W-477): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class spec-gate×self-signed (W-442, W-502): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class tests×one-sided-bound-assertion (W-328, W-345, W-360, W-369, W-377, W-381, W-392, W-487): no lesson of it names a greenlit cause-fix opus in addressed_by

### 2026-11-06

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| W-508 | 1029 | 1 | S1 1 |
| W-509 | 662 | 4 | S1 4 |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-508 | review | 2 | passed | 770 |  |
| W-508 | spec | 5 | passed | 920 |  |
| W-508 | spec | 6 | passed | 4 |  |
| W-509 | review | 1 | failed | - | review×write-failure-contract-incomplete S1 |
| W-509 | review | 2 | failed | 79 | review×write-failure-contract-incomplete S1 |
| W-509 | review | 3 | passed | 132 |  |
| W-509 | review | 4 | passed | 56 |  |
| W-509 | review | 5 | passed | 82 |  |
| W-509 | spec | 1 | passed | - |  |
| W-509 | spec | 2 | failed | 7 | spec×promise-unattainable-under-accepted-domain S1 |
| W-509 | spec | 3 | passed | 383 |  |
| W-509 | spec | 4 | failed | 36 | spec×promise-unattainable-under-accepted-domain S1 |
| W-509 | spec | 5 | passed | 161 |  |
| W-523 | spec | 1 | passed | - |  |
| W-523 | spec | 2 | passed | 463 |  |

- LOOP W-509 review: class review×write-failure-contract-incomplete, rounds 1-2 (minutes since previous round: r1 -, r2 79)

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| W-509 | ci/W-509-tests-28f68727.log | gate×tests |  |

Classes in more than one opus, 2026-10-24..2026-11-06:
- class gate×W-339 seen in 2 opera: W-463, W-487
- class gate×tests seen in 5 opera: W-364, W-407, W-494, W-502, W-509
- class interface×validation-order-masks-errors seen in 2 opera: W-379, W-474
- class mechanism×replay-environment-not-pristine seen in 2 opera: W-462, W-477
- class review×evidence-backfilled-or-absent seen in 10 opera: W-300, W-406, W-413, W-415, W-417, W-425, W-430, W-477, W-495, W-502
- class review×fail-open-on-malformed-records-patched-per-site seen in 5 opera: W-403, W-404, W-430, W-444, W-468
- class review×shared-log-grammar-rejects-valid-records seen in 2 opera: W-459, W-492
- class security×symlink-parent-write-escape seen in 4 opera: W-418, W-423, W-430, W-461
- class spec-gate×self-signed seen in 2 opera: W-442, W-502
- class spec×input-domain-missing-or-unenforceable seen in 10 opera: W-298, W-370, W-403, W-409, W-430, W-433, W-445, W-452, W-459, W-461
- class spec×input-without-named-rejector seen in 4 opera: W-416, W-418, W-489, W-495
- class spec×promise-unattainable-under-accepted-domain seen in 19 opera: W-298, W-333, W-355, W-379, W-398, W-407, W-417, W-425, W-452, W-459, W-462, W-468, W-472, W-489, W-494, W-495, W-498, W-501, W-509
- class tests×assertion-satisfied-by-the-wrong-cause seen in 2 opera: W-298, W-473
- class tests×one-sided-bound-assertion seen in 4 opera: W-345, W-381, W-392, W-487
- class tests×ruled-case-uncovered seen in 10 opera: W-364, W-404, W-415, W-444, W-450, W-454, W-463, W-474, W-495, W-496
- class tests×security-boundary-cases-uncovered seen in 2 opera: W-379, W-501
- class tests×tests-that-agree-with-the-bug seen in 3 opera: W-407, W-409, W-487
- class workflow×files-owned-boundary-exceeded seen in 2 opera: W-487, W-508

#### Owed cause fixes

- OWED class gate×W-339 (W-463, W-487): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class gate×tests (W-364, W-407, W-494, W-502, W-509): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class mechanism×replay-environment-not-pristine (W-462, W-477): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class spec-gate×self-signed (W-442, W-502): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class tests×one-sided-bound-assertion (W-345, W-381, W-392, W-487): no lesson of it names a greenlit cause-fix opus in addressed_by

### 2026-11-07

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| W-456 | - | 0 |  |
| W-523 | 539 | 0 |  |
| W-525 | 353 | 4 | S1 9 |
| W-526 | 67 | 0 |  |
| W-527 | - | 0 |  |
| W-530 | 181 | 1 | S1 1 |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-523 | review | 1 | passed | - |  |
| W-525 | review | 1 | failed | - | tests×ruled-case-uncovered S1, review×fail-open-on-malformed-records-patched-per-site S1 |
| W-525 | review | 2 | failed | 57 | tests×ruled-case-uncovered S1 |
| W-525 | review | 3 | passed | 62 |  |
| W-525 | spec | 1 | passed | - |  |
| W-525 | spec | 2 | failed | 9 | spec×input-domain-missing-or-unenforceable S1, spec×input-domain-missing-or-unenforceable S1, spec×input-domain-missing-or-unenforceable S1, spec×promise-unattainable-under-accepted-domain S1, spec×promise-unattainable-under-accepted-domain S1 |
| W-525 | spec | 3 | passed | 135 |  |
| W-525 | spec | 4 | passed | 6 |  |
| W-525 | spec | 5 | passed | 104 |  |
| W-525 | spec | 6 | failed | 4 | tests×ruled-case-uncovered S1 |
| W-526 | review | 1 | passed | - |  |
| W-526 | spec | 1 | passed | - |  |
| W-526 | spec | 2 | passed | 7 |  |
| W-528 | review | 1 | passed | - |  |
| W-528 | spec | 1 | passed | - |  |
| W-528 | spec | 2 | passed | 4 |  |
| W-530 | review | 1 | passed | - |  |
| W-530 | spec | 1 | passed | - |  |
| W-530 | spec | 2 | failed | 8 | spec×input-domain-missing-or-unenforceable S1 |
| W-530 | spec | 3 | passed | 34 |  |
| W-530 | spec | 4 | passed | 4 |  |

- LOOP W-525 review: class tests×ruled-case-uncovered, rounds 1-2 (minutes since previous round: r1 -, r2 57)

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| none | | | |

Classes in more than one opus, 2026-10-25..2026-11-07:
- class gate×W-339 seen in 2 opera: W-463, W-487
- class gate×tests seen in 5 opera: W-364, W-407, W-494, W-502, W-509
- class mechanism×replay-environment-not-pristine seen in 2 opera: W-462, W-477
- class review×evidence-backfilled-or-absent seen in 10 opera: W-300, W-406, W-413, W-415, W-417, W-425, W-430, W-477, W-495, W-502
- class review×fail-open-on-malformed-records-patched-per-site seen in 5 opera: W-403, W-430, W-444, W-468, W-525
- class review×shared-log-grammar-rejects-valid-records seen in 2 opera: W-459, W-492
- class security×symlink-parent-write-escape seen in 4 opera: W-418, W-423, W-430, W-461
- class spec-gate×self-signed seen in 2 opera: W-442, W-502
- class spec×input-domain-missing-or-unenforceable seen in 11 opera: W-298, W-403, W-409, W-430, W-433, W-445, W-452, W-459, W-461, W-525, W-530
- class spec×input-without-named-rejector seen in 4 opera: W-416, W-418, W-489, W-495
- class spec×promise-unattainable-under-accepted-domain seen in 17 opera: W-298, W-333, W-407, W-417, W-425, W-452, W-459, W-462, W-468, W-472, W-489, W-494, W-495, W-498, W-501, W-509, W-525
- class tests×assertion-satisfied-by-the-wrong-cause seen in 2 opera: W-298, W-473
- class tests×ruled-case-uncovered seen in 10 opera: W-364, W-415, W-444, W-450, W-454, W-463, W-474, W-495, W-496, W-525
- class tests×tests-that-agree-with-the-bug seen in 3 opera: W-407, W-409, W-487
- class workflow×files-owned-boundary-exceeded seen in 2 opera: W-487, W-508

#### Owed cause fixes

- OWED class gate×W-339 (W-463, W-487): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class gate×tests (W-364, W-407, W-494, W-502, W-509): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class mechanism×replay-environment-not-pristine (W-462, W-477): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class spec-gate×self-signed (W-442, W-502): no lesson of it names a greenlit cause-fix opus in addressed_by

#### Proposed improvements

- Owed spec-gate×self-signed (W-442, W-502): stamp `addressed_by: W-506` on a lesson of the class, so OWED reads the greenlit cause fix that exists (W-506 "high: cause fix, spec-gate×self-signed", greenlit, Queue after W-507); W-506 starts after the freeze (D-178). Evidence: Owed cause fixes above, improvements.md:888, retro-process-1107/answers.md Q4. Owner: design lead.
- Owed mechanism×replay-environment-not-pristine (W-462, W-477): covered by W-464 (greenlit, Queue); stamp `addressed_by: W-464` on a lesson of the class so OWED stops naming it; leads 11-07 found little left of it since D-174 item 5. Evidence: Owed cause fixes above, opera/W-464.md title. Owner: ops-lead.
- Owed gate×tests (W-364, W-407, W-494, W-502, W-509) and gate×W-339 (W-463, W-487): retro classifies a gate failure by the gate script, a bucket and not a cause (all four leads, answers.md Q4), and W-509's row names no failing row (ci/W-509-tests-28f68727.log, improvements.md:861); file a cause-fix opus: `retro --daily` names a gate failure by its failing row's opus and class (FAILING_ROW, packages/cli/src/retro.ts:1187) and leaves an unrowed gate failure out of OWED with a stated line. Owner: eng-lead.
- OWED passes a recurring class whose fix is old: `causeFixes` (packages/cli/src/retro.ts:1352-1370) counts any lesson whose `addressed_by` opus is greenlit or later, so spec×promise-unattainable-under-accepted-domain (17 opera, W-525 spec r2 S1 x2 today) is never owed though W-167/W-196/W-255 are done; file a cause-fix opus: a class recurring after its named fix reached done is owed again (as W-392 did for one-sided-bound by hand). Evidence: answers.md Q4 last line, the W-525 spec row above. Owner: eng-lead.
- spec×promise-unattainable-under-accepted-domain and spec×input-domain-missing-or-unenforceable (W-525 spec r2: 5 S1; W-530 spec r2: 1 S1; W-523 review-1 advisory 2; W-530 spec-4 advisory 1): covered by W-393 (greenlit, folds W-395 and W-394); no new opus. Owner: design lead.
- tests×ruled-case-uncovered (W-525 review LOOP r1-r2, spec r6): covered by W-414 (greenlit, Queue). review×fail-open-on-malformed-records-patched-per-site (W-525 review r1): covered by W-185 (greenlit, Queue). Owner: eng-lead.
- tests×one-sided-bound-assertion (owed 11-06, improvements.md:889): none, because it has left the 14-day window (absent from today's class list) and W-392 (done) is its cause fix; if it returns, stamp `addressed_by: W-392` or file a new fix. Owner: eng-lead.
- W-523 build review advisories 1 and 3 (ci/W-523-review-1.log:14,16, S2): `land` ignores `notice.ok` and arms the queue before the Patron is asked (packages/cli/src/land.ts:110), and a nonzero `gh pr merge` that armed remotely reports `queue: not armed` (packages/cli/src/integrate.ts:1025); not filed (no opus names them); file a fix opus with the two cases the log names as reds. Owner: eng-lead.
- `land` holds when `gh pr checks` runs before any check is reported (#1074; a rerun passed; current-state-until-1107c.md:8): no filed opus covers it (W-386, W-390 are other cases); file a fix opus: no reported check reads as pending and is polled under a bound, never a hold. Owner: eng-lead.
- `bisellium run ... -- ci` exits 0 when ci fails (current-state-until-1107e.md:13): no opus covers it; file a fix opus: `run` exits with its command's status, red first. Owner: eng-lead.
- Producer briefs omit a step `next` or the lex names, a class seen twice (11-07: `next` from a worktree, `--chain` with `--expect`; 11-08: architect for an ops opus, ~170k lost; `next` without `--budget`; ladder brief without `npm ci`, the tsx partial install; a cleanup that deleted cited logs; current-state.md:21, current-state-until-1107e.md:22, -1107d.md): add a kept prompt template studio/prompts/ladder-brief.md (`next` from main only, `--budget 400000` on every `next`, the seat from `next`'s `sella:` line, `npm ci --cache` in a new worktree before gates, never delete a cited log, `--expect` without `--chain`), and a check that a kept brief under the evidence dir carries those lines; W-434 (dispatch prompts as artifacts) stores prompts but does not check them, so file it as a new opus. Owner: ops-lead.
- The W-494 guard counts a finished background run as live, seen twice 11-07 (current-state-until-1107e.md:21, -1107d.md): `liveBackgroundRuns` (packages/cli/src/guard.ts:822-844) ends a run only on a task-notification or a "Successfully stopped task" result, so a run whose notice never lands and whose TaskStop answers "no task found" stays live forever; file a cause-fix opus (lex 11, a class seen twice): a TaskStop result naming the id as not found also ends it, red from a recorded transcript. Owner: ops-lead.
- The W-364 heavy-run guard missed `codex exec` in a script invoked as `$D/run.sh` (current-state.md:17,22): `heavyRun` (packages/cli/src/guard.ts:425-428) refuses an unknown script directory but a path built from an expansion walks as no script; file a fix opus: a script path holding an expansion is refused (fail closed), red with `$D/run.sh`. Owner: ops-lead.
- Cleanup held by a sandbox-pinned empty worktree folder (W-528, twice): covered by W-227 (greenlit, extended 11-08, first in the Queue: bounded rmdir and a guard refusing a cd into .worktrees/). Owner: ops-lead.
- Clerks have no Edit or Bash tool (.claude/agents/clerk.md:4, `tools: Read, Write, Glob, Grep`): every one-line edit is a whole-file Write at 20-40k tokens, and one clerk stopped on a false anchor doubt (current-state.md:23, -1107c.md:8); propose adding Edit to the clerk's tools (a code-owned .claude/ path, the Patron's merge), or say why not; W-532 (boot cut) does not cover it. Owner: ops-lead.
- docs/SESSION-HANDOFF.md:22 writes `check -- studio --repo .`, which a brief copies as `bisellium check -- studio` and `check` refuses (-1107d.md); fix the line to `npm run -s check -- studio --repo .` at the next handoff refresh, the form CLAUDE.md:18 already uses. Owner: ops-lead.
- Cycle time: W-525 ran 353 min, over the 180 stop line, its spec r2 failing 9 min after r1 with 5 S1; none beyond W-393, because the round rows show spec admission, not scheduling, as the cost. Owner: design lead.
- UI, design-quality and security classes: none, because no UI opus ran and no security finding appears in today's rows.

### 2026-11-08

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| W-227 | 199 | 5 | S1 6 |
| W-528 | 730 | 0 |  |
| W-541 | 313 | 3 | S1 3 |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-227 | review | 1 | failed | - | tests×security-boundary-cases-uncovered S1 |
| W-227 | review | 2 | failed | 30 | tests×security-boundary-cases-uncovered S1 |
| W-227 | review | 3 | failed | 48 | tests×security-boundary-cases-uncovered S1 |
| W-227 | review | 4 | passed | 29 |  |
| W-227 | spec | 1 | passed | - |  |
| W-227 | spec | 2 | failed | 5 | spec×input-domain-missing-or-unenforceable S1, spec×promise-unattainable-under-accepted-domain S1 |
| W-227 | spec | 3 | passed | 80 |  |
| W-227 | spec | 4 | failed | 7 | spec×input-domain-missing-or-unenforceable S1 |
| W-227 | spec | 5 | passed | 39 |  |
| W-541 | review | 1 | failed | - | review×evidence-backfilled-or-absent S1 |
| W-541 | review | 2 | passed | 4 |  |
| W-541 | spec | 1 | passed | - |  |
| W-541 | spec | 2 | failed | 7 | review×evidence-backfilled-or-absent S1 |
| W-541 | spec | 3 | passed | 7 |  |
| W-541 | spec | 4 | failed | 8 | review×evidence-backfilled-or-absent S1 |
| W-541 | spec | 5 | passed | 43 |  |
| W-542 | review | 1 | failed | - | tests×ruled-case-uncovered S1, security×symlink-parent-write-escape S1 |
| W-542 | review | 2 | failed | 45 | tests×ruled-case-uncovered S1 |
| W-542 | review | 3 | passed | 42 |  |
| W-542 | spec | 1 | passed | - |  |
| W-542 | spec | 2 | passed | 6 |  |
| W-542 | spec | 3 | passed | 104 |  |
| W-542 | spec | 4 | passed | 4 |  |
| W-543 | spec | 1 | passed | - |  |

- LOOP W-227 review: class tests×security-boundary-cases-uncovered, rounds 1-2 (minutes since previous round: r1 -, r2 30)
- LOOP W-227 review: any class, rounds 1-3 (minutes since previous round: r1 -, r2 30, r3 48)
- LOOP W-542 review: class tests×ruled-case-uncovered, rounds 1-2 (minutes since previous round: r1 -, r2 45)

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| none | | | |

Classes in more than one opus, 2026-10-26..2026-11-08:
- class gate×W-339 seen in 2 opera: W-463, W-487
- class gate×tests seen in 5 opera: W-364, W-407, W-494, W-502, W-509
- class mechanism×replay-environment-not-pristine seen in 2 opera: W-462, W-477
- class review×evidence-backfilled-or-absent seen in 10 opera: W-300, W-413, W-415, W-417, W-425, W-430, W-477, W-495, W-502, W-541
- class review×fail-open-on-malformed-records-patched-per-site seen in 4 opera: W-430, W-444, W-468, W-525
- class review×shared-log-grammar-rejects-valid-records seen in 2 opera: W-459, W-492
- class security×symlink-parent-write-escape seen in 5 opera: W-418, W-423, W-430, W-461, W-542
- class spec-gate×self-signed seen in 2 opera: W-442, W-502
- class spec×input-domain-missing-or-unenforceable seen in 11 opera: W-227, W-298, W-409, W-430, W-433, W-445, W-452, W-459, W-461, W-525, W-530
- class spec×input-without-named-rejector seen in 3 opera: W-418, W-489, W-495
- class spec×promise-unattainable-under-accepted-domain seen in 18 opera: W-227, W-298, W-333, W-407, W-417, W-425, W-452, W-459, W-462, W-468, W-472, W-489, W-494, W-495, W-498, W-501, W-509, W-525
- class tests×assertion-satisfied-by-the-wrong-cause seen in 2 opera: W-298, W-473
- class tests×ruled-case-uncovered seen in 11 opera: W-364, W-415, W-444, W-450, W-454, W-463, W-474, W-495, W-496, W-525, W-542
- class tests×security-boundary-cases-uncovered seen in 2 opera: W-227, W-501
- class tests×tests-that-agree-with-the-bug seen in 3 opera: W-407, W-409, W-487
- class workflow×files-owned-boundary-exceeded seen in 2 opera: W-487, W-508

#### Owed cause fixes

- OWED class gate×W-339 (W-463, W-487): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class gate×tests (W-364, W-407, W-494, W-502, W-509): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class mechanism×replay-environment-not-pristine (W-462, W-477): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class spec-gate×self-signed (W-442, W-502): no lesson of it names a greenlit cause-fix opus in addressed_by

#### Proposed improvements

- Owed spec-gate×self-signed (W-442, W-502), owed a second day: stamp `addressed_by: W-506` on a lesson of the class (W-506 "high: cause fix, spec-gate×self-signed", greenlit; next or verdict enforces the D-086 rule so a review round is not spent on it); the 11-07 proposal was not landed, so OWED still names it. Owner: design lead. Opus: W-506.
- Owed mechanism×replay-environment-not-pristine (W-462, W-477), owed a second day: stamp `addressed_by: W-464` (greenlit, qa; a check rule, brief-admission rule or prompt template named by the ops lead). Owner: ops-lead. Opus: W-464.
- Owed gate×W-339 (W-463, W-487) and gate×tests (W-364, W-407, W-494, W-502, W-509): the 11-07 filing is W-533 "Retro owes gate failures by row and recurrences" (greenlit): `retro --daily` classes a gate failure by its failing row (FAILING_ROW, packages/cli/src/retro.ts:1187) and states an unrowed one; stamp `addressed_by: W-533` on a lesson of each class. Owner: eng-lead. Opus: W-533.
- check-rule×pin-assertion-unchecked (producer, 11-09): a brief pin whose assertion holds inner quotes passes admission, since PIN (packages/commands/src/brief-admission.ts:144) matches `"…"` up to the first inner quote and checks the truncated text against nothing, and the prototype classifier (packages/cli/src/prototype-replay.ts) never reads pins; admission refuses a pin whose assertion holds an unescaped `"` or is not found verbatim in the named test row, and the prototype classifier checks each pin against its row; reds: an inner-quoted pin, a pin naming text absent from its row. Owner: eng-lead. Opus: file.
- script×review-kit-names-another-opus (producer, 11-09): ~/.bisellium-evidence/spec-review-d076/rn-run.sh:22 hard-codes W-227's worktree path and its round-2 "Earlier spec review" line, so a run for another opus carries W-227's text into the prompt; the kit takes the opus id and round as arguments, derives every path and earlier-round line from studio/ci/<id>-spec-<n>.log, and refuses when its prompt names an opus other than its argument; it retires when W-363 part 2 (the spec-review perform, greenlit) lands. Owner: ops-lead. Opus: W-363 (kit change now, a kept script).
- prompt×earlier-findings-hand-briefed (producer, twice, 11-09): a build verdict's `## Earlier findings` was briefed with more than the previous round's blockers, twice; the review perform writes `## Earlier findings` itself from the previous round's review log blockers only, and verdict refuses an entry not among them; W-329 (backlog) accounts for spec required fixes there but does not generate the section, so file it (or fold into W-329 and greenlight that). Owner: ops-lead. Opus: file.
- workflow×empty-retrigger-commit (producer, 11-09; Patron: no): the guard refuses `git commit --allow-empty` (and `--allow-empty-message`) outside quotes and heredoc bodies, naming a force-push of the real head or a PR reopen; reds: the refused call, an ordinary commit passing; W-378 (backlog) leans on an empty marker commit to order a re-review and drops it in the same opus. Owner: ops-lead. Opus: file.
- tests×ruled-case-uncovered (W-542 review LOOP r1-r2, an empty `agent_id` read as the main thread, packages/cli/src/guard.ts:957; 11 opera): the defect is fixed in W-542 (done); the class is covered by W-414 (high, greenlit: every accepted form of a brief's Input domain gets a row); no new opus. security×symlink-parent-write-escape (W-542 review r1, 5 opera) is not owed today. Owner: eng-lead. Opus: W-414.
- workflow×idle-wait-unfilled (W-542: ~8 h overnight on the code-owner approval, then the merge-queue wait, nothing run beside either; W-528 730 min with 0 failed rounds): covered by W-547 "next names a meanwhile step beside every wait" (greenlit), which also reports idle-wait minutes per opus in this retro and warns on a wait over 15 min with no other record; the code-owner wait itself is the Patron's by design (W-418 notifies, done); none beyond W-547. Owner: ops-lead. Opus: W-547.
- tests×security-boundary-cases-uncovered (W-227 review LOOP r1-r3, S1 x3; W-501): two opera, not owed; none, because W-227 passed at r4 and no third opus shows it; if it recurs, file a cause fix. spec×input-domain-missing-or-unenforceable and spec×promise-unattainable-under-accepted-domain (W-227 spec r2, r4): covered by W-393 (greenlit). Owner: eng-lead (tests), design lead (spec). Opus: W-393.
- UI and design-quality classes: none, because no UI opus ran today.

### 2026-11-09

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| W-542 | 632 | 2 | S1 3 |
| W-543 | 740 | 3 | S1 6 |
| W-547 | 382 | 4 | S1 13 |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-543 | review | 1 | failed | - | security×symlink-parent-write-escape S1, tests×tests-that-agree-with-the-bug S1 |
| W-543 | review | 2 | passed | 55 |  |
| W-543 | spec | 2 | failed | 558 | interface×validation-order-masks-errors S1, security×symlink-parent-write-escape S1, spec×promise-unattainable-under-accepted-domain S1 |
| W-543 | spec | 3 | passed | 32 |  |
| W-543 | spec | 4 | failed | 7 | security×symlink-parent-write-escape S1 |
| W-543 | spec | 5 | passed | 47 |  |
| W-543 | spec | 6 | passed | 11 |  |
| W-543 | spec | 7 | passed | 3 |  |
| W-547 | review | 1 | failed | - | tests×ruled-case-uncovered S1, interface×validation-order-masks-errors S1 |
| W-547 | review | 2 | failed | 43 | tests×ruled-case-uncovered S1 |
| W-547 | review | 3 | passed | 138 |  |
| W-547 | spec | 1 | passed | - |  |
| W-547 | spec | 2 | failed | 65 | spec×promise-unattainable-under-accepted-domain S1, spec×input-domain-missing-or-unenforceable S1, review×fail-open-on-malformed-records-patched-per-site S1, review×fail-open-on-malformed-records-patched-per-site S1, review×fail-open-on-malformed-records-patched-per-site S1, spec×input-domain-missing-or-unenforceable S1 |
| W-547 | spec | 3 | passed | 50 |  |
| W-547 | spec | 4 | failed | 5 | review×fail-open-on-malformed-records-patched-per-site S1, spec×promise-unattainable-under-accepted-domain S1, spec×input-domain-missing-or-unenforceable S1, spec×input-domain-missing-or-unenforceable S1 |
| W-547 | spec | 5 | passed | 4 |  |
| W-547 | spec | 6 | passed | 119 |  |
| W-547 | spec | 7 | passed | 3 |  |
| W-547 | spec | 8 | passed | 46 |  |
| W-547 | spec | 9 | passed | 5 |  |
| W-558 | review | 1 | failed | - | review×fail-open-on-malformed-records-patched-per-site S1 |
| W-558 | review | 2 | failed | 57 | review×fail-open-on-malformed-records-patched-per-site S1 |
| W-558 | review | 3 | passed | 572 |  |
| W-558 | spec | 1 | passed | - |  |
| W-558 | spec | 2 | failed | 7 | spec×input-domain-missing-or-unenforceable S1 |
| W-558 | spec | 3 | passed | 150 |  |
| W-558 | spec | 4 | passed | 8 |  |
| W-558 | spec | 5 | passed | 33 |  |
| W-558 | spec | 6 | failed | 7 | review×fail-open-on-malformed-records-patched-per-site S1 |
| W-558 | spec | 7 | passed | 47 |  |
| W-558 | spec | 8 | failed | 4 | review×fail-open-on-malformed-records-patched-per-site S1 |

- LOOP W-547 review: class tests×ruled-case-uncovered, rounds 1-2 (minutes since previous round: r1 -, r2 43)
- LOOP W-558 review: class review×fail-open-on-malformed-records-patched-per-site, rounds 1-2 (minutes since previous round: r1 -, r2 57)

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| W-547 | ci/W-547-tests-ca290f55.log | gate×W-530 | W-530-b4 |

Classes in more than one opus, 2026-10-27..2026-11-09:
- class gate×W-339 seen in 2 opera: W-463, W-487
- class gate×tests seen in 5 opera: W-364, W-407, W-494, W-502, W-509
- class interface×validation-order-masks-errors seen in 3 opera: W-474, W-543, W-547
- class mechanism×replay-environment-not-pristine seen in 2 opera: W-462, W-477
- class review×evidence-backfilled-or-absent seen in 8 opera: W-300, W-413, W-425, W-430, W-477, W-495, W-502, W-541
- class review×fail-open-on-malformed-records-patched-per-site seen in 6 opera: W-430, W-444, W-468, W-525, W-547, W-558
- class review×shared-log-grammar-rejects-valid-records seen in 2 opera: W-459, W-492
- class security×symlink-parent-write-escape seen in 5 opera: W-423, W-430, W-461, W-542, W-543
- class spec-gate×self-signed seen in 2 opera: W-442, W-502
- class spec×input-domain-missing-or-unenforceable seen in 13 opera: W-227, W-298, W-409, W-430, W-433, W-445, W-452, W-459, W-461, W-525, W-530, W-547, W-558
- class spec×input-without-named-rejector seen in 2 opera: W-489, W-495
- class spec×promise-unattainable-under-accepted-domain seen in 19 opera: W-227, W-298, W-333, W-407, W-425, W-452, W-459, W-462, W-468, W-472, W-489, W-494, W-495, W-498, W-501, W-509, W-525, W-543, W-547
- class tests×assertion-satisfied-by-the-wrong-cause seen in 2 opera: W-298, W-473
- class tests×ruled-case-uncovered seen in 11 opera: W-364, W-444, W-450, W-454, W-463, W-474, W-495, W-496, W-525, W-542, W-547
- class tests×security-boundary-cases-uncovered seen in 2 opera: W-227, W-501
- class tests×tests-that-agree-with-the-bug seen in 4 opera: W-407, W-409, W-487, W-543
- class workflow×files-owned-boundary-exceeded seen in 2 opera: W-487, W-508

#### Owed cause fixes

- OWED class gate×W-339 (W-463, W-487): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class gate×tests (W-364, W-407, W-494, W-502, W-509): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class mechanism×replay-environment-not-pristine (W-462, W-477): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class spec-gate×self-signed (W-442, W-502): no lesson of it names a greenlit cause-fix opus in addressed_by

#### Proposed improvements

- Owed spec-gate×self-signed (W-442, W-502), owed a third day: the 11-07 and 11-08 stamps never landed because the class's one lesson, L-042, names W-080 (halted, so `causeFixes`, packages/cli/src/retro.ts:1354, skips it) and nothing has written studio/lessons/ since #501; a dispatched clerk sets L-042 `addressed_by: "W-506"` (greenlit, "high: cause fix, spec-gate×self-signed"). Owner: design lead. Opus: W-506.
- Owed mechanism×replay-environment-not-pristine (W-462, W-477), a third day: the same gap, L-058 names W-175 (halted); a dispatched clerk sets L-058 `addressed_by: "W-464"` (greenlit, this class's cause fix). Fold the presign meet's call 3 into W-464: the branch perform and the reds replay run `npm ci --cache ~/.bisellium-evidence/npm-cache` in the new worktree, and the replay refuses a worktree with no node_modules, a module resolving outside the worktree, or a lockfile digest unlike the branch's (evidence: W-558 reds 2-5 held because the worktree had no node_modules and the schema resolved to main's, current-state.md:39; presign-meet-1109/collated.md call 3). Owner: ops-lead. Opus: W-464.
- Owed gate×W-339 (W-463, W-487) and gate×tests (W-364, W-407, W-494, W-502, W-509), a third day: no lesson of either class exists (no `gate×` in studio/lessons/), so the stamp proposed 11-07 and 11-08 has nothing to land on. Amend W-533 (greenlit, "Retro owes gate failures by row and recurrences"): `causeFixes` also counts a greenlit-or-later opus whose own front matter names the class it fixes, and an OWED line for a class with no lesson says "no lesson of this class" rather than naming addressed_by; W-533 names both gate classes. Reds: a gate class with only an opus naming it, which is not owed; the same opus halted, which is owed. Owner: eng-lead. Opus: W-533.
- check-rule×pre-sign-gate (presign meet call 1, unanimous): `verdict --phase spec` (every first sign and re-sign, including class loops and amendments) cites a gate log tied to the prototype tree hash that ran `check` and every test file importing a touched module, scripts/*.test.mjs always included, falling back to the full `npm test` when the import walk cannot trace a module; it refuses otherwise. The gate also refuses a prototype diff that touches a path outside the brief's Files owned. Evidence: the W-547 class-loop amendment ran no suite and its unnamed W-530-b4 flip failed ci-opus-4 20 min later (ci/W-547-tests-ca290f55.log, this entry's Gate failures); W-543's r5 re-sign skipped admission (current-state.md:65); W-558's signed prototype failed 7 test.one_sided at ci-opus-1, W-547's 18 (current-state.md:40); the signer skipped plain-node scripts/*.test.mjs (status-slate, current-state.md:41); w547.test.ts held by W-498 stayed outside Files owned until `next` held it after a fix check (current-state.md:22); four unnamed flips (current-state.md:17). W-553 (risk class and budget) does not fit its scope: file its own opus, ranked after W-560. Switch to the full suite if it runs in under ~5-8 min in one slot or the subset misses once in the next two cascades. Owner: eng-lead. Opus: file.
- check-rule×class-census (presign meet call 2, unanimous; W-558's review×fail-open-on-malformed-records-patched-per-site found one site per round across spec r2, build r1, r2, spec r6, r8: the `.bisellium` parent, `receipts/`, `opera/` with an empty queue, the studio root): (i) a fix or amendment brief answering a repeated class tag names a kept census script and its committed output, each instance a row or a stated limit with a follow-on, and admission refuses the handoff otherwise (shape, not completeness), in the pre-sign gate's opus; (ii) the spec and build reviewer prompts say: name every instance found, not the first. The class itself is covered by W-185 (greenlit, one loader per record type; W-558 its first slice). Owner: eng-lead (i), ops-lead (ii). Opus: with the pre-sign gate (file).
- script×blind-codex-verdict (Codex sandbox meet call 3, unanimous): `verdict` and the review and fix-check performs refuse a Codex session whose shell failed or that ran no repository command, recorded failed-to-run, never passed (spec r4 PASS ran web search after "os error 30"; fix-2 "Unable to census", codex-sandbox-meet-1109/W-558-fix-2-void/); the fix-check census parser (next.ts, census read, the meet's next.ts:2927) stops counting "Not determined" as an open path; a Codex upgrade is admitted only by a kept smoke run by a dispatched agent (`codex exec -s read-only` lists and reads a worktree file inside the sandbox; codex-smoke-1109/run.sh, A and B failed on 0.167.0, pin OK on 0.153.4). Reading the session's structure replaces the producer's stop-grep on 'os error 30', which matched prompt quotes (current-state.md:21). Its own opus, high, ranked right after W-558; the D-178 freeze exemption is the Patron's call (qa: ask, not assume). Owner: ops-lead (performs, smoke), eng-lead (parser). Opus: file.
- hook×background-run-stale (W-494 guard kept the finished smoke run b887utfmu live and refused the agent's next run 3 times, then again at ci; current-state.md:20, :24): covered by W-538 "Guard ends runs TaskStop reports not found" (greenlit; `liveBackgroundRuns`, packages/cli/src/guard.ts:970); add the b887utfmu transcript as its red. Owner: ops-lead. Opus: W-538.
- hook×runner-hands-back-mid-run (3 times on 11-09, and a second hand-back refused; current-state.md:50): covered by W-372 (greenlit, the SubagentStop guard holds the hand-back while the agent's own perform runs); add a row for the refused second hand-back (`handsBack`, guard.ts:997, reads only the last tool call). Owner: ops-lead. Opus: W-372.
- hook×double-runner-dispatch (review r3 on W-558: a resumed runner was still acting when a second was dispatched; codex exit 1, empty verdict, nothing recorded; current-state.md:24): the rule now lives only in current-state.md:7 prose; the guard refuses an Agent dispatch of a ladder-runner for an opus while another ladder-runner for that opus has not handed back. Reds: the second dispatch refused, a dispatch after the hand-back allowed. Owner: ops-lead. Opus: file.
- prompt×earlier-findings-when-none-stand (r6b and r9b reissues: the prompt asked for Earlier findings when the previous recorded round, void spec-4, had none standing; current-state.md:7, :22, :34): fold into W-549 "The review perform writes Earlier findings itself" (greenlit): the perform omits the section when the previous recorded round has no standing blocker, and verdict refuses a section that names one when none stand. Owner: ops-lead. Opus: W-549.
- workflow×runner-land-under-timeout (runners ran `land` under `timeout` or a subshell, twice; current-state.md:50): covered by W-537 "A checked template for ladder-runner briefs" (greenlit), whose template states the foreground call with the 600000 ms tool timeout. Owner: ops-lead. Opus: W-537.
- workflow×unlanded-record-blocks-done and handoff-check×in-flight-line (W-555's greenlit-unlanded record blocked another opus's done; handoff-check read every id on the In flight line as in flight; current-state.md:50): no opus covers either; file one: done refuses only on its own opus's records, and handoff-check reads the In flight line's opus ids by their named form, not every id. Owner: eng-lead. Opus: file.
- spec×security-amendment-after-ceiling (W-543 r5: a class-loop security amendment after the two-review ceiling got no spec review, the build review its only judge; current-state.md:63): `next` names a spec review for a re-signed brief whose amendment touches a security row, regardless of the ceiling. Owner: design lead. Opus: file.
- gate×W-530 (W-547, ci/W-547-tests-ca290f55.log, row W-530-b4): one opus, not owed; its cause, an unnamed flip at a re-sign, is covered by the pre-sign gate above. Owner: eng-lead.
- review×fail-open-on-malformed-records-patched-per-site (6 opera), interface×validation-order-masks-errors (3), security×symlink-parent-write-escape (5), tests×tests-that-agree-with-the-bug (4), tests×ruled-case-uncovered (W-547 review LOOP r1-r2): none new, because each has a cause fix named by a lesson (none is owed) and W-185, W-414 stand greenlit for the first and last.
- workflow×session-url-in-commit (runner's commit carried a Claude-Session line, current-state.md:24): none, because the guard already denied it and the retry landed clean.
- UI and design-quality classes: none, because no UI opus ran on 11-09.

### 2026-11-10

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| W-558 | 823 | 5 | S1 5 |
| W-568 | 408 | 0 |  |
| W-571 | 114 | 0 |  |
| W-572 | 496 | 0 |  |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-568 | review | 1 | passed | - |  |
| W-568 | spec | 1 | passed | - |  |
| W-568 | spec | 2 | passed | 24 |  |
| W-571 | review | 1 | passed | - |  |
| W-571 | spec | 1 | passed | - |  |
| W-571 | spec | 2 | passed | 5 |  |
| W-572 | review | 1 | passed | - |  |
| W-572 | spec | 1 | passed | - |  |
| W-572 | spec | 2 | passed | 7 |  |
| W-573 | spec | 1 | passed | - |  |

- no loop

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| W-558 | ci/W-558-tests-76c99972.log | gate×tests |  |
| W-572 | ci/W-572-tests-8a4f90ae.log | gate×tests |  |

Classes in more than one opus, 2026-10-28..2026-11-10:
- class gate×W-339 seen in 2 opera: W-463, W-487
- class gate×tests seen in 7 opera: W-364, W-407, W-494, W-502, W-509, W-558, W-572
- class interface×validation-order-masks-errors seen in 3 opera: W-474, W-543, W-547
- class mechanism×replay-environment-not-pristine seen in 2 opera: W-462, W-477
- class review×evidence-backfilled-or-absent seen in 7 opera: W-300, W-413, W-430, W-477, W-495, W-502, W-541
- class review×fail-open-on-malformed-records-patched-per-site seen in 6 opera: W-430, W-444, W-468, W-525, W-547, W-558
- class review×shared-log-grammar-rejects-valid-records seen in 2 opera: W-459, W-492
- class security×symlink-parent-write-escape seen in 4 opera: W-430, W-461, W-542, W-543
- class spec-gate×self-signed seen in 2 opera: W-442, W-502
- class spec×input-domain-missing-or-unenforceable seen in 13 opera: W-227, W-298, W-409, W-430, W-433, W-445, W-452, W-459, W-461, W-525, W-530, W-547, W-558
- class spec×input-without-named-rejector seen in 2 opera: W-489, W-495
- class spec×promise-unattainable-under-accepted-domain seen in 18 opera: W-227, W-298, W-333, W-407, W-452, W-459, W-462, W-468, W-472, W-489, W-494, W-495, W-498, W-501, W-509, W-525, W-543, W-547
- class tests×assertion-satisfied-by-the-wrong-cause seen in 2 opera: W-298, W-473
- class tests×ruled-case-uncovered seen in 11 opera: W-364, W-444, W-450, W-454, W-463, W-474, W-495, W-496, W-525, W-542, W-547
- class tests×security-boundary-cases-uncovered seen in 2 opera: W-227, W-501
- class tests×tests-that-agree-with-the-bug seen in 4 opera: W-407, W-409, W-487, W-543
- class workflow×files-owned-boundary-exceeded seen in 2 opera: W-487, W-508

#### Owed cause fixes

- OWED class gate×W-339 (W-463, W-487): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class gate×tests (W-364, W-407, W-494, W-502, W-509, W-558, W-572): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class mechanism×replay-environment-not-pristine (W-462, W-477): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class spec-gate×self-signed (W-442, W-502): no lesson of it names a greenlit cause-fix opus in addressed_by

#### Proposed improvements

- Owed spec-gate×self-signed (W-442, W-502) and mechanism×replay-environment-not-pristine (W-462, W-477), a fourth day: the clerk stamps proposed 11-07 to 11-09 never landed (studio/lessons/L-042.md:7 still `addressed_by: "W-080"`, L-058.md:7 still `"W-175"`, both halted, so `causeFixes` skips them); a dispatched clerk sets L-042 to W-506 and L-058 to W-464 (W-564, the npm ci half, is now filed and queued). Because a stamp proposed three days running never landed, it goes in the producer's next records PR as its own named line. Owner: design lead (L-042), ops-lead (L-058). Opus: W-506, W-464.
- Owed gate×tests (now 7 opera: W-558 ci/W-558-tests-76c99972.log, W-572 ci/W-572-tests-8a4f90ae.log, where `node scripts/test-reads.mjs` failed on a new test file) and gate×W-339: still no lesson of either class (no `gate×` lesson in studio/lessons/), so covered by W-533 as amended 11-09 (an opus's own front matter can name the class it fixes). W-563 is gate×tests' cause fix (pre-sign gate; brief behaviour 2's row "a new file that reads studio/ without a test:record entry" covers W-572's miss): W-533 names W-563 for gate×tests. Owner: eng-lead. Opus: W-533, W-563.
- test×certify-gate-timeout (not a flake; current-state.md:8): W-571's and W-568's merge-group certify hit `GATE_TIMEOUT_MS = 30 * 60_000` (packages/pipeline/src/index.ts:56, :224) with no failing assertion; the 14-wide `node --test` batch at package.json:17 took 1279-1376 s and the same tree passed in 21m32s on retry (certify-flake-1111/failures.md). Two lost runs of ~35 min each. File a high cause-fix opus: raise the limit to 60 min, or split the batch so the gate stays under 30, and have the gate log print the slowest files when it times out. Red: a gate command that outlives the limit is reported "timed out", the same command under the new limit passes. Owner: eng-lead. Opus: file (not covered: nothing in studio/opera/ names GATE_TIMEOUT).
- test×W-124-b5-live-process-race (W-572's first certify, run 42838829657: `not ok 77 - W-124 behaviour 5`, packages/cli/src/next-ladder.test.ts:449; fixtures liveChild/zombiePid/deadPid and output mtimes at next-world.test.ts:827-841, run beside 13 other files): file a cause fix that makes b5 deterministic (an injected /proc and pid reader, or the row moved out of the parallel batch). Red: b5 run 20 times under `--test-concurrency=14` with CPU load passes every time. Owner: eng-lead. Opus: file.
- gate×failing-lines-summary-wrong (W-466): the gate summary printed `its last 0 of 0 failing lines` for W-558 (ci/W-558-tests-76c99972.log) and picked the fixture string `existing candidate regression` (packages/commands/src/run.test.ts:569) instead of W-572's `not ok 77` line; the full log stayed in the bwrap cell. File: the summary takes TAP `not ok` lines first, and certify uploads the tests log. Owner: eng-lead. Opus: file.
- check-rule×test-reads-at-sign (W-572 ci-opus-1; current-state.md:28) and the review meet's recommendation (class census at round 1 of spec and build review, pre-sign test-reads gate on the prototype tree; review-article-meet-1111/collated.md §3): covered by W-563 (exempt from D-178, the Patron 11-11; brief behaviours 2, 4 and 5). Owner: eng-lead.
- red×empty-HOME-replay and POISON lacking EROFS (W-562 red 3, W-571's first empty-HOME proof void; current-state.md:36, :51): covered by W-573. Owner: ops-lead.
- hook×end-of-session prompt (endprompt-meet-1110, unanimous route B + C): covered by W-574. Owner: ops-lead.
- hook×Patron-route-question (asked the Patron a question the leads' fallback covered; current-state.md:36): covered by W-572 (done 11-10). Owner: ops-lead.
- script×merge-QUEUE_TIMEOUT-on-failed-check and the long merge variant polling a never-enqueued PR (W-562 PR #1121, 2 h and 50 min lost; current-state.md:51, :68, :69): W-219 states exactly this (stop at the first merge-group rejection naming the failing step; a timeout names the queue state) but is halted. Lift W-219 into W-557's chain or fold its two clauses into W-557 (greenlit), with reds: a removed-for-check PR reports the check name, a WAITING PR is enqueued once checks pass. Owner: ops-lead. Opus: W-557 (fold W-219).
- script×land-502-held (daily retro 11-09's land printed "held" on a GitHub 502 after the merge request and merged anyway; current-state.md:55; `say(... "held" ...)`, packages/cli/src/land.ts:277): file: a gh 5xx on the PR read is retried with a bounded backoff and, if still failing, reported "unknown: re-run land", never "held". Owner: ops-lead. Opus: file.
- eng×superseded-opus-with-branch (W-562 superseded by W-571: `furtherAlongBranches`, packages/cli/src/next.ts:716-727, reads master's record through `laneRecord` and ignores a halt on the branch; D-021 blocks the master halt; the Patron deleted opus/W-562 by hand; current-state.md:36, :40): file: furtherAlongBranches skips a branch whose own tip record is halted or done. That removes the need for an agent branch delete, which the classifier refuses (none further on the classifier, because that is the Patron's settings call). Owner: eng-lead. Opus: file.
- eng×red-re-record-without-failed-review (a void red, here the EROFS-on-/tmp proof, has no verb path to record again outside a fix round; W-468 issues a ticket only in phase fix; current-state.md:36, :40): file: `red` re-records a behaviour whose previous log is void when given a reason, keeping the earlier log and naming it in the new one. Owner: eng-lead. Opus: file.
- eng×split-hint-dead-end (`next` prints `bisellium new --kind <kind> ... --parent <id>`, packages/cli/src/next.ts:1632, pinned by next-spec.test.ts:491, and `new` refuses `--parent` for any kind but subtask; dead end on W-559 and W-562; current-state.md:63): file: the hint drops `--parent` (or names `--kind subtask`) and a test runs the printed command through `new`'s own validation. The filing script that tripped the 8-word title limit (current-state.md:36) is the same class: `new` gains a `--dry-run` that checks title, kind and parent and writes nothing, and filing kits run it first. Owner: eng-lead. Opus: file.
- ops×worktree-admin-held-busy (the sandbox mount pin keeps a worktree's .git/worktrees admin directory busy for the whole session that touched it; the 11-11 dones left 3 "held busy"; current-state.md:16): W-489 (done) clears stale admin dirs only when they are not busy. File: the done perform lists each busy admin dir in a kept file, and `run --reclaim` (or tick) in the next session retries and empties the list; a red row: a listed dir is removed in a later process. Owner: ops-lead. Opus: file.
- hook×backgrounded-subshell (a runner used `( … ) &` once, so no exit file was written; current-state.md:16): guard.test.ts has no row for a subshell group followed by `&`. Add rows: `( cmd ) &` refused in a foreground call, and in a run_in_background call too, since the harness already detaches it and an inner `&` loses the exit code. Owner: ops-lead. Opus: file (or fold into W-537 if its template already pins the background form).
- hook×brief-Write-batched-with-dispatch (twice on 11-10: the r4 brief's Write failed in the same batch as its dispatch, so the runner got a sed-copied branch brief; current-state.md:51, :61): the rule lives only in current-state.md prose. File: the guard refuses an Agent dispatch whose prompt names a brief path that a Write or Edit in this session failed on and has not since succeeded. Red: the failed-then-dispatched case refused, the written-then-dispatched case allowed. Owner: ops-lead. Opus: file.
- prompt×runner-hand-back-after-interim (runner final reports refused twice after an interim report, recovered by SendMessage; current-state.md:28, :51, :65): fold into W-537 (greenlit, checked ladder-runner brief template): the template says one SubagentHandback, last, with no interim report. Owner: ops-lead. Opus: W-537.
- prompt×Earlier-findings-for-advisories (W-562 r4 record refused; current-state.md:62): covered by W-549 (as proposed 11-09). Owner: ops-lead.
- hook×W-494-stale-run (fired 3x on 11-10; current-state.md:51, :67): covered by W-538 (now exempt from D-178). Owner: ops-lead.
- hook×double-runner-dispatch: covered by W-565. Owner: ops-lead.
- prompt×CLAUDE.md-design-magister (the architect seat was asked for the design lead at the review-article meet; current-state.md:9; collated.md first paragraph): CLAUDE.md:81 is generated by `instructions` (packages/cli/src/instructions.ts:53) from studio/bisellium.yml:9, which still says `magister: architect` while studio/leges/design.md:3 names the design lead (D-150 C). File: the design collegium's magister becomes design-lead and `instructions --write` regenerates CLAUDE.md; check that W-452's legacy rule (bisellium.yml:17, "still the design magister for opera started before spec_seats.since") still reads the old signer. Code-owned: Patron approval at land. Owner: design lead. Opus: file.
- workflow×queue-says-length (the producer's `says` text broke queue.shape's 200-char limit; current-state.md:9): none, because queue.shape already refuses it before land and it cost one clerk redo.
- review-system practices from the review-article meet (eval set of past misses, Pre-existing tag, noise by outcome, which layer should have caught it): none now, because the meet put them all after M4 as one study opus (collated.md §1, §3); the producer files that study opus behind M4 so the daily retro's tags have a place to go. Owner: ops-lead (prompts), eng-lead (eval runner).
- review×, spec×, security×, tests× classes in the 14-day list: none new, because no review or spec round failed on 11-10 (the round table has passes only and no loop) and each standing class has a cause fix named by a lesson (none is owed).
- UI and design-quality classes: none, because no UI opus ran on 11-10.

### 2026-11-11

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| W-573 | 262 | 2 | S1 2 |
| W-589 | 69 | 0 |  |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-563 | review | 1 | failed | - | review×fail-open-on-malformed-records-patched-per-site S1, review×census-misses-ordinary-direct-binding-forms S1 |
| W-563 | spec | 1 | passed | - |  |
| W-563 | spec | 2 | failed | 58 | spec×reused-code-read-enumerated-instead-of-exit-boundary S1 |
| W-573 | review | 1 | failed | - | mechanism×replay-environment-not-pristine S1 |
| W-573 | review | 2 | passed | 40 |  |
| W-573 | spec | 2 | passed | 9 |  |
| W-573 | spec | 3 | failed | 24 | spec×input-domain-missing-or-unenforceable S1 |
| W-573 | spec | 4 | passed | 33 |  |
| W-573 | spec | 5 | passed | 2 |  |
| W-573 | spec | 6 | passed | 35 |  |
| W-573 | spec | 7 | passed | 2 |  |
| W-589 | review | 1 | passed | - |  |
| W-589 | spec | 1 | passed | - |  |
| W-589 | spec | 2 | passed | 6 |  |

- no loop

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| W-573 | ci/W-573-tests-5be8a82d.log | gate×W-179 | W-179-b1 |

Classes in more than one opus, 2026-10-29..2026-11-11:
- class gate×W-339 seen in 2 opera: W-463, W-487
- class gate×tests seen in 7 opera: W-364, W-407, W-494, W-502, W-509, W-558, W-572
- class interface×validation-order-masks-errors seen in 3 opera: W-474, W-543, W-547
- class mechanism×replay-environment-not-pristine seen in 3 opera: W-462, W-477, W-573
- class review×evidence-backfilled-or-absent seen in 7 opera: W-300, W-413, W-430, W-477, W-495, W-502, W-541
- class review×fail-open-on-malformed-records-patched-per-site seen in 7 opera: W-430, W-444, W-468, W-525, W-547, W-558, W-563
- class review×shared-log-grammar-rejects-valid-records seen in 2 opera: W-459, W-492
- class security×symlink-parent-write-escape seen in 4 opera: W-430, W-461, W-542, W-543
- class spec×input-domain-missing-or-unenforceable seen in 13 opera: W-227, W-298, W-409, W-430, W-445, W-452, W-459, W-461, W-525, W-530, W-547, W-558, W-573
- class spec×input-without-named-rejector seen in 2 opera: W-489, W-495
- class spec×promise-unattainable-under-accepted-domain seen in 17 opera: W-227, W-298, W-333, W-452, W-459, W-462, W-468, W-472, W-489, W-494, W-495, W-498, W-501, W-509, W-525, W-543, W-547
- class tests×assertion-satisfied-by-the-wrong-cause seen in 2 opera: W-298, W-473
- class tests×ruled-case-uncovered seen in 11 opera: W-364, W-444, W-450, W-454, W-463, W-474, W-495, W-496, W-525, W-542, W-547
- class tests×security-boundary-cases-uncovered seen in 2 opera: W-227, W-501
- class tests×tests-that-agree-with-the-bug seen in 4 opera: W-407, W-409, W-487, W-543
- class workflow×files-owned-boundary-exceeded seen in 2 opera: W-487, W-508

#### Owed cause fixes

- OWED class gate×W-339 (W-463, W-487): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class gate×tests (W-364, W-407, W-494, W-502, W-509, W-558, W-572): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class mechanism×replay-environment-not-pristine (W-462, W-477, W-573): no lesson of it names a greenlit cause-fix opus in addressed_by

#### Proposed improvements

- Owed mechanism×replay-environment-not-pristine, now 3 opera (W-573 review r1, the relative-TMPDIR red cell, beside W-462, W-477), and the stamps proposed 11-07 to 11-10 still unlanded: studio/lessons/L-058.md:7 is still `addressed_by: "W-175"` (halted) and L-042.md:7 still `"W-080"` (halted). A fifth day of a hand stamp not landing is itself the class: the stamps L-058 -> W-464 and L-042 -> W-506 go into the next records PR as two named lines (post-w563-records/todo.md gains them), and W-464's queue line (studio/queue.yml:77, "replay-environment-not-pristine") names W-573 as its third instance. Until W-533 lets an opus's own front matter name its class, this is the only path. Owner: ops-lead (L-058, W-464), design lead (L-042, W-506). Opus: W-464, W-506.
- Owed gate×tests (7 opera) and gate×W-339 (W-463, W-487): still no `gate×` lesson in studio/lessons/, so the owed line cannot clear however many fixes land. W-563 (pre-sign gate, merged #1152) and W-596 (pre-handoff gate, greenlit high) are gate×tests' cause fixes: a dispatched clerk files one gate×tests lesson with `addressed_by: "W-596"`; gate×W-339 stays covered by W-533 (an opus names the gate row class it fixes). Owner: eng-lead. Opus: W-596, W-533.
- gate×W-179 (W-573, ci/W-573-tests-5be8a82d.log, W-179-b1 counted w573.test.ts as a 15th next-row file): one opus, fixed in-opus by the signer's option A; the builder never ran the tree-wide census test before handoff. Covered by W-596 (census tests in the pre-handoff gate). Owner: eng-lead.
- review×fail-open-on-malformed-records-patched-per-site, now 7 opera (W-563 review r1 S1: readGateLog's `started` not checked as ISO): the named cause fix W-185 is greenlit high but sits at studio/queue.yml:78, behind the freeze-era tail, so the class keeps paying S1 rounds. The producer ranks W-185 into the process lane right after W-596 (it is the class with the most S1s still recurring). Owner: eng-lead. Opus: W-185 (re-rank).
- review×census-misses-ordinary-direct-binding-forms (new, W-563 review r1 S1; fix checks 1-2 found 8 then 7 open import forms until fix3/architect-ruling.md moved to the typescript parser): misses-meet-1111 fix 4 (one shared parser-backed import scanner; an eslint ban on import-matching regexes outside it; spec-draft.md and spec-review.md "a source-syntax scan uses the language's parser or lists excluded forms as limits", pinned by rules/prompts.test) is agreed but not filed: nothing in studio/opera/ or studio/queue.yml names a shared scanner. File it as the small W-563 follow-on. Red: a second regex import matcher added outside the scanner fails lint. Owner: eng-lead. Opus: file.
- build×per-process-import-cost (W-563 ci rounds 5 and 6 timed out at the 30-min gate: f653d9b8's static `import ts from "typescript"` in presign-gate.ts reached every CLI process through verdict.ts, main.ts no-args 0.25 -> 0.64 s, the 15-wide next group 689 -> 1247 s; W-563-build/ci7/measure.md): fixed in 8a04167c, but nothing stops the next heavy static import, and it shows only as a suite timeout 40 min later. File: a census test that no module in packages/cli/src/main.ts's static import graph imports a listed heavy package (typescript first), so a lazy `await import` or a child is the only route. Red: the f653d9b8 form fails the test. W-579's slowest-files line helps find it but does not refuse it. Owner: eng-lead. Opus: file.
- prompt×builder-departs-from-architect-ruling (fix round 5 made the typescript import static against fix3/architect-ruling.md's lazy-load ruling because containment admits no createRequire; the conflict never went back to the architect and fix checks 3-4 passed it; w563-scope-meet-1112 "Missed by the producer", 4 of 5 seats): studio/prompts/builder-brief.md and the fix-check prompt gain one line each, pinned by a rules/prompts.test row: a builder who cannot keep a cited ruling stops and reports the conflict instead of choosing; the fix check lists each clause of every ruling the brief cites as kept or departed, and a departure is blocking until the ruling's author re-rules. Code-owned (Patron approves). Owner: ops-lead. Opus: file.
- prompt×builder-briefs-name-too-few-tests (W-563 ci rounds 1, 2, 4 failed on census tests the briefs never named: lint, W-121 b5 waiver cap, W-163-b6 containment; ci's NODE_OPTIONS/BISELLIUM_RECORD_* env): covered by W-596; the interim npm `test:preflight` script (misses-meet-1111 "Fastest", Patron "Approved" 11-11, current-state.md 11-12 01:30Z "Still owed") is still unbuilt a day later: the producer dispatches it next, before W-551's build starts. Owner: ops-lead. Opus: W-596 (interim PR owed).
- script×failed-ci-logs-untracked (the W-563 review perform refused 6 untracked failed logs because the runner brief said leave them; current-state.md 11-11 10:50Z): covered twice, by W-560 ("a failed ci --opus commits its own gate logs") and by W-579's widened queue line ("ci --opus commits its own logs"). The producer drops the clause from one of them (fold W-560 into W-579, which builds first in E1) so it is not built twice. Owner: ops-lead. Opus: W-579 (fold W-560).
- script×clerk-copy-not-verbatim (11-11: the clerk's Write appended a stray "</content>" line to 3 of 4 copies and one landed in #1144; 11-12: a Haiku clerk copy dropped a handoff line, caught by cmp; handoff-check and check passed both; current-state.md 11-11 01:30Z, 11-12 01:30Z): the cmp lives only in the producer's habit. File: (a) a check rule refusing a line that is exactly `</content>` in studio/ records and docs/SESSION-HANDOFF.md (eng-lead, check-rule class); (b) a kept script the land runner runs, cmp of every kit-to-record copy a kit lists, refusing the land on any difference (ops-lead, script class). Red: (a) a fixture handoff ending in `</content>` refused; (b) a copy one line short refuses the land. Owner: eng-lead (a), ops-lead (b). Opus: file.
- eng×new-has-no-milestone (the W-597 filing brief missed its milestone; `opus.milestone` refused it, packages/cli/src/rules/milestones.ts:83, at the cost of a redo): `new` takes no `--milestone`/`--value`, so every filing is new plus amend and a brief can leave the second step out. Fold into W-585 (greenlit; `new` already gains `--dry-run`): `new` takes `--milestone <id> --value <n>` and, while milestones.yml exists, refuses a filing without them. Red: `new` without a milestone refused, with one writes a mapped opus. Owner: eng-lead. Opus: W-585.
- hook×dispatch-on-failed-Write (the first W-551 spec-ahead dispatch went out on a failed brief Write, stopped in seconds; a third time after 11-10's two): covered by W-588. Owner: ops-lead.
- workflow×magister-not-seated (production lead not seated at two meets on 11-11; cleanup-meet-1111 "seated late at the Patron's ask"): covered by W-554 (queue line: the owning collegium's magister always; check refuses a cited meet missing one). Owner: ops-lead.
- workflow×opus-too-big (W-563: two independent behaviour groups, every failure from group G; w563-scope-meet-1112): covered by W-553 (queue line: check refuses unconnected behaviour groups without a keep-together reason). Owner: design lead (spec class).
- workflow×spec-ahead-not-dispatched (W-579's spec-ahead draft dispatched only once the Patron asked): covered by W-597. Owner: ops-lead.
- red×fix-round-reds-unrecorded (W-563 fix1/, fix2/; W-573 fix1/red-unrecorded.log): covered by W-551 (next in E1, widened per w551-rank-meet-1111). Owner: eng-lead.
- spec×reused-code-read-enumerated-instead-of-exit-boundary (W-563 spec r2 S1): none further, because its cause fix (spec-draft.md exit-boundary line, process.prompt_templates rule, W-563-b5 row) merged inside W-563 (#1152, w563-class-meet-1111). If it recurs, the qa-lead's brief.admission shape rule from that meet is next.
- spec×input-domain-missing-or-unenforceable (W-573 spec r3 S1; 13 opera) and W-573's seven spec rounds (262 min cycle): none new, because the class is not owed (a lesson names its cause fix) and the round count is what W-594 (brief-first spec review) targets. Owner: design lead.
- workflow×amend-title-over-8-words and the architect r4 dispatched before reading `next` (current-state.md 11-11 14:20Z): none, because amend refuses an over-long title before writing (one retry) and the dispatch error is one occurrence that W-537's checked brief template and W-545's one-perform build rung both remove at the source.
- UI and design-quality classes: none, because no UI opus ran on 11-11 (W-589, Instructions renders each collegium's spec signer, is an engineering feature).

### 2026-11-12

retro --daily refused, no measured section; hand entry per D-204 and D-205.

Hand-written by the clerk on the qa-lead's order (leads' meet unblock-meet-1113, 3/3): `npm run -s bisellium -- retro --daily --studio studio` at 2026-11-13T11:10:39Z exited 2: `ci/W-563-tests-90514cbc.log: a gate log carries an "exit code: <n>" line in its head` (log ~/.bisellium-evidence/unblock-meet-1113/retro-daily-fresh.log). No table, count or class is given here, and none will be added later. Cost: `retro --daily` now refuses 2026-11-12 as already held (packages/cli/src/retro.ts:1477), so that day's measured section is lost unless a later decision removes this entry; the next real run's 14-day lookback (retro.ts:1179) still covers the 11-12 rounds.

#### Proposed improvements

- The D-204 hotfix (dailyHold advisory; PR #1199 was refused by certify because its branch is not an opus) becomes its own opus, first in E3, reusing its reviewed commits with fresh reds and a fresh review. Owner: eng-lead.
- W-621 (retro --daily reports an unparseable log instead of refusing) follows soon after, so this hand entry does not repeat past 11-13. Owner: ops-lead.
- The gate-log reader fix stays in W-610. Owner: eng-lead.

### 2026-11-14

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| W-610 | 3256 | 9 | S1 13 |
| W-630 | 767 | 0 |  |
| W-633 | 924 | 0 |  |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-301 | spec | 4 | failed | 493 | spec×input-domain-missing-or-unenforceable S1 |
| W-301 | spec | 5 | passed | 33 |  |
| W-488 | spec | 4 | passed | 790 |  |
| W-488 | spec | 5 | passed | 23 |  |
| W-488 | spec | 6 | passed | 102 |  |
| W-610 | review | 4 | failed | 1152 | review×name-prefix-containment-misclassifies-valid-paths S1 |
| W-610 | review | 5 | failed | 139 | review×name-prefix-containment-misclassifies-valid-paths S1 |
| W-610 | review | 6 | passed | 156 |  |
| W-610 | review | 7 | passed | 28 |  |
| W-610 | review | 8 | passed | 244 |  |
| W-610 | spec | 12 | passed | 1506 |  |
| W-610 | spec | 13 | failed | 7 | review×name-prefix-containment-misclassifies-valid-paths S1 |
| W-610 | spec | 14 | passed | 20 |  |
| W-610 | spec | 15 | passed | 46 |  |
| W-633 | review | 1 | passed | - |  |
| W-644 | spec | 1 | passed | - |  |
| W-644 | spec | 2 | failed | 8 | review×builder-self-review-misses-regression-fixture S1, spec×input-domain-missing-or-unenforceable S1 |
| W-644 | spec | 3 | passed | 103 |  |
| W-644 | spec | 4 | passed | 31 |  |
| W-645 | spec | 1 | passed | - |  |
| W-645 | spec | 2 | failed | 83 | mechanism×red-certifies-wrong-tree S1, mechanism×red-certifies-wrong-tree S1 |
| W-645 | spec | 3 | passed | 49 |  |
| W-645 | spec | 4 | failed | 18 | tests×one-sided-bound-assertion S1 |

- LOOP W-610 review: class review×name-prefix-containment-misclassifies-valid-paths, rounds 3-4 (minutes since previous round: r3 1087, r4 1152)
- LOOP W-610 review: any class, rounds 1-5 (minutes since previous round: r1 -, r2 223, r3 1087, r4 1152, r5 139)

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| none | | | |

Classes in more than one opus, 2026-11-01..2026-11-14:
- class gate×W-339 seen in 2 opera: W-463, W-487
- class gate×tests seen in 7 opera: W-364, W-494, W-502, W-509, W-558, W-563, W-572
- class interface×validation-order-masks-errors seen in 2 opera: W-543, W-547
- class review×evidence-backfilled-or-absent seen in 6 opera: W-300, W-413, W-488, W-495, W-502, W-541
- class review×fail-open-on-malformed-records-patched-per-site seen in 4 opera: W-525, W-547, W-558, W-563
- class security×symlink-parent-write-escape seen in 2 opera: W-542, W-543
- class spec×input-domain-missing-or-unenforceable seen in 11 opera: W-227, W-298, W-301, W-452, W-525, W-530, W-547, W-558, W-573, W-610, W-644
- class spec×input-without-named-rejector seen in 2 opera: W-489, W-495
- class spec×promise-unattainable-under-accepted-domain seen in 15 opera: W-227, W-298, W-333, W-452, W-489, W-494, W-495, W-498, W-501, W-509, W-512, W-525, W-543, W-547, W-604
- class tests×one-sided-bound-assertion seen in 3 opera: W-487, W-604, W-645
- class tests×ruled-case-uncovered seen in 7 opera: W-364, W-495, W-496, W-525, W-542, W-547, W-608
- class tests×security-boundary-cases-uncovered seen in 2 opera: W-227, W-501
- class tests×tests-that-agree-with-the-bug seen in 2 opera: W-487, W-543
- class workflow×files-owned-boundary-exceeded seen in 2 opera: W-487, W-508

#### Owed cause fixes

- OWED class gate×W-339 (W-463, W-487): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class gate×tests (W-364, W-494, W-502, W-509, W-558, W-563, W-572): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class tests×one-sided-bound-assertion (W-487, W-604, W-645): no lesson of it names a greenlit cause-fix opus in addressed_by

#### Proposed improvements

- gate×tests×owed (7 opera, last W-563; still no `gate×` lesson in studio/lessons/, the same gap as the 11-11 entry): covered by W-596 "Handoff refuses without a passing pre-handoff gate" (greenlit, studio/queue.yml:72). A dispatched clerk files one gate×tests lesson with `addressed_by: "W-596"` in the next records PR, so the OWED line can clear. Owner: eng-lead.
- gate×W-339×owed (W-463, W-487; no `gate×` lesson): covered by W-533 "Retro owes gate failures by row and recurrences" (greenlit, studio/queue.yml:112, behind the freeze). The same clerk files a gate×W-339 lesson with `addressed_by: "W-533"`. Owner: eng-lead.
- tests×one-sided-bound-assertion×owed (W-487, W-604, W-645 spec r4, ci/W-645-spec-4.log): covered by W-659 "Cause fix (high): tests×one-sided-bound-assertion, source-text pins" (greenlit, studio/queue.yml:11). Its lessons still name halted opera (studio/lessons/L-034.md:7 and L-066.md:7 `"W-138"`, L-115.md:8 `"W-201"`, all halted): restamp L-115 to `"W-659"` in the next records PR. Owner: eng-lead.
- review×name-prefix-containment-misclassifies-valid-paths×loop (W-610 review r3-r5 and spec r13, five failed review rounds, r4 1152 min after r3; ci/W-610-review-4.log:14 and -5.log:14, both packages/commands/src/light-gates.ts:158): the class's only lesson, studio/lessons/L-147.md:8, names W-224 (halted), and it is seen in W-215 too (L-147.md:5). File a high cause fix naming the class: one shared component-aware containment test, plus a census that refuses a second hand-written one. The r3 deadlock wait is covered by W-627 "Fresh review session after a blind resume" (greenlit, queue.yml:41). Owner: eng-lead.
- verdict×signature-refused-after-passed-gate (gaps.md 58 W-488 r7 and 59 W-467 r1: pre-sign gate passed, verdict refused at admission; 63(b) W-467 r1b passed the verdict but `next` refused D-050; current-state.md:20 RETRO s21 (1)): covered by W-612 "Spec verdict runs brief admission first" (greenlit, queue.yml:67). Widen it so the pre-sign gate, `verdict` and `next` run the same read-only admission, D-050 rule included, and rank it into the process lane ahead of the next kind-ui sign. Owner: eng-lead.
- next×reviewer-session-gone (gaps.md 65: `next W-488` named ui-spec-reviewer session a680e8a2 for round 9, `claude -p --resume` found no such conversation; the same happened at round 5 with e92bde8c; 63(a): no `--session-reason` printed when the session changes): fold into W-627 (greenlit, queue.yml:41). `next` checks the session exists before naming it, and otherwise prints a fresh session with its `--session-reason`. Red: a gone session id makes `next` print the fresh-session line. Owner: eng-lead.
- prompt×first-reviewer-round-packet-no-prompt (gaps.md 66: at W-467 round 3, the reviewer's first round after two signatures, review-packet.mjs wrote only subject and facts.txt, no prompt.md, and a copied kit exited 3; the prompt came from studio/prompts/spec-review.md): nothing in studio/queue.yml names it. File it: on a reviewer's first round the packet writes prompt.md from spec-review.md, or `next` names that source. Red: a round-3 first-review packet without prompt.md fails. Owner: ops-lead.
- workflow×newer-reader-holds-signed-brief (gaps.md 56: W-280's pinned Playwright reds refused by `red`; gaps.md 61: W-648 build held by the light-gate reader taking a command span as a test path; current-state.md:20 RETRO s21 (2)): covered by W-660 "Admission refuses a pinned Playwright red" (greenlit, queue.yml:12) and W-661 "Cause fix (high): light gates read path spans" (greenlit, E1 head, queue.yml:7). Owner: eng-lead.
- spec×input-domain-missing-or-unenforceable (W-301 spec r4 S1, W-644 spec r2 S1; 11 opera): none new, because the class is not owed and W-393 (greenlit, queue.yml:27) is its admission cause fix. Owner: design lead.

### 2026-11-15

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| W-280 | 1907 | 0 |  |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-280 | review | 1 | passed | - |  |
| W-280 | spec | 3 | passed | 618 |  |
| W-280 | spec | 4 | passed | 84 |  |
| W-467 | spec | 1 | passed | - |  |
| W-467 | spec | 2 | passed | 15 |  |
| W-467 | spec | 3 | passed | 21 |  |
| W-467 | spec | 4 | passed | 10 |  |
| W-661 | review | 1 | passed | - |  |
| W-661 | spec | 1 | passed | - |  |
| W-661 | spec | 2 | passed | 8 |  |
| W-661 | spec | 3 | passed | 93 |  |
| W-661 | spec | 4 | passed | 372 |  |
| W-662 | spec | 1 | passed | - |  |

- no loop

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| none | | | |

Classes in more than one opus, 2026-11-02..2026-11-15:
- class gate×tests seen in 7 opera: W-364, W-494, W-502, W-509, W-558, W-563, W-572
- class interface×validation-order-masks-errors seen in 2 opera: W-543, W-547
- class review×evidence-backfilled-or-absent seen in 5 opera: W-300, W-413, W-495, W-502, W-541
- class review×fail-open-on-malformed-records-patched-per-site seen in 4 opera: W-525, W-547, W-558, W-563
- class security×symlink-parent-write-escape seen in 2 opera: W-542, W-543
- class spec×input-domain-missing-or-unenforceable seen in 10 opera: W-227, W-298, W-301, W-525, W-530, W-547, W-558, W-573, W-610, W-644
- class spec×promise-unattainable-under-accepted-domain seen in 12 opera: W-227, W-298, W-333, W-495, W-498, W-501, W-509, W-512, W-525, W-543, W-547, W-604
- class tests×one-sided-bound-assertion seen in 2 opera: W-604, W-645
- class tests×ruled-case-uncovered seen in 7 opera: W-364, W-495, W-496, W-525, W-542, W-547, W-608
- class tests×security-boundary-cases-uncovered seen in 2 opera: W-227, W-501

#### Owed cause fixes

- OWED class gate×tests (W-364, W-494, W-502, W-509, W-558, W-563, W-572): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class tests×one-sided-bound-assertion (W-604, W-645): no lesson of it names a greenlit cause-fix opus in addressed_by

#### Proposed improvements

- gate×tests×owed (7 opera, last W-572; the 11-14 entry's proposal to file a lesson was not carried out: no `class: "gate×tests"` lesson exists in studio/lessons/, so the OWED line repeats): covered by W-596 "Handoff refuses without a passing pre-handoff gate" (greenlit, studio/queue.yml:75). A dispatched clerk files the gate×tests lesson with `addressed_by: "W-596"` in the next records PR. Check rule so an unrouted proposal fails loud: `retro.owed_repeated` (warn) when an OWED class appears in two daily entries in a row and the earlier entry's proposal names a greenlit opus that no lesson of the class stamps. Red: a fixture with two daily entries owing one class and no lesson warns. Owner: eng-lead.
- tests×one-sided-bound-assertion×owed (W-604, W-645; ci/W-645-spec-4.log): covered by W-659 "Cause fix (high): tests×one-sided-bound-assertion, source-text pins" (greenlit, queue.yml:12). The 11-14 restamp was not done: L-115.md:8 still names `"W-201"`, L-034.md:7 and L-066.md:7 `"W-138"`. The same clerk restamps L-115 to `"W-659"`. The `retro.owed_repeated` row above covers this too. Owner: eng-lead.
- admission×gates-disagree (gaps 58, 59, 63b, 70, 73: five briefs passed one gate and were refused at the next; W-488-ready-meet-1115 d, W-661-red-meet-1115 e; current-state.md RETRO s21 (1), s24 (2), s25 (2), s19 (2)): covered by W-612 "Every gate runs one brief admission" (greenlit, queue.yml:15), widened to a read-only admit verb plus a sign-time replay through redFailsAt and killedPin. Nothing new. Owner: eng-lead.
- prompt×printed-record-command-incomplete (gap 63a: verdict close-out printed without --session-reason; gap 69: W-488 ui-lead round 10 printed without --session although next had read ci/W-488-spec-6.log; gap 67: the kit asked for every earlier finding where verdict.ts:909-914 takes only blocking ones; RETRO s23 (1)): covered by W-631 "Ladder steps run exactly what next prints" (greenlit, queue.yml:49) and W-662 "Fresh Claude reviewer sessions by rule" (greenlit, queue.yml:13; it also closes gaps 66-68, the 11-14 entry's prompt×first-reviewer-round proposal). Add a W-631 row: a fixture with a recorded spec-N session makes next's printed verdict line carry `--session <that id>`. Owner: eng-lead.
- script×codex-workspace-write-kit-missing-tmp-flag (gaps 64 and 75: a Codex fix run and a Terra build both died on "bwrap: Can't mkdir /tmp/.git"; RETRO s25 (1)): nothing in studio/opera/ or queue.yml names `exclude_slash_tmp`. File it: a kept repo script (beside scripts/censor.sh, which runs read-only) is the only path for a Codex workspace-write run and always passes `-c sandbox_workspace_write.exclude_slash_tmp=true`; a guard row refuses an agent's `codex exec -s workspace-write` without the flag. Red: the guard passes such a call on master. Owner: ops-lead.
- build×fresh-worktree-no-node-modules (gap 74: W-488 red b4 died ERR_MODULE_NOT_FOUND because the worktree had no node_modules and the CLI ran against main's packages; RETRO s25 (3)): W-645 only classifies the failure, and W-638's point 4 (fresh clone needs npm ci) is backlog. Fold into W-622 "Opus checkouts as local clones" (greenlit, queue.yml:55): the branch perform runs `npm ci --cache ~/.bisellium-evidence/npm-cache` in the new checkout, and next refuses to name `red` while the checkout has no node_modules. Red: a fixture checkout without node_modules makes next print the install step, not red. Owner: eng-lead.
- build×cleanup-stops-before-branch-delete (gaps 60 and 80: `next W-661 --perform --expect cleanup` held on "Device or resource busy" for .git/worktrees/W-661; packages/cli/src/integrate.ts:1250 returns `stop` before step 2's branch deletion, so W-227's promise "names it for the Patron, still deletes the branches" fails for a busy admin dir): W-622 removes the cause (no worktrees) but is not built. File a small cause fix: a busy admin-dir refusal is named for the Patron to prune, and cleanup still deletes the local and remote branches. Red: a fixture whose `git worktree remove` exits with EBUSY still deletes opus/<id>. Owner: eng-lead.
- check×staged-brief-revision-blocks-unrelated-land (gap 62: copying W-488's revised brief r7b into main before its own verdict made `check` block every records PR on "stale design_digest"; the workaround was to restore the old brief by hand): not filed. File it: the record kit stages a revision only inside the verdict step (verdict `--brief <path>` reads it from the kit), so main's brief changes only as the signature records. Red: a records PR with a kit-held revision passes `check`. Owner: eng-lead.
- workflow×kind-ui-build-review-order (gaps 77, 78; W-488-review-meet-1116; RETRO s26 (2)): covered by W-665 "Kind-ui build review gets screenshots and Opus reviewer" (greenlit, queue.yml:8). Owner: eng-lead.
- workflow×delta-round-cannot-carry-keeps-blocker (gap 72; W-488-r12-meet-1115 d): covered by W-664 "Review ceiling counts rounds per signature" (greenlit, queue.yml:19). Owner: eng-lead.
- prompt×bare-bisellium-in-orders (gap 71; classifier-red-meet-1115; RETRO s24 (1), (3)): covered by W-663 "Agent orders print the allowlisted bisellium form" (greenlit, queue.yml:14). Owner: eng-lead.
- workflow×newer-reader-holds-signed-brief (gaps 56, 61; W-280-fable-read-1115, W-648-lightgate-meet-1115; RETRO s21 (2)): W-661 merged (d5c1e2ab); the Playwright-pin half is covered by W-660 (greenlit, queue.yml:16). Owner: eng-lead.
- scheduling×required-check-never-runs (gap 79: CodeQL never ran for PR #1244, so Merge-when-ready never queued and the merge perform sat 37 minutes with an empty log): the CodeQL setup is covered by W-544 (greenlit, queue.yml:104). Also file: the merge perform fails loud, naming the check, when a required check has no run on the head 10 minutes after the PR is ready, and push-notifies the Patron. Red: a fixture PR whose required check has no run makes the perform exit non-zero with the check's name. Owner: ops-lead.
- script×pr-with-no-code-owned-path-asks-no-review (RETRO s25 (4): a PR touching no code-owned path got no review request; the Patron was added by hand with `gh pr edit --add-reviewer`): not filed (integrate.ts:956 requests code owners only). File it: the pr perform requests the Patron's review when CODEOWNERS matches no path in the PR. Red: a records-only fixture PR gets a review request. Owner: ops-lead.
- prompt×pre-existing-failure-unverified (RETRO s26 (1): W-488's format:check failure was told to a reviewer as pre-existing, but it was this opus's): file one line in the build-review prompt template and a packet fact: a gate failure is called pre-existing only beside a master log of the same command failing the same way; otherwise the packet lists it as the opus's own. Owner: ops-lead.
- prompt×runner-handback (RETRO s26 (4), placeholder hand-back re-dispatched; RETRO s21 (3), dependent ladder parts in one runner): covered by W-639 "cap subagent hand-backs, detail in a file" (greenlit, queue.yml:44); W-653 (greenlit, queue.yml:24) routes each session RETRO point. Owner: ops-lead.
- none for `new`'s refused title and flags (gap 63c, RETRO s26 (3)), because `new` refused loudly before writing anything (opus.title.words); the miss was in a hand kit, and W-631 makes kits print commands from next.
- spec, UI spec and design quality: none, because the entry has no failed spec round on 11-15 (W-280, W-467, W-661 and W-662 all passed), and the D-050 input-domain refusals of W-467 and W-488 (gaps 59, 63b) are admission work covered by W-612 and W-393 (greenlit, queue.yml:32). Owner: design lead.

### 2026-11-16

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| W-488 | 4044 | 3 | S1 2, untagged 2 |
| W-645 | 2945 | 3 | S1 4 |
| W-648 | 2671 | 1 | S1 1 |
| W-661 | 671 | 0 |  |
| W-669 | 517 | 2 | S1 2 |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-645 | review | 1 | failed | - | mechanism×red-certifies-wrong-tree S1 |
| W-645 | review | 2 | passed | 249 |  |
| W-645 | spec | 5 | passed | 2476 |  |
| W-645 | spec | 6 | passed | 225 |  |
| W-645 | spec | 7 | passed | 3 |  |
| W-648 | review | 1 | passed | - |  |
| W-648 | review | 2 | passed | 147 |  |
| W-648 | spec | 5 | passed | 2258 |  |
| W-648 | spec | 6 | passed | 4 |  |
| W-665 | spec | 1 | passed | - |  |
| W-665 | spec | 2 | failed | 54 | spec×input-domain-missing-or-unenforceable S1 |
| W-665 | spec | 3 | passed | 59 |  |
| W-665 | spec | 4 | passed | 78 |  |
| W-666 | spec | 1 | passed | - |  |
| W-666 | spec | 2 | failed | 79 | spec×input-domain-missing-or-unenforceable S1, spec×input-domain-missing-or-unenforceable S1 |
| W-666 | spec | 3 | passed | 198 |  |
| W-666 | spec | 4 | failed | 68 | spec×input-domain-missing-or-unenforceable S1 |
| W-669 | review | 1 | failed | - | review×evidence-backfilled-or-absent S1 |
| W-669 | review | 2 | passed | 93 |  |
| W-669 | spec | 1 | passed | - |  |
| W-669 | spec | 2 | failed | 19 | review×evidence-backfilled-or-absent S1 |
| W-669 | spec | 3 | passed | 372 |  |
| W-669 | spec | 4 | passed | 39 |  |

- no loop

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| W-648 | ci/W-648-tests-05a4f641.log | gate×tests |  |

Classes in more than one opus, 2026-11-03..2026-11-16:
- class gate×tests seen in 7 opera: W-364, W-502, W-509, W-558, W-563, W-572, W-648
- class interface×validation-order-masks-errors seen in 3 opera: W-543, W-547, W-648
- class review×evidence-backfilled-or-absent seen in 6 opera: W-300, W-413, W-488, W-502, W-541, W-669
- class review×fail-open-on-malformed-records-patched-per-site seen in 4 opera: W-525, W-547, W-558, W-563
- class security×symlink-parent-write-escape seen in 2 opera: W-542, W-543
- class spec×input-domain-missing-or-unenforceable seen in 10 opera: W-227, W-298, W-525, W-530, W-547, W-558, W-573, W-610, W-665, W-666
- class spec×promise-unattainable-under-accepted-domain seen in 10 opera: W-227, W-298, W-333, W-488, W-509, W-512, W-525, W-543, W-547, W-604
- class tests×one-sided-bound-assertion seen in 2 opera: W-604, W-645
- class tests×ruled-case-uncovered seen in 6 opera: W-364, W-496, W-525, W-542, W-547, W-608

#### Owed cause fixes

- OWED class gate×tests (W-364, W-502, W-509, W-558, W-563, W-572, W-648): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class tests×one-sided-bound-assertion (W-604, W-645): no lesson of it names a greenlit cause-fix opus in addressed_by

#### Proposed improvements

- Change: write W-603's lesson-landing row into W-534's body (D-213 merged W-603 into W-534, but W-534's body still names only notice.ok, the remote arm and pending checks) and rank that row first in the process lane, outside D-178's freeze; the same records land then carries L-198..L-208, the gate×tests lesson with `addressed_by: "W-596"` and L-115's restamp to `"W-659"` (the 2026-11-14 and 2026-11-15 owed proposals still stand, unrun because lessons cannot land). Evidence: session 38b point (18) and 38c's L-198..208 line (current-state.md); opera W-603, W-534; this entry's two OWED lines, repeated from the 2026-11-14 and 2026-11-15 entries. Owner: eng-lead.
- Change: exempt W-581 from D-178, because W-648's tests gate failed with no cause in its log, the same "last 0 of 0 failing lines" W-558 showed, so gate×tests (7 opera) cannot be diagnosed from its logs. Evidence: ci/W-648-tests-05a4f641.log:152 (exit code 1, `fail 0`); this entry's Gate failures row; W-581, W-596. Owner: eng-lead.
- Change: the Patron's ruling on point 25 ("QA own lane, but called DR or Daily Retro") replaces daily-retro-lane-meet-1116 Q3's "on main". A clerk records it as a decision: the DR lane runs in its own clone, never from the orchestrator thread or main, and is named DR in queue.yml's retro lane comment and the handoff. W-682's host cron is the DR lane's only trigger, so no session cron is re-armed. Evidence: session 39 points (25), (26); W-682; studio/queue.yml:170. Owner: qa-lead.
- Change: verdict sections were hand-briefed again after the 11-16 disposition's "no hand-written verdict section in a prompt" proposal, a prose rule that failed twice. Rank W-662's packet half (the exact Earlier-findings list) and W-549 (the review perform writes the section) as one high process slot, ahead of further Claude reviewer rounds. Evidence: session 38c point (24), session 39 point (32); L-201; retro-1116/disposition.md proposal 3. Owner: ops-lead.
- Change: send W-638 (backlog) to the Patron for greenlight, with two rows added. Point 23: a round>1 review packet for a branch-only opus takes --repo <worktree>. Point 30: an off-ladder clone under ~/.bisellium-evidence uses a plain `git clone` and fetches into a ref that is not checked out. A clerk corrects docs/SESSION-HANDOFF.md:74's off-ladder line to that form. Evidence: session 38b point (23), session 39 point (30); W-638, W-622. Owner: ops-lead.
- Change: once D-225 (pending, not yet filed) rules, add a W-551 row. A blocking review finding that contradicts a signed brief's declared red assertion gets its own red ticket naming the architect's amended assertion, and next holds only that red, not every red behind it. Evidence: session 39 point (31); W-551, W-598. Owner: eng-lead.
- Change: W-556 gains a row: greenlight also writes the handoff Queue line that process.handoff.queue reads (packages/cli/src/rules/process.ts:508), so a greenlight lands alone. W-537's ladder-brief template gains a line: a brief that records a Patron call quotes the Patron's words and direction verbatim. Evidence: session 39 points (27), (28); W-556, W-537. Owner: eng-lead.
- Points (19), (20), (21), (22), (29): none, because each repeats a class already routed. (19) is point 15 (W-585). (21) and (29) are point 16 (W-686, W-639, W-611). (20) is a one-off hand sed with no kept script. (22) is the clerk's designed tool set, and its verify steps go to a ladder-runner, not to a new opus.

### 2026-11-18

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| none done | | | |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| none | | | | | |

- no loop

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| none | | | |

Classes in more than one opus, 2026-11-05..2026-11-18:
- class gate×tests seen in 5 opera: W-509, W-558, W-563, W-572, W-648
- class interface×validation-order-masks-errors seen in 3 opera: W-543, W-547, W-648
- class review×evidence-backfilled-or-absent seen in 5 opera: W-300, W-488, W-541, W-669, W-675
- class review×fail-open-on-malformed-records-patched-per-site seen in 4 opera: W-525, W-547, W-558, W-563
- class security×symlink-parent-write-escape seen in 2 opera: W-542, W-543
- class spec×input-domain-missing-or-unenforceable seen in 9 opera: W-227, W-525, W-530, W-547, W-558, W-573, W-610, W-665, W-666
- class spec×promise-unattainable-under-accepted-domain seen in 8 opera: W-227, W-488, W-509, W-512, W-525, W-543, W-547, W-604
- class tests×one-sided-bound-assertion seen in 2 opera: W-604, W-645
- class tests×ruled-case-uncovered seen in 4 opera: W-525, W-542, W-547, W-608
- class tests×security-boundary-cases-uncovered seen in 2 opera: W-227, W-666

#### Owed cause fixes

- OWED class gate×tests (W-509, W-558, W-563, W-572, W-648): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class tests×one-sided-bound-assertion (W-604, W-645): no lesson of it names a greenlit cause-fix opus in addressed_by

#### Proposed improvements

- gate×tests×owed: Change: a dispatched clerk files one lesson of class gate×tests with `addressed_by: "W-596"` (greenlit, deferred by D-234) in the next records PR, so the OWED line can clear; no new opus (D-234 filing rule). Evidence: this entry's OWED line (W-509, W-558, W-563, W-572, W-648); no `gate×` lesson in studio/lessons/ (L-001..L-197); the same proposal unrun in the 2026-11-14, 2026-11-15 and 2026-11-16 entries. Owner: eng-lead. Route: W-596 (deferred); W-648's undiagnosable "fail 0" log stays with W-581 (deferred), per 2026-11-16.
- tests×one-sided-bound-assertion×owed: Change: the same clerk restamps L-115's `addressed_by` from `"W-201"` to `"W-659"` (greenlit, deferred by D-234). Evidence: this entry's OWED line (W-604, W-645); lessons/L-115.md:8 still `"W-201"`; proposed 2026-11-14 and 2026-11-15, unrun. Owner: eng-lead. Route: W-659 (deferred).
- owed-proposals-unlanded: Change: none new, because both OWED lines repeat only while lessons wait to land (L-198..L-216 sit untracked in the agent clone, not on master); the producer puts the two edits above in the next records PR, the land route the 2026-11-16 entry gave W-534 (deferred). Evidence: four daily entries with the same two OWED lines (2026-11-14, 2026-11-15, 2026-11-16, 2026-11-18). Owner: producer. Route: W-534 (deferred).

### 2026-11-19

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| W-467 | 5932 | 0 |  |
| W-531 | 1051 | 3 | S1 8 |
| W-576 | 2242 | 0 |  |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-531 | review | 1 | failed | - | review×fix-round-census-misses-reachable-paths S1, review×census-misses-ordinary-direct-binding-forms S1, review×strict-date-parser-rejects-valid-low-years S1 |
| W-531 | review | 2 | passed | 74 |  |
| W-531 | spec | 1 | passed | - |  |
| W-531 | spec | 2 | failed | 13 | spec×input-domain-missing-or-unenforceable S1, spec×input-domain-missing-or-unenforceable S1, spec×promise-unattainable-under-accepted-domain S1, spec×input-without-named-rejector S1 |
| W-531 | spec | 3 | passed | 50 |  |
| W-531 | spec | 4 | failed | 6 | spec×input-without-named-rejector S1 |
| W-531 | spec | 5 | passed | 47 |  |
| W-531 | spec | 6 | passed | 43 |  |
| W-531 | spec | 7 | passed | 4 |  |
| W-531 | spec | 8 | passed | 135 |  |
| W-531 | spec | 9 | passed | 102 |  |
| W-576 | review | 2 | passed | 2159 |  |

- no loop

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| W-531 | ci/W-531-tests-2b5388be.log | gate×tests |  |

Classes in more than one opus, 2026-11-06..2026-11-19:
- class gate×tests seen in 6 opera: W-509, W-531, W-558, W-563, W-572, W-648
- class interface×validation-order-masks-errors seen in 3 opera: W-543, W-547, W-648
- class review×census-misses-ordinary-direct-binding-forms seen in 2 opera: W-531, W-563
- class review×evidence-backfilled-or-absent seen in 4 opera: W-488, W-541, W-669, W-675
- class review×fail-open-on-malformed-records-patched-per-site seen in 4 opera: W-525, W-547, W-558, W-563
- class review×fix-round-census-misses-reachable-paths seen in 2 opera: W-531, W-675
- class security×symlink-parent-write-escape seen in 2 opera: W-542, W-543
- class spec×input-domain-missing-or-unenforceable seen in 10 opera: W-227, W-525, W-530, W-531, W-547, W-558, W-573, W-610, W-665, W-666
- class spec×promise-unattainable-under-accepted-domain seen in 9 opera: W-227, W-488, W-509, W-512, W-525, W-531, W-543, W-547, W-604
- class tests×one-sided-bound-assertion seen in 2 opera: W-604, W-645
- class tests×ruled-case-uncovered seen in 4 opera: W-525, W-542, W-547, W-608
- class tests×security-boundary-cases-uncovered seen in 2 opera: W-227, W-666

#### Owed cause fixes

- OWED class gate×tests (W-509, W-531, W-558, W-563, W-572, W-648): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class review×fix-round-census-misses-reachable-paths (W-531, W-675): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class tests×one-sided-bound-assertion (W-604, W-645): no lesson of it names a greenlit cause-fix opus in addressed_by

#### Proposed improvements

- census×owed: Change: a clerk files one lesson of class review×fix-round-census-misses-reachable-paths from W-531 review r1 with `addressed_by: "W-680"` (greenlit cause fix, deferred by D-234). The class's six older lessons name W-184 and W-260, which are both halted. Evidence: this entry's OWED line (W-531, W-675); ci/W-531-review-1.log; opera/W-680.md:3. Owner: eng-lead. Route: W-680 (deferred).
- owed-restamps-unrun: Change: none new, because 2026-11-18's gate×tests×owed and tests×one-sided-bound-assertion×owed still stand unrun. The landing gap that owed-proposals-unlanded waited on closed with #1323, so they go in the next records PR. Evidence: both OWED lines repeat here; lessons/L-115.md still has `"W-201"`. Owner: producer. Route: next records PR.
- prose-restamp-at-w700: Change: W-700's switch (`lesson_fix_required_from: 2026-11-20`) will block the 12 prose lessons L-225, L-229, L-230, L-232, L-233, L-235, L-236, L-238, L-240, L-241, L-243 and L-245. W-700's builder restamps each one by script from its body's `Fix: prose:` line, on the same branch. Evidence: those lessons (no addressed_by today, because check accepts only an opus, a rule or a decision: rules/process.ts:338-343). Owner: eng-lead. Route: W-700 (E1).
- wrong-checkout-paths×own-opus: Change: file one ops opus for a rule that refuses CLI path arguments aimed at the wrong checkout. D-234's 3+ recurrence admits it, and the lessons-actionable meet Q4 already called for it. Evidence: L-245 (z, aa) is the 4th case after L-208, L-210 and L-212; no such opus is in queue.yml. Owner: ops-lead. Route: producer files and ranks it.
- kit-preflight: Change: one kept kit preflight script run before every kit dispatch. It runs `bash -n`, uses a `bash <path>` call, stops the kit on any step's non-zero exit, and checks that each guard tests the kind it names. It takes in L-215's `node --check` call. Evidence: L-225, L-229, L-232 (five kit-script points in s54-s57). Owner: ops-lead. Route: scripts/ (ops, no opus).

### 2026-11-20

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| W-503 | 21827 | 3 | S1 2, S2 1 |
| W-699 | 1062 | 3 | S1 3 |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-503 | review | 3 | passed | 276 |  |
| W-503 | review | 4 | passed | 108 |  |
| W-503 | spec | 24 | passed | 1022 |  |
| W-503 | spec | 25 | passed | 4 |  |
| W-503 | spec | 26 | passed | 55 |  |
| W-699 | review | 1 | failed | - | mechanism×identity-normalization-not-centralized S1 |
| W-699 | review | 2 | passed | 52 |  |
| W-699 | spec | 3 | passed | 689 |  |
| W-699 | spec | 4 | failed | 10 | design×indirection-duplicates-source-of-truth S1 |

- no loop

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| W-503 | ci/W-503-tests-52077a7a.log | gate×W-361, gate×W-366 | W-361-b2, W-366-b2 |

Classes in more than one opus, 2026-11-07..2026-11-20:
- class gate×tests seen in 5 opera: W-531, W-558, W-563, W-572, W-648
- class interface×validation-order-masks-errors seen in 3 opera: W-543, W-547, W-648
- class mechanism×red-certifies-wrong-tree seen in 2 opera: W-503, W-645
- class review×census-misses-ordinary-direct-binding-forms seen in 2 opera: W-531, W-563
- class review×evidence-backfilled-or-absent seen in 4 opera: W-488, W-541, W-669, W-675
- class review×fail-open-on-malformed-records-patched-per-site seen in 5 opera: W-525, W-547, W-558, W-563, W-699
- class review×fix-round-census-misses-reachable-paths seen in 2 opera: W-531, W-675
- class security×symlink-parent-write-escape seen in 2 opera: W-542, W-543
- class spec×input-domain-missing-or-unenforceable seen in 10 opera: W-227, W-525, W-530, W-531, W-547, W-558, W-573, W-610, W-665, W-666
- class spec×promise-unattainable-under-accepted-domain seen in 8 opera: W-227, W-488, W-512, W-525, W-531, W-543, W-547, W-604
- class tests×one-sided-bound-assertion seen in 2 opera: W-604, W-645
- class tests×ruled-case-uncovered seen in 4 opera: W-525, W-542, W-547, W-608
- class tests×security-boundary-cases-uncovered seen in 2 opera: W-227, W-666

#### Owed cause fixes

- OWED class gate×tests (W-531, W-558, W-563, W-572, W-648): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class review×fix-round-census-misses-reachable-paths (W-531, W-675): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class tests×one-sided-bound-assertion (W-604, W-645): no lesson of it names a greenlit cause-fix opus in addressed_by

#### Spec measure (D-246, the qa-lead's)

Window: the first 5 opera whose spec starts after W-699 was done (2026-11-20T08:31:05.055Z). Escapes: lessons of class escape×delta-rule naming the opus. Spec hours: greenlit to the spec gate passed, reported, not gated.

| Opus | Kind | Spec review rounds | Skipped reviews | Escapes | Spec hours |
|---|---|---|---|---|---|
| none yet | | | | | |

- ui: 0 opera; median n/a, max n/a
- engineering: 0 opera; median n/a, max n/a
D-246 measure: 0 of 5 opera; median n/a (pass at most 2), max n/a (pass at most 4), escapes 0 (pass 0): PENDING

#### Proposed improvements

- retro-input-open-points: Change: none, because no open point remains. acta/2026-11-19-retro-input.md closed (a)-(bb) as L-225..L-245 and acta/2026-11-20-retro-input.md closed (hhhh)-(oooo) and both audits' items as L-246..L-265. Nothing needs filing or folding per D-234 today. Evidence: the `## Closed` section of each file. Owner: qa-lead. Route: none.
- owed-restamps-unrun×records-pr: Change: none new, because 2026-11-18's gate×tests×owed and tests×one-sided-bound-assertion×owed and 2026-11-19's census×owed are all still unrun. The producer puts all three in the records PR now landing the lessons being filed in main, so the three OWED lines clear. Evidence: this entry's three OWED lines. No lesson of class gate×tests exists in L-001..L-269. lessons/L-115.md:8 still reads `"W-201"` (halted), not W-659. No review×fix-round-census-misses-reachable-paths lesson names W-680 (L-091, L-129, L-146, L-153 name W-184; L-175, L-180 name W-260). Owner: producer. Route: lesson (the next records PR; W-596, W-659, W-680 stay deferred).
- w699-repeat-classes×lessons: Change: a clerk files two lessons with `addressed_by: "W-699"` (done). One is for W-699 spec r4, design×indirection-duplicates-source-of-truth S1. The other is for W-699 review r1, mechanism×identity-normalization-not-centralized S1. W-699 fixed both in-opus (title amendments 2026-11-20T02:40Z and 04:38Z). With the first lesson, lesson.recurrent stops pointing that class at W-117 and W-138, which are both halted. The second records that the class recurred after its earlier fix W-089 was done (L-046). Evidence: ci/W-699-spec-4.log:15; ci/W-699-review-1.log:14, closed in ci/W-699-review-2.log:17. The `lesson.recurrent` line in ci/W-699-light-453d1789.log:1545. Owner: design-lead (design×), eng-lead (mechanism×). Route: lesson.
- fail-open-records×w185-rank: Change: the producer reweighs W-185 (greenlit, high, "records checked once, at load"; deferred by D-234) against the queue. The class review×fail-open-on-malformed-records-patched-per-site gained its 5th opus in this window with W-699 spec r2's S1. Its latest lessons name W-252 (halted) and W-185 (not done). Evidence: this entry's class line (W-525, W-547, W-558, W-563, W-699); ci/W-699-spec-2.log:14; queue.yml:71. Owner: eng-lead. Route: fold into W-185 (producer ranks).
- prose-restamp-at-w700×grown: Change: none new, because 2026-11-19's prose-restamp-at-w700 still stands. Its set has grown: `check` in this clone lists 61 lesson.unfixed advisories. That includes L-246..L-260 and L-262..L-269 (every new lesson except L-261), so W-700's restamp script must read the full unfixed set at its branch head, not the 12 named on 2026-11-19. Evidence: `npm run -s check -- studio --repo .` in this clone (PASS, 0 blocking, 61 lesson.unfixed). Owner: eng-lead. Route: fold into W-700.
- w503-gate×palette-rows: Change: none, because the W-361-b2 and W-366-b2 failures happened on one W-503 tree only (52077a7a, exit 1). W-503's later test trees (5d9b14af, 740ac136, cbae336f, 19462921) exit 0. The gate caught a palette regression in-round, which is its job. Evidence: ci/W-503-tests-52077a7a.log:147-152; the other ci/W-503-tests-*.log headers. Owner: qa-lead. Route: none.
- red-tree×w503: Change: none, because W-503's sighting of mechanism×red-certifies-wrong-tree (spec r13, 2026-11-14T06:57Z) predates the done cause fix W-645 (end 2026-11-16T15:55Z). No sighting has followed it. Evidence: ci/W-503-spec-13.log:15; opera/W-645.md. Owner: eng-lead. Route: none.
- d246-measure: Change: none, because the window has 0 of 5 opera so far (PENDING). Evidence: this entry's Spec measure table. Owner: qa-lead. Route: none.

### 2026-11-21

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| W-504 | 2814 | 1 | S1 1 |
| W-546 | 649 | 3 | S1 3 |
| W-697 | 5883 | 3 | S1 3 |
| W-700 | 1523 | 2 | S1 2 |
| W-702 | 1114 | 1 | S1 2 |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-504 | review | 2 | passed | 742 |  |
| W-504 | review | 3 | passed | 205 |  |
| W-504 | spec | 9 | passed | 1282 |  |
| W-504 | spec | 10 | passed | 5 |  |
| W-504 | spec | 11 | passed | 24 |  |
| W-546 | review | 1 | failed | - | review×fail-open-on-malformed-records-patched-per-site S1 |
| W-546 | review | 2 | failed | 66 | review×fail-open-on-malformed-records-patched-per-site S1 |
| W-546 | review | 3 | passed | 213 |  |
| W-546 | spec | 1 | passed | - |  |
| W-546 | spec | 2 | failed | 38 | review×fail-open-on-malformed-records-patched-per-site S1 |
| W-546 | spec | 3 | passed | 187 |  |
| W-546 | spec | 4 | passed | 110 |  |
| W-697 | review | 1 | failed | - | security×symlink-parent-write-escape S1 |
| W-697 | review | 2 | passed | 139 |  |
| W-702 | review | 2 | passed | 642 |  |
| W-702 | review | 3 | passed | 129 |  |

- LOOP W-546 review: class review×fail-open-on-malformed-records-patched-per-site, rounds 1-2 (minutes since previous round: r1 -, r2 66)

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| none | | | |

Classes in more than one opus, 2026-11-08..2026-11-21:
- class gate×tests seen in 5 opera: W-531, W-558, W-563, W-572, W-648
- class interface×validation-order-masks-errors seen in 3 opera: W-543, W-547, W-648
- class mechanism×red-certifies-wrong-tree seen in 2 opera: W-503, W-645
- class review×census-misses-ordinary-direct-binding-forms seen in 2 opera: W-531, W-563
- class review×evidence-backfilled-or-absent seen in 4 opera: W-488, W-541, W-669, W-675
- class review×fail-open-on-malformed-records-patched-per-site seen in 6 opera: W-546, W-547, W-558, W-563, W-699, W-702
- class review×fix-round-census-misses-reachable-paths seen in 2 opera: W-531, W-675
- class security×symlink-parent-write-escape seen in 3 opera: W-542, W-543, W-697
- class spec×input-domain-missing-or-unenforceable seen in 9 opera: W-227, W-531, W-547, W-558, W-573, W-610, W-665, W-666, W-697
- class spec×input-without-named-rejector seen in 2 opera: W-531, W-700
- class spec×promise-unattainable-under-accepted-domain seen in 7 opera: W-227, W-488, W-512, W-531, W-543, W-547, W-604
- class tests×one-sided-bound-assertion seen in 3 opera: W-604, W-645, W-700
- class tests×ruled-case-uncovered seen in 3 opera: W-542, W-547, W-608
- class tests×security-boundary-cases-uncovered seen in 2 opera: W-227, W-666

#### Owed cause fixes

- OWED class gate×tests (W-531, W-558, W-563, W-572, W-648): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class review×fix-round-census-misses-reachable-paths (W-531, W-675): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class tests×one-sided-bound-assertion (W-604, W-645, W-700): no lesson of it names a greenlit cause-fix opus in addressed_by

#### Spec measure (D-246, the qa-lead's)

Window: the first 5 opera whose spec starts after W-699 was done (2026-11-20T08:31:05.055Z). Escapes: lessons of class escape×delta-rule naming the opus. Spec hours: greenlit to the spec gate passed, reported, not gated.

| Opus | Kind | Spec review rounds | Skipped reviews | Escapes | Spec hours |
|---|---|---|---|---|---|
| W-702 | engineering | 1 | 0 | 0 | n/a |
| W-546 | engineering | 2 | 0 | 0 | n/a |

- ui: 0 opera; median n/a, max n/a
- engineering: 2 opera; median 1.5, max 2
D-246 measure: 2 of 5 opera; median 1.5 (pass at most 2), max 2 (pass at most 4), escapes 0 (pass 0): PENDING

#### Proposed improvements

- retro-input-open-points: Change: none, because both retro inputs are closed and no open point remains. acta/2026-11-19-retro-input.md closed (a)-(bb) as L-225..L-245, and acta/2026-11-20-retro-input.md closed its points as L-246..L-265. Nothing needs filing or folding per D-234 today. Evidence: acta/2026-11-19-retro-input.md:50; acta/2026-11-20-retro-input.md:52. Owner: qa-lead. Route: none.
- w546-loop×fail-open-records: Change: a clerk files one lesson of class review×fail-open-on-malformed-records-patched-per-site with `addressed_by: "W-185"`, naming W-546 (spec r2, review r1, review r2) and W-702 (review r1). W-546 looped twice on the same class before review r3 passed: each round closed one malformed `studio/bisellium.yml` shape at its read site, and the next round found a sibling shape. The class is now in 6 opera. No lesson yet names W-546 or W-702 for it, and its latest lessons name W-252 (halted) and W-185 (greenlit, not done). This repeats 2026-11-20's fail-open-records×w185-rank with one more opus: the producer reweighs W-185 against the queue. Evidence: acta/improvements.md:1777 (LOOP line); acta/improvements.md:1791; ci/W-546-spec-2.log:14; ci/W-546-review-1.log:14; ci/W-546-review-2.log:14, closed in ci/W-546-review-3.log:17; ci/W-702-review-1.log:14; lessons/L-195.md:8; queue.yml:71. Owner: eng-lead. Route: lesson (fold target W-185; the producer ranks it).
- w697-symlink×w455: Change: a clerk files one lesson of class security×symlink-parent-write-escape with `addressed_by: "W-455"`, naming W-697 review r1. `ensureRealDirectory` checked only the parents, so the kept `certify.log` leaf symlink was followed. W-455 (greenlit, "the containment helper refuses a symlinked final file") is the kept cause fix for exactly this leaf case. The class's only lessons (L-063, L-080, L-084) name W-163, which is done, and it is now in 3 opera. W-697 fixed its own site in-opus. The producer weighs W-455's rank, since it is deferred by D-234. Evidence: ci/W-697-review-1.log:14; ci/W-697-review-2.log:14; acta/improvements.md:1793; lessons/L-084.md:8; opera/W-455.md:3; queue.yml:121. Owner: eng-lead. Route: lesson (fold target W-455).
- w700-one-sided-bound×owed: Change: none new, because 2026-11-20's owed-restamps-unrun×records-pr still stands unrun and covers this. Its set has grown: W-700 review r1 is the class's 3rd opus. lessons/L-115.md:8 still names W-201 (halted), not W-659 (greenlit cause fix), so the OWED line and the lesson.recurrent advisory (W-138, halted) stay. Evidence: ci/W-700-review-1.log:14; acta/improvements.md:1797; acta/improvements.md:1805; lessons/L-115.md:8; lessons/L-066.md:7. Owner: producer. Route: lesson (the next records PR restamps to W-659).
- owed-gate×tests-and-census: Change: none new, because both still fall under 2026-11-20's owed-restamps-unrun×records-pr, which is unrun. The gate×tests and review×fix-round-census-misses-reachable-paths OWED lines repeat unchanged, and no lesson names W-596 or W-680. Evidence: acta/improvements.md:1803; acta/improvements.md:1804. Owner: producer. Route: lesson (the next records PR).
- w700-rejector×lesson: Change: a clerk files one lesson of class spec×input-without-named-rejector for W-700 spec r2's S1, and names W-546 spec r2's advisory #2 as a second sighting. The class recurs although every fix opus its lessons name (W-196, W-215, W-236, W-240, W-246, W-255) is done. Both sightings were fixed in-opus. It is in 2 opera this window, so there is no own opus under D-234. Evidence: ci/W-700-spec-2.log:16; ci/W-546-spec-2.log:15; acta/improvements.md:1795; lessons/L-185.md:8. Owner: design-lead. Route: lesson.
- prose-restamp-at-w700×landed: Change: none, because W-700 is done and 2026-11-20's prose-restamp-at-w700×grown is met. lesson.unfixed is down from 61 advisories to 19 in this clone, and all 19 (L-198..L-216) were filed before the `lesson_fix_required_from: "2026-11-20"` switch, so they stay advisory. Evidence: bisellium.yml:59; lessons/L-198.md:3; lessons/L-216.md:3; `npm run -s check -- studio --repo .` in this clone. Owner: eng-lead. Route: none.
- w504-readiness-sibling: Change: none, because W-504's one failed round (spec r4, ui×readiness-ignores-sibling-read S1) is a single-opus class and was fixed in-opus. W-504 review r1's three findings were all advisory. Evidence: ci/W-504-spec-4.log:14; ci/W-504-review-1.log:15. Owner: design-lead. Route: none.
- d246-measure: Change: none, because the window has 2 of 5 opera (W-702, W-546): median 1.5 (pass at most 2), max 2 (pass at most 4) and 0 escapes, so it is PENDING and on track. Evidence: acta/improvements.md:1818. Owner: qa-lead. Route: none.

### 2026-11-22

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| W-712 | 749 | 2 | S1 4 |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-704 | spec | 1 | passed | - |  |
| W-704 | spec | 2 | failed | 76 | spec×promise-unattainable-under-accepted-domain S1, review×fail-open-on-malformed-records-patched-per-site S1, review×fail-open-on-malformed-records-patched-per-site S1, spec×input-domain-missing-or-unenforceable S1 |
| W-704 | spec | 3 | passed | 676 |  |
| W-704 | spec | 4 | failed | 82 | review×fail-open-on-malformed-records-patched-per-site S1, review×fail-open-on-malformed-records-patched-per-site S1 |
| W-712 | review | 1 | failed | - | tests×ruled-case-uncovered S1, review×fail-open-on-malformed-records-patched-per-site S1 |
| W-712 | review | 2 | passed | 320 |  |
| W-712 | review | 3 | passed | 80 |  |
| W-712 | spec | 1 | passed | - |  |
| W-712 | spec | 2 | failed | 34 | spec×input-domain-missing-or-unenforceable S1, tests×ruled-case-uncovered S1 |
| W-712 | spec | 3 | passed | 93 |  |
| W-712 | spec | 4 | passed | 44 |  |
| W-712 | spec | 5 | passed | 290 |  |
| W-712 | spec | 6 | passed | 53 |  |
| W-716 | spec | 1 | passed | - |  |
| W-716 | spec | 2 | failed | 8 | spec×input-without-named-rejector S1, spec×promise-unattainable-under-accepted-domain S1 |

- no loop

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| none | | | |

Classes in more than one opus, 2026-11-09..2026-11-22:
- class gate×tests seen in 5 opera: W-531, W-558, W-563, W-572, W-648
- class interface×validation-order-masks-errors seen in 3 opera: W-543, W-547, W-648
- class mechanism×red-certifies-wrong-tree seen in 2 opera: W-503, W-645
- class review×census-misses-ordinary-direct-binding-forms seen in 2 opera: W-531, W-563
- class review×evidence-backfilled-or-absent seen in 3 opera: W-488, W-669, W-675
- class review×fail-open-on-malformed-records-patched-per-site seen in 8 opera: W-546, W-547, W-558, W-563, W-699, W-702, W-704, W-712
- class review×fix-round-census-misses-reachable-paths seen in 2 opera: W-531, W-675
- class security×symlink-parent-write-escape seen in 2 opera: W-543, W-697
- class spec×input-domain-missing-or-unenforceable seen in 13 opera: W-301, W-531, W-547, W-558, W-573, W-610, W-612, W-644, W-665, W-666, W-697, W-704, W-712
- class spec×input-without-named-rejector seen in 4 opera: W-531, W-612, W-700, W-716
- class spec×promise-unattainable-under-accepted-domain seen in 9 opera: W-488, W-512, W-531, W-543, W-547, W-604, W-612, W-704, W-716
- class tests×one-sided-bound-assertion seen in 3 opera: W-604, W-645, W-700
- class tests×ruled-case-uncovered seen in 3 opera: W-547, W-608, W-712

#### Owed cause fixes

- OWED class gate×tests (W-531, W-558, W-563, W-572, W-648): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class review×fix-round-census-misses-reachable-paths (W-531, W-675): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class tests×one-sided-bound-assertion (W-604, W-645, W-700): no lesson of it names a greenlit cause-fix opus in addressed_by

#### Spec measure (D-246, the qa-lead's)

Window: the first 5 opera whose spec starts after W-699 was done (2026-11-20T08:31:05.055Z). Escapes: lessons of class escape×delta-rule naming the opus. Spec hours: greenlit to the spec gate passed, reported, not gated.

| Opus | Kind | Spec review rounds | Skipped reviews | Escapes | Spec hours |
|---|---|---|---|---|---|
| W-702 | engineering | 1 | 0 | 0 | n/a |
| W-546 | engineering | 2 | 0 | 0 | n/a |
| W-712 | engineering | 3 | 0 | 0 | n/a |
| W-704 | engineering | 2 (spec open) | 0 | 0 | n/a |
| W-716 | engineering | 1 (spec open) | 0 | 0 | n/a |

- ui: 0 opera; median n/a, max n/a
- engineering: 5 opera; median 2, max 3
D-246 measure: 5 of 5 opera; median 2 (pass at most 2), max 3 (pass at most 4), escapes 0 (pass 0): PENDING

#### Proposed improvements

- retro-input: Change: none, because both retro inputs are closed and no open point remains (2026-11-19's points went to L-225..L-245, 2026-11-20's to L-246..L-265), the same as 2026-11-21's retro-input-open-points. Evidence: acta/2026-11-19-retro-input.md:50; acta/2026-11-20-retro-input.md:52. Owner: qa-lead. Route: none.
- fail-open×w704-w712: Change: a clerk files one lesson of class review×fail-open-on-malformed-records-patched-per-site with `addressed_by: "W-185"`, naming W-704 spec r2 (findings 2-3) and r4 (findings 1-2) and W-712 review r1 (finding 2). The class is now in 8 opera, up from 6. D-266 carries a census-wide sweep into W-704's build, but it covers only W-704's readers and dies with W-704. It does not make records fail closed at load, which is W-185's cause fix. W-712 fixed its site in-opus (review r2 passed). This follows 2026-11-21's w546-loop×fail-open-records (landed as L-321): the producer reweighs W-185, whose queue line still says 7 opera, once W-704's sweep lands. Evidence: acta/improvements.md:1843; acta/improvements.md:1845; acta/improvements.md:1846; acta/improvements.md:1872; ci/W-704-spec-2.log:15; ci/W-704-spec-4.log:14; ci/W-712-review-1.log:15; decisions/D-266.md:29; lessons/L-321.md:8; queue.yml:69. Owner: eng-lead. Route: lesson (fold target W-185; the producer ranks it).
- w717-scope×spec-classes: Change: none to W-717, because its shape linter covers parser shape only (header, ledger, quoting, Prototype line, gate rows, red command, and brief.admission per L-335). That clears L-323's owed sign-time rejector-cell check. It does not catch a missing input row, a missing domain or an unattainable promise, so the three spec classes below route to their kept cause-fix opera, not to W-717. Evidence: opera/W-717.md:22; lessons/L-335.md:11; lessons/L-323.md:8. Owner: design-lead. Route: none.
- input-domain×w414: Change: a clerk files one lesson of class spec×input-domain-missing-or-unenforceable with `addressed_by: "W-414"`, naming W-704 spec r2 (finding 4) and W-712 spec r2 (finding 1). The class is in 13 opera, but its latest lessons (L-189, L-196) name W-255, which is done. W-414 (greenlit, deferred by D-234) is the kept cause fix and names this class in its title. Both sightings were fixed in-opus or carried. The class recurs 3+ times and is already held by W-414, so no new opus: the producer weighs W-414's rank. Evidence: acta/improvements.md:1843; acta/improvements.md:1850; acta/improvements.md:1875; ci/W-704-spec-2.log:17; ci/W-712-spec-2.log:14; lessons/L-196.md:8; opera/W-414.md:3; queue.yml:110. Owner: design-lead. Route: lesson (fold target W-414; the producer ranks it).
- rejector×w716: Change: a clerk files one lesson of class spec×input-without-named-rejector with `addressed_by: "W-414"`, naming W-716 spec r2 (finding 1): the input boundary omits `checkWriteAuth` for both new routes. That is a missing row, not an empty Rejected-by cell, so L-323's admission rule and W-717 would not catch it. The class is in 4 opera, up from 2 on 2026-11-21's w700-rejector×lesson (landed as L-323), and W-414's title names it. Evidence: acta/improvements.md:1856; acta/improvements.md:1876; ci/W-716-spec-2.log:14; lessons/L-323.md:8; opera/W-414.md:3. Owner: design-lead. Route: lesson (fold target W-414).
- promise×w395: Change: a clerk files one lesson of class spec×promise-unattainable-under-accepted-domain with `addressed_by: "W-395"`, naming W-704 spec r2 (finding 1, multi-model routes) and W-716 spec r2 (finding 2, non-unique credential and key IDs). The class is in 9 opera. Its latest lessons (L-187, L-192) name W-255, which is done. W-395 (greenlit, high, deferred by D-234) is the kept cause fix: a per-row counter-input check before signing. Evidence: acta/improvements.md:1843; acta/improvements.md:1856; acta/improvements.md:1877; ci/W-704-spec-2.log:14; ci/W-716-spec-2.log:15; lessons/L-192.md:8; opera/W-395.md:3; queue.yml:105. Owner: design-lead. Route: lesson (fold target W-395; the producer ranks it).
- w712-cycle×ruled-case: Change: a clerk files one lesson of class tests×ruled-case-uncovered with `addressed_by: "W-414"`, naming W-712 spec r2 (finding 2) and review r1 (finding 1). W-712 took 749 min with 2 failed rounds (S1 4). Every blocker in those rounds belongs to a class above or to this one, all fixed in-opus, and W-712 is done. So it needs no W-712-specific change. W-414's title also names this class (3 opera). Evidence: acta/improvements.md:1836; acta/improvements.md:1846; acta/improvements.md:1850; acta/improvements.md:1879; ci/W-712-spec-2.log:15; ci/W-712-review-1.log:14; opera/W-712.md:6; opera/W-414.md:3. Owner: eng-lead. Route: lesson (fold target W-414).
- owed×unchanged: Change: none new, because the three OWED lines repeat unchanged and 2026-11-20's owed-restamps-unrun×records-pr still covers them unrun. lessons/L-115.md:8 still names W-201, not W-659. Evidence: acta/improvements.md:1883; acta/improvements.md:1884; acta/improvements.md:1885; acta/improvements.md:1738; lessons/L-115.md:8. Owner: producer. Route: lesson (the next records PR).
- d246-measure: Change: none, because the window is full (5 of 5 opera): median 2 is at its bound (at most 2), max 3 is within at most 4, and escapes are 0. It stays PENDING only while W-704 and W-716 specs are open. D-266 caps W-704 at no third spec round, so W-716's further rounds are the one count that can still move. Evidence: acta/improvements.md:1901; decisions/D-266.md:25. Owner: qa-lead. Route: none.

### 2026-11-23

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| none done | | | |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-667 | spec | 1 | passed | - |  |
| W-667 | spec | 2 | failed | 35 | spec×promise-unattainable-under-accepted-domain S1 |
| W-667 | spec | 3 | passed | 125 |  |
| W-667 | spec | 4 | passed | 57 |  |
| W-716 | spec | 3 | passed | 66 |  |
| W-716 | spec | 4 | passed | 6 |  |
| W-720 | spec | 1 | passed | - |  |
| W-720 | spec | 2 | passed | 10 |  |

- no loop

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| none | | | |

Classes in more than one opus, 2026-11-10..2026-11-23:
- class gate×tests seen in 5 opera: W-531, W-558, W-563, W-572, W-648
- class mechanism×red-certifies-wrong-tree seen in 2 opera: W-503, W-645
- class review×census-misses-ordinary-direct-binding-forms seen in 2 opera: W-531, W-563
- class review×evidence-backfilled-or-absent seen in 3 opera: W-488, W-669, W-675
- class review×fail-open-on-malformed-records-patched-per-site seen in 6 opera: W-546, W-563, W-699, W-702, W-704, W-712
- class review×fix-round-census-misses-reachable-paths seen in 2 opera: W-531, W-675
- class spec×input-domain-missing-or-unenforceable seen in 11 opera: W-301, W-531, W-573, W-610, W-612, W-644, W-665, W-666, W-697, W-704, W-712
- class spec×input-without-named-rejector seen in 4 opera: W-531, W-612, W-700, W-716
- class spec×promise-unattainable-under-accepted-domain seen in 8 opera: W-488, W-512, W-531, W-604, W-612, W-667, W-704, W-716
- class tests×one-sided-bound-assertion seen in 3 opera: W-604, W-645, W-700
- class tests×ruled-case-uncovered seen in 2 opera: W-608, W-712

#### Owed cause fixes

- OWED class gate×tests (W-531, W-558, W-563, W-572, W-648): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class review×fix-round-census-misses-reachable-paths (W-531, W-675): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class tests×one-sided-bound-assertion (W-604, W-645, W-700): no lesson of it names a greenlit cause-fix opus in addressed_by

#### Spec measure (D-246, the qa-lead's)

Window: the first 5 opera whose spec starts after W-699 was done (2026-11-20T08:31:05.055Z). Escapes: lessons of class escape×delta-rule naming the opus. Spec hours: greenlit to the spec gate passed, reported, not gated.

| Opus | Kind | Spec review rounds | Skipped reviews | Escapes | Spec hours |
|---|---|---|---|---|---|
| W-702 | engineering | 1 | 0 | 0 | n/a |
| W-546 | engineering | 2 | 0 | 0 | n/a |
| W-712 | engineering | 3 | 0 | 0 | n/a |
| W-704 | engineering | 2 (spec open) | 0 | 0 | n/a |
| W-716 | engineering | 2 (spec open) | 0 | 0 | n/a |

- ui: 0 opera; median n/a, max n/a
- engineering: 5 opera; median 2, max 3
D-246 measure: 5 of 5 opera; median 2 (pass at most 2), max 3 (pass at most 4), escapes 0 (pass 0): PENDING

#### Proposed improvements

- retro-input: Change: none, because both retro inputs dated 2026-11-19 or later are closed and no open point remains (2026-11-19's points went to L-225..L-245, 2026-11-20's to L-246..L-265), as 2026-11-22's retro-input already found. Evidence: acta/2026-11-19-retro-input.md:48; acta/2026-11-20-retro-input.md:50; acta/improvements.md:1905. Owner: qa-lead. Route: none.
- promise×w667: Change: the clerk filing 2026-11-22's promise×w395 (still unrun: no lesson names W-395) adds W-667 spec r2 (finding 1) as a third sighting in that same lesson, `addressed_by: "W-395"`. It is not a new lesson. The Inbox badge promise had four writers but only one was in Files owned, so a counter-input row would have shown that the promise could not be met. W-667 fixed it in-opus (spec r4 closed it). The class is in 8 opera this window. Evidence: acta/improvements.md:1926; acta/improvements.md:1951; acta/improvements.md:1910; ci/W-667-spec-2.log:14; ci/W-667-spec-4.log:15; opera/W-395.md:3. Owner: design-lead. Route: lesson (fold target W-395; the producer ranks it).
- w720-uncarriable×lesson: Change: a clerk files one lesson of class process×opus-filed-for-uncarriable-change for W-720, with prose `addressed_by`. W-720 was filed at 11:35Z and ran two spec rounds (13:32Z, 13:42Z), then was halted at 14:11Z. The reason: buildReviewDrift refuses any opus whose qa-lead row differs from master's, so no opus could ever carry that row. Fix line: before filing an opus that changes a roster row the review checker pins, the producer checks it against buildReviewDrift and routes the change to a hand PR. It is a single-opus class, so it gets no own opus under D-234. Evidence: acta/improvements.md:1931; acta/improvements.md:1932; ci/W-720-spec-1.log:8; ci/W-720-spec-2.log:8; opera/W-720.md; decisions/D-269.md:136-139. Owner: producer. Route: lesson.
- owed×unchanged: Change: none new, because the three OWED lines repeat unchanged and 2026-11-22's owed×unchanged (from 2026-11-20's owed-restamps-unrun×records-pr) still covers them unrun. lessons/L-115.md:8 still names W-201, not W-659. Evidence: acta/improvements.md:1957-1959; acta/improvements.md:1912; lessons/L-115.md:8. Owner: producer. Route: lesson (the next records PR).
- d246-measure: Change: none, because the window is still 5 of 5 opera with median 2 (at most 2), max 3 (at most 4) and 0 escapes. W-716's spec r4 passed (2026-11-23T00:57Z) and its reviewer-round count is 2, so it holds at the bound. It stays PENDING while W-704 and W-716 are marked spec open, which leaves 2026-11-22's d246-measure as it was. Evidence: acta/improvements.md:1971; acta/improvements.md:1975; ci/W-716-spec-4.log:7; acta/improvements.md:1913. Owner: qa-lead. Route: none.

### 2026-11-24

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| W-704 | 2959 | 4 | S1 8 |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-704 | review | 1 | failed | - | review×evidence-backfilled-or-absent S1 |
| W-704 | review | 2 | passed | 120 |  |
| W-704 | review | 3 | failed | 284 | design×indirection-duplicates-source-of-truth S1 |
| W-704 | review | 4 | passed | 81 |  |
| W-704 | spec | 15 | passed | 698 |  |
| W-721 | spec | 1 | passed | - |  |
| W-721 | spec | 2 | passed | 46 |  |
| W-721 | spec | 3 | passed | 31 |  |
| W-721 | spec | 4 | passed | 0 |  |
| W-726 | spec | 1 | passed | - |  |
| W-726 | spec | 2 | passed | 13 |  |
| W-727 | spec | 1 | passed | - |  |
| W-727 | spec | 2 | failed | 6 | untagged S1 |
| W-730 | spec | 1 | passed | - |  |
| W-730 | spec | 2 | passed | 0 |  |
| W-730 | spec | 3 | passed | 47 |  |
| W-730 | spec | 4 | passed | 0 |  |

- no loop

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| none | | | |

Classes in more than one opus, 2026-11-11..2026-11-24:
- class design×indirection-duplicates-source-of-truth seen in 2 opera: W-699, W-704
- class gate×tests seen in 3 opera: W-531, W-563, W-648
- class mechanism×red-certifies-wrong-tree seen in 2 opera: W-503, W-645
- class review×census-misses-ordinary-direct-binding-forms seen in 2 opera: W-531, W-563
- class review×evidence-backfilled-or-absent seen in 4 opera: W-488, W-669, W-675, W-704
- class review×fail-open-on-malformed-records-patched-per-site seen in 6 opera: W-546, W-563, W-699, W-702, W-704, W-712
- class review×fix-round-census-misses-reachable-paths seen in 2 opera: W-531, W-675
- class spec×input-domain-missing-or-unenforceable seen in 11 opera: W-301, W-531, W-573, W-610, W-612, W-644, W-665, W-666, W-697, W-704, W-712
- class spec×input-without-named-rejector seen in 4 opera: W-531, W-612, W-700, W-716
- class spec×promise-unattainable-under-accepted-domain seen in 8 opera: W-488, W-512, W-531, W-604, W-612, W-667, W-704, W-716
- class tests×one-sided-bound-assertion seen in 3 opera: W-604, W-645, W-700
- class tests×ruled-case-uncovered seen in 2 opera: W-608, W-712

#### Owed cause fixes

- OWED class gate×tests (W-531, W-563, W-648): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class review×fix-round-census-misses-reachable-paths (W-531, W-675): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class tests×one-sided-bound-assertion (W-604, W-645, W-700): no lesson of it names a greenlit cause-fix opus in addressed_by

#### Spec measure (D-246, the qa-lead's)

Window: the first 5 opera whose spec starts after W-699 was done (2026-11-20T08:31:05.055Z). Escapes: lessons of class escape×delta-rule naming the opus. Spec hours: greenlit to the spec gate passed, reported, not gated.

| Opus | Kind | Spec review rounds | Skipped reviews | Escapes | Spec hours |
|---|---|---|---|---|---|
| W-702 | engineering | 1 | 0 | 0 | n/a |
| W-546 | engineering | 2 | 0 | 0 | n/a |
| W-712 | engineering | 3 | 0 | 0 | n/a |
| W-704 | engineering | 2 | 11 | 0 | n/a |
| W-716 | engineering | 2 (spec open) | 0 | 0 | n/a |

- ui: 0 opera; median n/a, max n/a
- engineering: 5 opera; median 2, max 3
D-246 measure: 5 of 5 opera; median 2 (pass at most 2), max 3 (pass at most 4), escapes 0 (pass 0): PENDING

#### Proposed improvements

- retro-input: Change: none, because both retro inputs dated 2026-11-19 or later are still closed, no newer retro input exists in acta/, and no open point remains, as 2026-11-23's retro-input already found. Evidence: acta/2026-11-19-retro-input.md:48; acta/2026-11-20-retro-input.md:50; acta/improvements.md:1979. Owner: qa-lead. Route: none.
- evidence×w704-slot: Change: a clerk files one lesson of class review×evidence-backfilled-or-absent with `addressed_by: "W-717"`, naming W-704 review r1 (finding 1). `packages/cli/src/w704-texts.test.ts` was only the second span of a Files-owned bullet, and under W-661's rule a later span is no path slot, so the light gates ran without the b4-b6 rows. Round 2 closed it by splitting the bullet; the slot reader still drops a test file named that way without a word. The class is in 4 opera, but its six older lessons name W-120 (done) or opus.red_content, and neither covers a light-gate set narrower than the brief's own test files. W-717's lint already runs the brief.admission parsers, so its brief takes the fold: refuse a Files-owned bullet whose non-slot span names a `.test.` path. W-717 is kept and holds the fix, so no own opus despite 3+ (D-234). Evidence: acta/improvements.md:1995; acta/improvements.md:2026; ci/W-704-review-1.log:14; ci/W-704-review-2.log:17; lessons/L-071.md:8; lessons/L-021.md:7; opera/W-717.md:22. Owner: eng-lead. Route: lesson (fold target W-717's brief).
- indirection×w704: Change: a clerk files one lesson of class design×indirection-duplicates-source-of-truth with `addressed_by: "W-704"` (done), naming W-704 review r3 (finding 1). The kept roster writer and the text migration still wrote `permanent: true` for both aliases, against `studio/bisellium.yml`. As with W-699 spec r4 (L-277), the class showed up inside the opus whose title names its cause fix, and it was fixed in-opus (review r4 passed). W-725 (backlog) puts `permanent: true` back across the same four sites and its body already names all four, so it needs no fold. The class is in 2 opera, so no own opus. Evidence: acta/improvements.md:1997; acta/improvements.md:1998; acta/improvements.md:2022; ci/W-704-review-3.log:15; lessons/L-277.md:8; opera/W-704.md:3; opera/W-725.md:22. Owner: design-lead. Route: lesson.
- ruled-case×w727: Change: a clerk files one lesson of class tests×ruled-case-uncovered with `addressed_by: "W-414"`, naming W-727 spec r2 (finding 1): the accepted form "no `heavy_slots` reads 3" is neither pinned by `W-727-b1` nor declared unpinned. The finding is `[design: keeps]`, so it goes to W-727's build as a required fix with its b1 row. W-414's title names this class, the same route as 2026-11-22's w712-cycle×ruled-case. Evidence: acta/improvements.md:2007; ci/W-727-spec-2.log:14; acta/improvements.md:1911; opera/W-414.md:3. Owner: eng-lead. Route: lesson (fold target W-414).
- untagged×w329: Change: the same clerk files one lesson of class verdict×finding-class-tag-missing with `addressed_by: "W-329"`, naming W-727 spec r2. That S1 carries no `[class:]` tag even though prompts/spec-review.md:30 asks for one, and verdict recorded it anyway, so the class tables above count it as `untagged` and it is missing from every class line. W-412 spec r5 is the earlier sighting. W-329 (backlog, deferred by D-234) is the kept refusal ("verdict refuses one without"). The class is in 2 opera, so no own opus; the producer weighs W-329's rank. Evidence: acta/improvements.md:2007; acta/improvements.md:561; ci/W-727-spec-2.log:14; prompts/spec-review.md:30; opera/W-329.md:3; queue.yml:107. Owner: eng-lead. Route: lesson (fold target W-329; the producer ranks it).
- recurring×unrun: Change: none new, because the spec classes keep their routes and those routes are still unrun. 2026-11-22's input-domain×w414, rejector×w716 and promise×w395, and 2026-11-23's promise×w667, are not filed: no lesson in studio/lessons/ names W-414 or W-395. Fail-open, in 6 opera, is already held by L-321's W-185. The producer puts those lessons in the next records PR. Evidence: acta/improvements.md:2027; acta/improvements.md:2029; acta/improvements.md:2031; acta/improvements.md:1908; acta/improvements.md:1909; acta/improvements.md:1910; acta/improvements.md:1980; lessons/L-321.md:8. Owner: producer. Route: lesson (the next records PR).
- owed×unchanged: Change: none new, because the three OWED lines repeat. gate×tests lost W-558 only because the window moved, and it still has no `gate×tests` lesson. lessons/L-115.md:8 still names W-201, not W-659. 2026-11-20's owed-restamps-unrun×records-pr and 2026-11-23's owed×unchanged still cover them, unrun. Evidence: acta/improvements.md:2037-2039; acta/improvements.md:1738; acta/improvements.md:1982; lessons/L-115.md:8. Owner: producer. Route: lesson (the next records PR).
- w704-cycle: Change: none W-704-specific, because its 2959 min and 4 failed rounds (S1 8) break down into classes that this entry routes or 2026-11-22's proposals route, and W-704 is done. Evidence: acta/improvements.md:1989; acta/improvements.md:1907-1910. Owner: qa-lead. Route: none.
- d246-measure: Change: none, because the window still holds at median 2 (at most 2), max 3 (at most 4) and 0 escapes. W-704's spec is now closed at 2 reviewer rounds with 11 skipped reviews, and no escape×delta-rule lesson names it. The qa-lead judges its review r1 and r3 blockers to be build evidence and the roster writer, not a spec error that a skipped review hid, so neither counts as an escape. It stays PENDING only while W-716's spec is open. Evidence: acta/improvements.md:2050; acta/improvements.md:2051; acta/improvements.md:2055; decisions/D-246.md:21. Owner: qa-lead. Route: none.

### 2026-11-25

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| W-730 | 1138 | 1 | S1 1 |
| W-735 | 127 | 0 |  |
| W-738 | 178 | 0 |  |
| W-741 | 106 | 1 | S1 1 |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-730 | review | 2 | passed | 850 |  |
| W-735 | review | 1 | passed | - |  |
| W-735 | spec | 1 | passed | - |  |
| W-735 | spec | 2 | passed | 0 |  |
| W-738 | review | 1 | passed | - |  |
| W-738 | spec | 1 | passed | - |  |
| W-738 | spec | 2 | passed | 0 |  |
| W-739 | spec | 1 | passed | - |  |
| W-739 | spec | 2 | passed | 0 |  |
| W-741 | review | 1 | failed | - | review×fail-open-on-malformed-records-patched-per-site S1 |
| W-741 | review | 2 | passed | 25 |  |
| W-741 | spec | 1 | passed | - |  |
| W-741 | spec | 2 | passed | 0 |  |
| W-741 | spec | 3 | passed | 25 |  |
| W-741 | spec | 4 | passed | 0 |  |
| W-742 | spec | 1 | passed | - |  |
| W-742 | spec | 2 | passed | 0 |  |

- no loop

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| none | | | |

Classes in more than one opus, 2026-11-12..2026-11-25:
- class design×indirection-duplicates-source-of-truth seen in 2 opera: W-699, W-704
- class gate×tests seen in 3 opera: W-531, W-563, W-648
- class mechanism×red-certifies-wrong-tree seen in 2 opera: W-503, W-645
- class review×evidence-backfilled-or-absent seen in 5 opera: W-488, W-669, W-675, W-704, W-730
- class review×fail-open-on-malformed-records-patched-per-site seen in 6 opera: W-546, W-699, W-702, W-704, W-712, W-741
- class review×fix-round-census-misses-reachable-paths seen in 2 opera: W-531, W-675
- class spec×input-domain-missing-or-unenforceable seen in 10 opera: W-301, W-531, W-610, W-612, W-644, W-665, W-666, W-697, W-704, W-712
- class spec×input-without-named-rejector seen in 4 opera: W-531, W-612, W-700, W-716
- class spec×promise-unattainable-under-accepted-domain seen in 8 opera: W-488, W-512, W-531, W-604, W-612, W-667, W-704, W-716
- class tests×one-sided-bound-assertion seen in 3 opera: W-604, W-645, W-700
- class tests×ruled-case-uncovered seen in 2 opera: W-608, W-712

#### Owed cause fixes

- OWED class gate×tests (W-531, W-563, W-648): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class review×fix-round-census-misses-reachable-paths (W-531, W-675): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class tests×one-sided-bound-assertion (W-604, W-645, W-700): no lesson of it names a greenlit cause-fix opus in addressed_by

#### Spec measure (D-246, the qa-lead's)

Window: the first 5 opera whose spec starts after W-699 was done (2026-11-20T08:31:05.055Z). Escapes: lessons of class escape×delta-rule naming the opus. Spec hours: greenlit to the spec gate passed, reported, not gated.

| Opus | Kind | Spec review rounds | Skipped reviews | Escapes | Spec hours |
|---|---|---|---|---|---|
| W-702 | engineering | 1 | 0 | 0 | n/a |
| W-546 | engineering | 2 | 0 | 0 | n/a |
| W-712 | engineering | 3 | 0 | 0 | n/a |
| W-704 | engineering | 2 | 11 | 0 | n/a |
| W-716 | engineering | 2 (spec open) | 0 | 0 | n/a |

- ui: 0 opera; median n/a, max n/a
- engineering: 5 opera; median 2, max 3
D-246 measure: 5 of 5 opera; median 2 (pass at most 2), max 3 (pass at most 4), escapes 0 (pass 0): PENDING

#### Proposed improvements

- retro-input: Change: none, because both retro inputs dated 2026-11-19 or later are still closed, no newer retro input exists in acta/, and no open point remains, as 2026-11-24's retro-input already found. Evidence: acta/2026-11-19-retro-input.md:50; acta/2026-11-20-retro-input.md:52; acta/improvements.md:2059. Owner: qa-lead. Route: none.
- fail-open×w741: Change: a clerk files one lesson of class review×fail-open-on-malformed-records-patched-per-site with `addressed_by: "W-185"`, naming W-741 review r1 (finding 1): `respecAfter` read a re-spec outcome by `startsWith("passed")`, so `passed with notes` counted as passed; round 2 fixed that one site. L-356 filed the same finding under class `code×fail-open-on-malformed-records-patched-per-site` with a prose fix, so it neither counts toward this class (6 opera) nor names its kept cause fix. The two lax readers it left, `signedSpec` and `checkBriefStale`, still read `startsWith("passed")` on this tree. W-185 (greenlit, deferred by D-234) is the kept cause fix that L-321 already routes this class to, and it holds those reads, so no own opus despite 3+. Evidence: acta/improvements.md:2091; acta/improvements.md:2113; ci/W-741-review-1.log:14; lessons/L-356.md:4; lessons/L-356.md:8; lessons/L-321.md:8; packages/cli/src/next.ts:561 (repo root); packages/cli/src/rules/brief-stale.ts:81 (repo root); opera/W-185.md:3. Owner: eng-lead. Route: lesson (fold target W-185).
- evidence×w730-light: Change: a clerk files one lesson of class review×evidence-backfilled-or-absent naming W-730 review r1 (finding 1): the light-gate receipt handed to review read `exit code: 1` (failing on `traditio.present`), yet `next` ordered the review, because a passed full-gate run at the same tree also admits review. The reviewer held the failed receipt as false evidence; round 2 passed on a rerun receipt. So `next`'s admission and the review gate disagree on whether a failed light receipt beside passing full gates is evidence. W-613 (greenlit, deferred by D-234) owns light-gates-then-review ordering at the same tree, so its brief takes the fold: review is not ordered while the light receipt at the tree reads non-zero, or the packet marks the receipt superseded. The class is now in 5 opera, but W-613 is kept and holds the fix, so no own opus (D-234), as 2026-11-24's evidence×w704-slot already ruled for W-717. Evidence: acta/improvements.md:2073; acta/improvements.md:2112; ci/W-730-review-1.log:14; ci/W-730-review-2.log:14; packages/cli/src/next.ts:1511 (repo root); opera/W-613.md:22; acta/improvements.md:2060. Owner: eng-lead. Route: lesson (fold target W-613's brief).
- retro×late-landed-round: Change: a clerk files one lesson of class retro×round-landed-after-its-day-uncounted, with a prose fix: W-730 review r1 is dated 2026-11-24T17:28Z, but it is in neither 2026-11-24's nor 2026-11-25's rounds table (that entry shows only spec 1-4), while 2026-11-25's cycle table counts its failed round. The log reached master only after the 2026-11-24 entry was written, and `retro --daily` lists only rounds dated on its own day. The fix is that the retro also lists rounds whose log first landed on master since the previous entry. The class is in 1 opus, so no own opus. Evidence: ci/W-730-review-1.log:8; acta/improvements.md:2008; acta/improvements.md:2011; acta/improvements.md:2073; acta/improvements.md:2082. Owner: ops-lead. Route: lesson.
- recurring×unrun: Change: none new, because 2026-11-24's evidence×w704-slot, indirection×w704, ruled-case×w727 and untagged×w329 remain unfiled. s136-s137 filed L-356..L-361, but no lesson in studio/lessons/ names W-414, W-329 or W-395, and L-335 is the only one naming W-717, from before that entry. 2026-11-24's recurring×unrun still covers the older spec-class lessons. The producer puts all of them, and this entry's lessons, in the next records PR. Evidence: acta/improvements.md:2060; acta/improvements.md:2061; acta/improvements.md:2062; acta/improvements.md:2063; acta/improvements.md:2064; lessons/L-335.md:8. Owner: producer. Route: lesson (the next records PR).
- owed×unchanged: Change: none new, because the three OWED lines repeat as they were. lessons/L-115.md:8 still names W-201, not W-659, and 2026-11-24's owed×unchanged still covers them, unrun. Evidence: acta/improvements.md:2123-2125; acta/improvements.md:2065; lessons/L-115.md:8. Owner: producer. Route: lesson (the next records PR).
- clean×w735-w738-w739-w742: Change: none, because W-735 and W-738 each passed spec and review in one round each (127 and 178 cycle min), and W-739's and W-742's spec rounds 1-2 passed with no blocker. W-730's 1138 min and W-741's 106 min break down into the two lessons above. Evidence: acta/improvements.md:2074; acta/improvements.md:2075; acta/improvements.md:2089-2090; acta/improvements.md:2097-2098. Owner: qa-lead. Route: none.
- d246-measure: Change: none, because the window still holds at median 2 (at most 2), max 3 (at most 4) and 0 escapes; no new escape×delta-rule lesson names a window opus. It stays PENDING only while W-716's spec is open (W-716 still greenlit). Evidence: acta/improvements.md:2137; acta/improvements.md:2141; opera/W-716.md:6; decisions/D-246.md:21. Owner: qa-lead. Route: none.

### 2026-11-28

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| none done | | | |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| none | | | | | |

- no loop

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| none | | | |

Classes in more than one opus, 2026-11-15..2026-11-28:
- class design×indirection-duplicates-source-of-truth seen in 2 opera: W-699, W-704
- class gate×tests seen in 2 opera: W-531, W-648
- class review×evidence-backfilled-or-absent seen in 4 opera: W-669, W-675, W-704, W-730
- class review×fail-open-on-malformed-records-patched-per-site seen in 6 opera: W-546, W-699, W-702, W-704, W-712, W-741
- class review×fix-round-census-misses-reachable-paths seen in 2 opera: W-531, W-675
- class spec×input-domain-missing-or-unenforceable seen in 7 opera: W-531, W-612, W-665, W-666, W-697, W-704, W-712
- class spec×input-without-named-rejector seen in 4 opera: W-531, W-612, W-700, W-716
- class spec×promise-unattainable-under-accepted-domain seen in 6 opera: W-488, W-531, W-612, W-667, W-704, W-716

#### Owed cause fixes

- OWED class gate×tests (W-531, W-648): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class review×fix-round-census-misses-reachable-paths (W-531, W-675): no lesson of it names a greenlit cause-fix opus in addressed_by

#### Spec measure (D-246, the qa-lead's)

Window: the first 5 opera whose spec starts after W-699 was done (2026-11-20T08:31:05.055Z). Escapes: lessons of class escape×delta-rule naming the opus. Spec hours: greenlit to the spec gate passed, reported, not gated.

| Opus | Kind | Spec review rounds | Skipped reviews | Escapes | Spec hours |
|---|---|---|---|---|---|
| W-702 | engineering | 1 | 0 | 0 | n/a |
| W-546 | engineering | 2 | 0 | 0 | n/a |
| W-712 | engineering | 3 | 0 | 0 | n/a |
| W-704 | engineering | 2 | 11 | 0 | n/a |
| W-716 | engineering | 2 (spec open) | 0 | 0 | n/a |

- ui: 0 opera; median n/a, max n/a
- engineering: 5 opera; median 2, max 3
D-246 measure: 5 of 5 opera; median 2 (pass at most 2), max 3 (pass at most 4), escapes 0 (pass 0): PENDING

#### Proposed improvements

- retro-input: Change: none, because the two retro inputs dated 2026-11-19 or later remain closed, acta/ holds no newer one, and no open point is left, the same finding as 2026-11-25's retro-input. Evidence: acta/2026-11-19-retro-input.md:50; acta/2026-11-20-retro-input.md:52; acta/improvements.md:2145. Owner: qa-lead. Route: none.
- owed×window-age: Change: a clerk files one lesson of class retro×owed-clears-by-window-age, with a prose fix: an OWED line stays until a lesson of its class names a greenlit cause fix, whatever the 14-day window still holds. tests×one-sided-bound-assertion dropped off the OWED list today only because W-604, W-645 and W-700 aged out of the window, not because anything fixed it. lessons/L-115.md:8 still names W-201, which is halted (2026-11-20's owed-restamps-unrun×records-pr), while W-659 (greenlit, high) is the class's named cause fix. That entry and 2026-11-25's owed×unchanged routed the restamp, and it never ran, so the same clerk restamps L-115's `addressed_by` to W-659 in the same records PR. The class is new, so no own opus. Evidence: acta/improvements.md:2125; acta/improvements.md:2186-2187; acta/improvements.md:1738; acta/improvements.md:2150; lessons/L-115.md:8; opera/W-659.md:3. Owner: ops-lead. Route: lesson, plus the L-115 restamp (the next records PR).
- retro×missing-days: Change: a clerk files one lesson of class check×retro-daily-gap-unwarned, with a prose fix: `retro.daily.missing` names every UTC day since the newest entry, not only the previous day. The producer also orders a ladder-runner to run `retro --daily` for 2026-11-26 and 2026-11-27, as this run did for 11-28 and 11-29. Neither day has an entry, yet W-743's spec rounds 1 and 2 are dated 2026-11-26, so they appear in no rounds table. The rule reads only the previous UTC day, so once this entry lands it warns about neither gap. L-368 is the nearest class, but it covers a round that landed after its day's entry was written, not an entry that is missing. W-486 (the scheduler) is halted, so no kept opus holds this, and with the class seen once there is no own opus. Evidence: acta/improvements.md:2069; acta/improvements.md:2154; ci/W-743-spec-1.log:7; ci/W-743-spec-2.log:8; packages/cli/src/rules/process.ts:346-351 (repo root); lessons/L-368.md:8; opera/W-486.md:6. Owner: eng-lead. Route: lesson, plus two retro runs (the producer orders them).
- dry×no-rounds: Change: none, because on 2026-11-28 no opus was done and no review, spec or gate round ran. GitHub has been flagged since 2026-11-27, nothing landed on master and work ran dry, so the day gives the retro nothing to class. Evidence: acta/improvements.md:2158; acta/improvements.md:2164; acta/improvements.md:2172. Owner: qa-lead. Route: none.
- d246-measure: Change: none, because the window has not moved since 2026-11-25's d246-measure: median 2 (at most 2), max 3 (at most 4), 0 escapes, and no new escape×delta-rule lesson. It stays PENDING while W-716's spec is open, and W-716 is still greenlit. Evidence: acta/improvements.md:2199; acta/improvements.md:2203; acta/improvements.md:2152; opera/W-716.md:6. Owner: qa-lead. Route: none.

### 2026-11-29

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| none done | | | |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| none | | | | | |

- no loop

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| none | | | |

Classes in more than one opus, 2026-11-16..2026-11-29:
- class design×indirection-duplicates-source-of-truth seen in 2 opera: W-699, W-704
- class gate×tests seen in 2 opera: W-531, W-648
- class review×evidence-backfilled-or-absent seen in 4 opera: W-669, W-675, W-704, W-730
- class review×fail-open-on-malformed-records-patched-per-site seen in 6 opera: W-546, W-699, W-702, W-704, W-712, W-741
- class review×fix-round-census-misses-reachable-paths seen in 2 opera: W-531, W-675
- class spec×input-domain-missing-or-unenforceable seen in 7 opera: W-531, W-612, W-665, W-666, W-697, W-704, W-712
- class spec×input-without-named-rejector seen in 4 opera: W-531, W-612, W-700, W-716
- class spec×promise-unattainable-under-accepted-domain seen in 5 opera: W-531, W-612, W-667, W-704, W-716

#### Owed cause fixes

- OWED class gate×tests (W-531, W-648): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class review×fix-round-census-misses-reachable-paths (W-531, W-675): no lesson of it names a greenlit cause-fix opus in addressed_by

#### Spec measure (D-246, the qa-lead's)

Window: the first 5 opera whose spec starts after W-699 was done (2026-11-20T08:31:05.055Z). Escapes: lessons of class escape×delta-rule naming the opus. Spec hours: greenlit to the spec gate passed, reported, not gated.

| Opus | Kind | Spec review rounds | Skipped reviews | Escapes | Spec hours |
|---|---|---|---|---|---|
| W-702 | engineering | 1 | 0 | 0 | n/a |
| W-546 | engineering | 2 | 0 | 0 | n/a |
| W-712 | engineering | 3 | 0 | 0 | n/a |
| W-704 | engineering | 2 | 11 | 0 | n/a |
| W-716 | engineering | 2 (spec open) | 0 | 0 | n/a |

- ui: 0 opera; median n/a, max n/a
- engineering: 5 opera; median 2, max 3
D-246 measure: 5 of 5 opera; median 2 (pass at most 2), max 3 (pass at most 4), escapes 0 (pass 0): PENDING

#### Proposed improvements

- retro-input: Change: none, because nothing has changed since 2026-11-28's retro-input: acta/ holds no retro input newer than 2026-11-20, and both inputs dated 2026-11-19 or later are closed. Evidence: acta/improvements.md:2207; acta/2026-11-20-retro-input.md:52. Owner: qa-lead. Route: none.
- owed×last-day: Change: in the batch with L-396..L-404, a clerk files two lessons. One is of class gate×tests with `addressed_by: "W-596"`, naming W-531's and W-648's tests gate failures. The other is of class review×fix-round-census-misses-reachable-paths with `addressed_by: "W-680"`, naming W-531 review r1 and W-675 spec r3 and r5. Both opera are greenlit high and named for these classes: W-596 since 2026-11-11, and W-680 in its own title. Both filings have been routed to "the next records PR" since then (2026-11-21's owed-gate×tests-and-census) and are still unfiled. The 2026-11-30 window starts on 2026-11-17, and W-648's tests gate and W-675's census findings, both dated 2026-11-16, fall out of it. So both OWED lines vanish tomorrow by age, not by a fix, as tests×one-sided-bound-assertion did on 11-28 (owed×window-age). Kept opera hold both classes, so no own opus (D-234). Evidence: acta/improvements.md:2245-2246; acta/improvements.md:2233; acta/improvements.md:1315; acta/improvements.md:1826; acta/improvements.md:1624; acta/improvements.md:1643; ci/W-648-tests-05a4f641.log:51; ci/W-675-spec-3.log:8; ci/W-675-spec-5.log:9; opera/W-596.md:22; opera/W-680.md:3; acta/improvements.md:2208. Owner: eng-lead. Route: lesson (fold targets W-596 and W-680; the next records PR, before the 2026-11-30 entry).
- lessons×l396-l404: Change: none new, because L-396..L-404 already file s171's meet and research findings (kits 1905-1911). Each class appears once, with an owner and a prose fix or a fold at the next signature (L-402 into W-726, L-404 into W-631, both greenlit), and none of those classes shows in this entry's class lines. One thing to watch: review-kit× lessons now cover five slugs (L-390, L-392, L-394, L-395, L-396). L-395 and L-396 both ask for a kit self-test that the sign checks, and L-394 and L-399 already sit under W-751. At the next review-kit lesson the ops-lead weighs one kept kit self-test as its own opus (D-234, recurs 3+). Evidence: lessons/L-390.md:4; lessons/L-392.md:4; lessons/L-394.md:4; lessons/L-395.md:8; lessons/L-396.md:13-16; lessons/L-399.md:6; lessons/L-402.md:15; lessons/L-404.md:15; opera/W-726.md:6; opera/W-631.md:6. Owner: ops-lead. Route: none.
- lessons×at-placeholder: Change: before the records PR, the producer gives the clerk the measured UTC filing time (L-251), and the nine `at` values of L-396..L-404 are set to it. The files are still untracked, so this corrects them before their first record and is not a backfill. All nine read `2026-11-30T00:00:00Z`, which looks like a midnight placeholder, while L-396..L-399 describe kits run on 2026-11-29. No new lesson is needed: L-251 covers it, and L-227's fold into W-157 (a clock-set `at`) covers decisions only. Evidence: lessons/L-396.md:3; lessons/L-399.md:3; lessons/L-404.md:3; lessons/L-396.md:10; lessons/L-251.md:9; lessons/L-227.md:9. Owner: eng-lead. Route: none new (L-251).
- dry×flagged: Change: none, because on 2026-11-29, as on 11-28 (dry×no-rounds), no opus was done and no round or gate ran. GitHub has been flagged since 2026-11-27, so nothing landed on master. The lessons filed since #1460 and these two entries wait for the records PR once the flag lifts. Evidence: acta/improvements.md:2217; acta/improvements.md:2223; acta/improvements.md:2231; acta/improvements.md:2210. Owner: ops-lead. Route: none.
- d246-measure: Change: none, because the window is unchanged since 2026-11-28's d246-measure, and W-716's spec is still open (greenlit). Evidence: acta/improvements.md:2258; acta/improvements.md:2262; acta/improvements.md:2211; opera/W-716.md:6. Owner: qa-lead. Route: none.

### 2026-11-26

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| none done | | | |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-743 | spec | 1 | passed | - |  |
| W-743 | spec | 2 | passed | 233 |  |

- no loop

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| none | | | |

Classes in more than one opus, 2026-11-13..2026-11-26:
- class design×indirection-duplicates-source-of-truth seen in 2 opera: W-699, W-704
- class gate×tests seen in 2 opera: W-531, W-648
- class mechanism×red-certifies-wrong-tree seen in 2 opera: W-503, W-645
- class review×evidence-backfilled-or-absent seen in 5 opera: W-488, W-669, W-675, W-704, W-730
- class review×fail-open-on-malformed-records-patched-per-site seen in 6 opera: W-546, W-699, W-702, W-704, W-712, W-741
- class review×fix-round-census-misses-reachable-paths seen in 2 opera: W-531, W-675
- class spec×input-domain-missing-or-unenforceable seen in 9 opera: W-301, W-531, W-612, W-644, W-665, W-666, W-697, W-704, W-712
- class spec×input-without-named-rejector seen in 4 opera: W-531, W-612, W-700, W-716
- class spec×promise-unattainable-under-accepted-domain seen in 6 opera: W-488, W-531, W-612, W-667, W-704, W-716
- class tests×one-sided-bound-assertion seen in 2 opera: W-645, W-700

#### Owed cause fixes

- OWED class gate×tests (W-531, W-648): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class review×fix-round-census-misses-reachable-paths (W-531, W-675): no lesson of it names a greenlit cause-fix opus in addressed_by
- OWED class tests×one-sided-bound-assertion (W-645, W-700): no lesson of it names a greenlit cause-fix opus in addressed_by

#### Spec measure (D-246, the qa-lead's)

Window: the first 5 opera whose spec starts after W-699 was done (2026-11-20T08:31:05.055Z). Escapes: lessons of class escape×delta-rule naming the opus. Spec hours: greenlit to the spec gate passed, reported, not gated.

| Opus | Kind | Spec review rounds | Skipped reviews | Escapes | Spec hours |
|---|---|---|---|---|---|
| W-702 | engineering | 1 | 0 | 0 | n/a |
| W-546 | engineering | 2 | 0 | 0 | n/a |
| W-712 | engineering | 3 | 0 | 0 | n/a |
| W-704 | engineering | 2 | 11 | 0 | n/a |
| W-716 | engineering | 2 (spec open) | 0 | 0 | n/a |

- ui: 0 opera; median n/a, max n/a
- engineering: 5 opera; median 2, max 3
D-246 measure: 5 of 5 opera; median 2 (pass at most 2), max 3 (pass at most 4), escapes 0 (pass 0): PENDING

#### Proposed improvements

- retro-input: Change: none, because acta/ still holds no retro input newer than 2026-11-20 and both inputs dated 2026-11-19 or later are closed, as 2026-11-29's retro-input found. Evidence: acta/improvements.md:2266; acta/2026-11-20-retro-input.md:52. Owner: qa-lead. Route: none.
- owed×filed: Change: none new, because all three OWED lines are cleared by filings, not by age. gate×tests: L-407 names W-596 (greenlit, misses-meet fix 1, "a high"). review×fix-round-census-misses-reachable-paths: L-408 names W-680 (greenlit, "Cause fix (high)" in its title). tests×one-sided-bound-assertion: L-115 now names W-659 (greenlit, "Cause fix (high)" in its title), the restamp L-405 ordered. The 2026-11-27 run prints "none owed" over the same three classes and the same opera. `causeFixes` reads the current lessons with no date filter, so the two runs read different lesson sets, and this entry's three lines were printed before those filings. Each clears the way L-405's rule asks, by a greenlit cause fix, and that includes tests×one-sided-bound-assertion, which had only aged out on 11-28. 2026-11-29's owed×last-day is done. The four files are still untracked, so master's retro reads them only once the records PR lands. Evidence: acta/improvements.md:2308-2310; acta/improvements.md:2369; acta/improvements.md:2267; lessons/L-407.md:7; lessons/L-408.md:7; lessons/L-115.md:8; lessons/L-405.md:14-15; opera/W-596.md:6; opera/W-596.md:12; opera/W-680.md:3; opera/W-659.md:3; packages/cli/src/retro.ts:1428-1444 (repo root). Owner: producer. Route: none (the records PR carries L-405..L-408 and the L-115 restamp).
- w743-spec: Change: none, because W-743's spec passed both rounds with no blocker. Round 1 is the ops-lead's signature, with six advisories. Round 2, Codex Sol 233 min later, passed with two S2 advisories that carry replacement text: a validation-order wording fix (spec×prose-contradiction-under-revision), and a 64 KiB cap on `check.json` that the domain left open (spec×promise-unattainable-under-accepted-domain). The second class recurs here (6 opera), but an advisory in a passed round is not a blocker and is not counted, and the build adopts its text (D-076 A). These rounds appeared in no table until this run, which completes the run half of L-406. Its rule half (`retro.daily.missing` names every missed day) is still owed. The signature's ledger and gate log sat under /home/edckt and were lost with the laptop (D-285). The committed spec logs remain, and W-743's build has since run on builders (L-378, L-381), so no replay waits on the lost files. No new lesson. Evidence: acta/improvements.md:2283-2284; acta/improvements.md:2303; ci/W-743-spec-1.log:13-14; ci/W-743-spec-2.log:14-15; lessons/L-406.md:14-15; lessons/L-378.md:11; lessons/L-381.md:11; decisions/D-285.md:16-17; opera/W-743.md:6. Owner: design-lead. Route: none.
- d246-measure: Change: none, because the window is unchanged since 2026-11-29's d246-measure: median 2 (at most 2), max 3 (at most 4), 0 escapes. W-716's spec is still open (greenlit). Evidence: acta/improvements.md:2322; acta/improvements.md:2326; acta/improvements.md:2271; opera/W-716.md:6. Owner: qa-lead. Route: none.

### 2026-11-27

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| none done | | | |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| none | | | | | |

- no loop

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| none | | | |

Classes in more than one opus, 2026-11-14..2026-11-27:
- class design×indirection-duplicates-source-of-truth seen in 2 opera: W-699, W-704
- class gate×tests seen in 2 opera: W-531, W-648
- class mechanism×red-certifies-wrong-tree seen in 2 opera: W-503, W-645
- class review×evidence-backfilled-or-absent seen in 4 opera: W-669, W-675, W-704, W-730
- class review×fail-open-on-malformed-records-patched-per-site seen in 6 opera: W-546, W-699, W-702, W-704, W-712, W-741
- class review×fix-round-census-misses-reachable-paths seen in 2 opera: W-531, W-675
- class spec×input-domain-missing-or-unenforceable seen in 9 opera: W-301, W-531, W-612, W-644, W-665, W-666, W-697, W-704, W-712
- class spec×input-without-named-rejector seen in 4 opera: W-531, W-612, W-700, W-716
- class spec×promise-unattainable-under-accepted-domain seen in 6 opera: W-488, W-531, W-612, W-667, W-704, W-716
- class tests×one-sided-bound-assertion seen in 2 opera: W-645, W-700

#### Owed cause fixes

- none owed

#### Spec measure (D-246, the qa-lead's)

Window: the first 5 opera whose spec starts after W-699 was done (2026-11-20T08:31:05.055Z). Escapes: lessons of class escape×delta-rule naming the opus. Spec hours: greenlit to the spec gate passed, reported, not gated.

| Opus | Kind | Spec review rounds | Skipped reviews | Escapes | Spec hours |
|---|---|---|---|---|---|
| W-702 | engineering | 1 | 0 | 0 | n/a |
| W-546 | engineering | 2 | 0 | 0 | n/a |
| W-712 | engineering | 3 | 0 | 0 | n/a |
| W-704 | engineering | 2 | 11 | 0 | n/a |
| W-716 | engineering | 2 (spec open) | 0 | 0 | n/a |

- ui: 0 opera; median n/a, max n/a
- engineering: 5 opera; median 2, max 3
D-246 measure: 5 of 5 opera; median 2 (pass at most 2), max 3 (pass at most 4), escapes 0 (pass 0): PENDING

#### Proposed improvements

- retro-input: Change: none, for the same reason as 2026-11-26's retro-input: acta/ holds no retro input newer than 2026-11-20. Evidence: acta/improvements.md:2330; acta/2026-11-20-retro-input.md:52. Owner: qa-lead. Route: none.
- owed×none: Change: none, because "none owed" is the right reading. The window holds all three of 2026-11-26's classes, gate×tests, review×fix-round-census-misses-reachable-paths and tests×one-sided-bound-assertion, and a lesson of each names a greenlit cause fix (L-407 W-596, L-408 W-680, L-115 W-659). This is the first entry in which tests×one-sided-bound-assertion is inside the window and still not owed, so the clear comes from a fix and not from age (L-405). Evidence: acta/improvements.md:2357; acta/improvements.md:2361; acta/improvements.md:2365; acta/improvements.md:2369; acta/improvements.md:2331. Owner: qa-lead. Route: none.
- order×appended: Change: none, and no lesson, because entries out of date order break no reader. `retro --daily` appends at the end, so 2026-11-26 and 2026-11-27 follow 2026-11-29. Every reader takes the days as a set: `readTracker` collects the headings, `dailyRetroStep` sorts them to find the newest, and `entryProposals` finds a day by its heading. Reordering by hand would edit verb output and move the line numbers that 2026-11-28's and 2026-11-29's proposals cite, so the order stays as written. The only cost is to someone reading the file top to bottom. Evidence: acta/improvements.md:2154; acta/improvements.md:2213; acta/improvements.md:2273; acta/improvements.md:2335; packages/cli/src/retro.ts:1265-1273 (repo root); packages/cli/src/retro.ts:1286-1292 (repo root); packages/cli/src/retro.ts:1324 (repo root). Owner: eng-lead. Route: none.
- dry×flagged: Change: none, because on 2026-11-27, as on 11-28 and 11-29, no opus was done and no round or gate ran. GitHub was flagged that day and nothing landed on master. Evidence: acta/improvements.md:2339; acta/improvements.md:2345; acta/improvements.md:2353; acta/improvements.md:2270. Owner: ops-lead. Route: none.
- d246-measure: Change: none, because the window matches 2026-11-26's d246-measure, and W-716's spec is still open (greenlit). Evidence: acta/improvements.md:2381; acta/improvements.md:2385; acta/improvements.md:2333; opera/W-716.md:6. Owner: qa-lead. Route: none.

### 2026-11-30

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| none done | | | |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| none | | | | | |

- no loop

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| none | | | |

Classes in more than one opus, 2026-11-17..2026-11-30:
- class design×indirection-duplicates-source-of-truth seen in 2 opera: W-699, W-704
- class review×evidence-backfilled-or-absent seen in 2 opera: W-704, W-730
- class review×fail-open-on-malformed-records-patched-per-site seen in 6 opera: W-546, W-699, W-702, W-704, W-712, W-741
- class spec×input-domain-missing-or-unenforceable seen in 5 opera: W-531, W-612, W-697, W-704, W-712
- class spec×input-without-named-rejector seen in 4 opera: W-531, W-612, W-700, W-716
- class spec×promise-unattainable-under-accepted-domain seen in 5 opera: W-531, W-612, W-667, W-704, W-716

#### Owed cause fixes

- none owed

#### Spec measure (D-246, the qa-lead's)

Window: the first 5 opera whose spec starts after W-699 was done (2026-11-20T08:31:05.055Z). Escapes: lessons of class escape×delta-rule naming the opus. Spec hours: greenlit to the spec gate passed, reported, not gated.

| Opus | Kind | Spec review rounds | Skipped reviews | Escapes | Spec hours |
|---|---|---|---|---|---|
| W-702 | engineering | 1 | 0 | 0 | n/a |
| W-546 | engineering | 2 | 0 | 0 | n/a |
| W-712 | engineering | 3 | 0 | 0 | n/a |
| W-704 | engineering | 2 | 11 | 0 | n/a |
| W-716 | engineering | 2 (spec open) | 0 | 0 | n/a |

- ui: 0 opera; median n/a, max n/a
- engineering: 5 opera; median 2, max 3
D-246 measure: 5 of 5 opera; median 2 (pass at most 2), max 3 (pass at most 4), escapes 0 (pass 0): PENDING

#### Proposed improvements

- retro-input: Change: none, because acta/ still holds no retro input newer than 2026-11-20, as 2026-11-27's retro-input found. Evidence: acta/improvements.md:2389; acta/2026-11-20-retro-input.md:52. Owner: qa-lead. Route: none.
- dry×no-rounds: Change: none, because on 2026-11-30, as on 11-27 to 11-29, no opus was done and no review, spec or gate round ran, so the day gives the retro nothing new to class. Evidence: acta/improvements.md:2399; acta/improvements.md:2405; acta/improvements.md:2413. Owner: qa-lead. Route: none.
- owed×none: Change: none, because OWED reports none owed: the three classes owed through 2026-11-27 (gate×tests, review×fix-round-census-misses-reachable-paths, tests×one-sided-bound-assertion) have left the 14-day window, and no round failed today to add a new instance of any class still repeated (design×indirection-duplicates-source-of-truth, review×evidence-backfilled-or-absent, review×fail-open-on-malformed-records-patched-per-site, spec×input-domain-missing-or-unenforceable, spec×input-without-named-rejector, spec×promise-unattainable-under-accepted-domain). Evidence: acta/improvements.md:2415-2421; acta/improvements.md:2425; acta/improvements.md:2369 (2026-11-27's owed×none). Owner: qa-lead. Route: none.
- d246-measure: Change: none, because the window is unchanged since 2026-11-27's d246-measure: median 2 (at most 2), max 3 (at most 4), 0 escapes, and no new escape×delta-rule lesson; it stays PENDING while W-716's spec remains open (still greenlit). Evidence: acta/improvements.md:2431; acta/improvements.md:2441; acta/improvements.md:2393; opera/W-716.md:6. Owner: qa-lead. Route: none.

### 2026-12-01

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| none done | | | |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-771 | spec | 1 | passed | - |  |
| W-771 | spec | 2 | passed | 43 |  |

- no loop

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| none | | | |

Classes in more than one opus, 2026-11-18..2026-12-01:
- class design×indirection-duplicates-source-of-truth seen in 2 opera: W-699, W-704
- class review×evidence-backfilled-or-absent seen in 2 opera: W-704, W-730
- class review×fail-open-on-malformed-records-patched-per-site seen in 6 opera: W-546, W-699, W-702, W-704, W-712, W-741
- class spec×input-domain-missing-or-unenforceable seen in 4 opera: W-531, W-697, W-704, W-712
- class spec×input-without-named-rejector seen in 3 opera: W-531, W-700, W-716
- class spec×promise-unattainable-under-accepted-domain seen in 4 opera: W-531, W-667, W-704, W-716

#### Owed cause fixes

- none owed

#### Spec measure (D-246, the qa-lead's)

Window: the first 5 opera whose spec starts after W-699 was done (2026-11-20T08:31:05.055Z). Escapes: lessons of class escape×delta-rule naming the opus. Spec hours: greenlit to the spec gate passed, reported, not gated.

| Opus | Kind | Spec review rounds | Skipped reviews | Escapes | Spec hours |
|---|---|---|---|---|---|
| W-702 | engineering | 1 | 0 | 0 | n/a |
| W-546 | engineering | 2 | 0 | 0 | n/a |
| W-712 | engineering | 3 | 0 | 0 | n/a |
| W-704 | engineering | 2 | 11 | 0 | n/a |
| W-716 | engineering | 2 (spec open) | 0 | 0 | n/a |

- ui: 0 opera; median n/a, max n/a
- engineering: 5 opera; median 2, max 3
D-246 measure: 5 of 5 opera; median 2 (pass at most 2), max 3 (pass at most 4), escapes 0 (pass 0): PENDING

#### Proposed improvements

- retro-input: Change: none, because acta/ still holds no retro input newer than 2026-11-20, and both inputs dated 2026-11-19 or later are closed, as 2026-11-30's retro-input found. Evidence: acta/improvements.md:2445; acta/2026-11-19-retro-input.md:51; acta/2026-11-20-retro-input.md:52. Owner: qa-lead. Route: none.
- w771×row5-fold: Change: before W-771's build, its brief adopts Sol r2's replacement row 5 at brief:49 (D-076 A). The new row is an Input domain row for the test's own `values(file,key)` reader, which rejects an unreadable or malformed config instead of returning []. The recorded brief is the same blob in both rounds (272a81fe), and brief:49 still ends at row 4, so the adoption is still owed. The signer's collapse sweep found that reader and pinned its NUL-delimited fix (K25), but gave it no Input domain row. Admission reported 0 problems because it refuses a row with no rejector (L-323), not a row that is missing. The class is in 3 opera in the window (W-531, W-700, W-716). This is an S4 advisory in a passed round, so it is not counted: no new lesson and no own opus (D-234). Evidence: acta/improvements.md:2461; acta/improvements.md:2476; ci/W-771-spec-2.log:10; ci/W-771-spec-2.log:14; ci/W-771-spec-1.log:9; ci/W-771-spec-1.log:23; ci/W-771-spec-1.log:30; briefs/W-771.md:49; briefs/W-771.md:57; lessons/L-323.md:8. Owner: design-lead. Route: fold (W-771's brief, before build).
- dry×fail-unrecorded: Change: a clerk files one lesson of class retro×dry-review-fail-unrecorded, with a prose fix: when a recorded round answers a dry review's FAIL, its log names each answered dry finding's class and severity, so the retro can count them. W-771's round 1 is the ops-lead's fix round "on the dry Sol r1 FAIL". That FAIL had two findings: brief:47, where verify failed open on a correct value followed by an empty one, and brief:49, where the scripts accepted a whitespace-only identity. Neither finding carries a class in any ci log. So this entry's rounds table shows two passes and no loop, and its class lines and blockers miss both findings. The same gap would undercount any D-246 window that holds a dry-reviewed opus. No lesson covers this, and the class is new and seen once, so no own opus (D-234). Evidence: ci/W-771-spec-1.log:20-21; ci/W-771-spec-1.log:36; acta/improvements.md:2460-2463; acta/improvements.md:2471-2477. Owner: eng-lead. Route: lesson.
- d246-measure: Change: none, because the window is unchanged since 2026-11-30's d246-measure: median 2 (at most 2), max 3 (at most 4), 0 escapes, and no new escape×delta-rule lesson. It stays PENDING while W-716's spec is open, and W-716 is still greenlit. W-771 falls outside the window's first five. Evidence: acta/improvements.md:2493; acta/improvements.md:2497; acta/improvements.md:2448; opera/W-716.md:6. Owner: qa-lead. Route: none.

### 2026-12-02

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| none done | | | |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| W-774 | spec | 1 | passed | - |  |
| W-774 | spec | 2 | passed | 30 |  |
| W-779 | spec | 1 | passed | - |  |
| W-779 | spec | 2 | passed | 55 |  |
| W-779 | spec | 3 | passed | 471 |  |
| W-779 | spec | 4 | passed | 38 |  |

- no loop

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| none | | | |

Classes in more than one opus, 2026-11-19..2026-12-02:
- class design×indirection-duplicates-source-of-truth seen in 2 opera: W-699, W-704
- class review×evidence-backfilled-or-absent seen in 2 opera: W-704, W-730
- class review×fail-open-on-malformed-records-patched-per-site seen in 6 opera: W-546, W-699, W-702, W-704, W-712, W-741
- class spec×input-domain-missing-or-unenforceable seen in 3 opera: W-531, W-704, W-712
- class spec×input-without-named-rejector seen in 3 opera: W-531, W-700, W-716
- class spec×promise-unattainable-under-accepted-domain seen in 4 opera: W-531, W-667, W-704, W-716

#### Owed cause fixes

- none owed

#### Spec measure (D-246, the qa-lead's)

Window: the first 5 opera whose spec starts after W-699 was done (2026-11-20T08:31:05.055Z). Escapes: lessons of class escape×delta-rule naming the opus. Spec hours: greenlit to the spec gate passed, reported, not gated.

| Opus | Kind | Spec review rounds | Skipped reviews | Escapes | Spec hours |
|---|---|---|---|---|---|
| W-702 | engineering | 1 | 0 | 0 | n/a |
| W-546 | engineering | 2 | 0 | 0 | n/a |
| W-712 | engineering | 3 | 0 | 0 | n/a |
| W-704 | engineering | 2 | 11 | 0 | n/a |
| W-716 | engineering | 2 (spec open) | 0 | 0 | n/a |

- ui: 0 opera; median n/a, max n/a
- engineering: 5 opera; median 2, max 3
D-246 measure: 5 of 5 opera; median 2 (pass at most 2), max 3 (pass at most 4), escapes 0 (pass 0): PENDING

#### Proposed improvements

- retro-input: Change: none, because acta/ still holds no retro input newer than 2026-11-20, and both inputs dated 2026-11-19 or later are closed, as 2026-12-01's retro-input found. Evidence: acta/improvements.md:2501; acta/2026-11-19-retro-input.md:51; acta/2026-11-20-retro-input.md:52. Owner: qa-lead. Route: none.
- w774×sol-fold: Change: before W-774's build, its brief adopts the replacement text of Sol r2's four advisories (D-076 A): brief:228 (the per-file raise does not double every group, because the floor and ceiling bind), brief:52 (W-142-b1 reads ci.yml's `certify.timeout-minutes` as the one certify ceiling and keeps no duplicate constant), brief:113 (Input domain record 8, the changed test boundaries) and brief:121 (`PER_FILE_MS`'s own doc carries D-295's kill_when). The recorded brief is the same blob in both rounds (e17dfcbb), and brief:121 and brief:228 still read as reviewed, so all four adoptions are owed. Two are S2 and two are S4. All four are advisories in a passed round, so none is counted. spec×stopgap-kill-when-not-at-reader is a new class, seen once: no new lesson and no own opus (D-234). Evidence: acta/improvements.md:2516-2517; ci/W-774-spec-2.log:10; ci/W-774-spec-2.log:14; ci/W-774-spec-2.log:16; ci/W-774-spec-2.log:18; ci/W-774-spec-2.log:20; ci/W-774-spec-1.log:9; briefs/W-774.md:121; opera/W-774.md:6. Owner: design-lead. Route: fold (W-774's brief, before build).
- w779×r4-fold: Change: before W-779's build, its brief adopts Sol r4's replacement for brief:71 (D-076 A): `w779.test.ts` reads only officina files it creates in its scratch fixture, never the real officina. brief:71 still says "it reads no officina file", which the test's own reads at lines 73, 112 and 120 contradict. Sol r2's S2 finding (a LightCap with no rejector) was adopted in revision 2 and signed at round 3, so this S2 advisory (spec×promise-unattainable-under-accepted-domain) is the only text still owed. It is an advisory in a passed round, so it is not counted. Evidence: acta/improvements.md:2518-2521; ci/W-779-spec-4.log:14; ci/W-779-spec-3.log:34; briefs/W-779.md:71; opera/W-779.md:6. Owner: design-lead. Route: fold (W-779's brief, before build).
- owned×two-readers: Change: a clerk files one lesson of class mechanism×files-owned-readers-disagree, with this fix: `laneOverlap` reads each Files owned bullet's path slot (`ownedPathSlots`, the first backticked span), the same set that sign-time admission checks, instead of `ownedFiles`, which reads every backticked span on the bullet. W-779's signed brief put 18 spans on its Files owned bullets, including `studio/`. Admission found 0 problems at round 1, because a later span is not a slot (W-661). But `branch` read all 18 spans and held W-779 against W-774's studio/briefs/W-121.md and W-743's studio/bisellium.yml and studio/leges/production.md. Fixing the brief text cost revision 2, a re-signature (round 3, 471 min after round 2) and a fourth Sol round. Any brief whose bullet names a path in passing can hit the same hold. The class is new and seen once, so no own opus (D-234). Evidence: acta/improvements.md:2520; ci/W-779-spec-1.log:29; ci/W-779-spec-3.log:33; opera/W-779.md:24; packages/commands/src/brief-admission.ts:753-761 (repo root); packages/cli/src/next.ts:3052 (repo root); packages/cli/src/next.ts:3070 (repo root). Owner: eng-lead. Route: lesson.
- replay×folded-third: Change: file an own opus for the reds replay to accept the series an architect actually stages. `readSeries` should unfold an RFC 2822 folded subject instead of refusing it, and should take a revision's second test/feat pair for the same behaviour in order. W-779's series is refused on both counts: patch 1's subject is folded, and with every subject rewritten, patch 7 is out of order because behaviour 3 has two test/feat pairs. So its reds fall to a builder. This is the third opus refused on a folded subject, after W-576 (L-213) and W-546 (L-298). L-298's fix is prose ("the prototype stager writes one-line subjects and replay unfolds RFC 2822 folded subjects"), and it has not held. A recurrence of 3 or more opera is D-234's own-opus case. Evidence: ci/W-779-spec-3.log:35; lessons/L-213.md:9; lessons/L-298.md:8; lessons/L-298.md:10; packages/cli/src/prototype-replay.ts:58 (repo root); packages/cli/src/prototype-replay.ts:69 (repo root). Owner: ops-lead. Route: own opus (D-234, recurs 3+).
- presign×caught: Change: none new, because both of the day's failed dry pre-sign gate attempts were caught by check rules before signature, and each signature log names the rule, file:line and fix. W-779's first attempt failed BLOCKING test.one_sided at w779.test.ts:191 and was fixed in the red commit. W-774's kit 2035 attempt failed test.sleep at next-world.test.ts:1227 and was fixed with a fixture waiver and W-121's cap raised to 20. Neither attempt carries a class, so the rounds table shows only passes. That is the counting gap 2026-12-01's dry×fail-unrecorded named. Its lesson (retro×dry-review-fail-unrecorded) is not yet in lessons/ and is still owed. Evidence: ci/W-779-spec-3.log:32; ci/W-774-spec-1.log:22-23; acta/improvements.md:2516-2523; acta/improvements.md:2503. Owner: eng-lead. Route: lesson (2026-12-01's, still owed).
- d246-measure: Change: none, because the window is unchanged since 2026-12-01's d246-measure: median 2 (at most 2), max 3 (at most 4), 0 escapes, and no new escape×delta-rule lesson. It stays PENDING while W-716's spec is open, and W-716 is still greenlit. W-774 and W-779 fall outside the window's first five. Evidence: acta/improvements.md:2553; acta/improvements.md:2557; acta/improvements.md:2504; opera/W-716.md:6. Owner: qa-lead. Route: none.

### 2026-12-03

| Opus | Cycle min | Failed rounds | Blockers by severity |
|---|---|---|---|
| none done | | | |

#### Review and spec rounds

| Opus | Phase | Round | Outcome | Min since previous round | Blockers (class severity) |
|---|---|---|---|---|---|
| none | | | | | |

- no loop

#### Gate failures

| Opus | Log | Class | Failing rows |
|---|---|---|---|
| none | | | |

Classes in more than one opus, 2026-11-20..2026-12-03:
- class design×indirection-duplicates-source-of-truth seen in 2 opera: W-699, W-704
- class review×evidence-backfilled-or-absent seen in 2 opera: W-704, W-730
- class review×fail-open-on-malformed-records-patched-per-site seen in 5 opera: W-546, W-702, W-704, W-712, W-741
- class spec×input-domain-missing-or-unenforceable seen in 2 opera: W-704, W-712
- class spec×input-without-named-rejector seen in 2 opera: W-700, W-716
- class spec×promise-unattainable-under-accepted-domain seen in 3 opera: W-667, W-704, W-716

#### Owed cause fixes

- none owed

#### Spec measure (D-246, the qa-lead's)

Window: the first 5 opera whose spec starts after W-699 was done (2026-11-20T08:31:05.055Z). Escapes: lessons of class escape×delta-rule naming the opus. Spec hours: greenlit to the spec gate passed, reported, not gated.

| Opus | Kind | Spec review rounds | Skipped reviews | Escapes | Spec hours |
|---|---|---|---|---|---|
| W-702 | engineering | 1 | 0 | 0 | n/a |
| W-546 | engineering | 2 | 0 | 0 | n/a |
| W-712 | engineering | 3 | 0 | 0 | n/a |
| W-704 | engineering | 2 | 11 | 0 | n/a |
| W-716 | engineering | 2 (spec open) | 0 | 0 | n/a |

- ui: 0 opera; median n/a, max n/a
- engineering: 5 opera; median 2, max 3
D-246 measure: 5 of 5 opera; median 2 (pass at most 2), max 3 (pass at most 4), escapes 0 (pass 0): PENDING

#### Proposed improvements

- retro-input: Change: none, because acta/ still holds no retro input newer than 2026-11-20, and both inputs dated 2026-11-19 or later are closed, as 2026-12-02's retro-input found. Evidence: acta/improvements.md:2561; acta/2026-11-19-retro-input.md:51; acta/2026-11-20-retro-input.md:52. Owner: qa-lead. Route: none.
- rounds×branch-held: Change: a clerk files one lesson of class retro×branch-held-rounds-uncounted, with this fix: `retro --daily` also counts the verdict logs that are recorded only on an `opus/<id>` branch, read by `git ls-tree` and `git show` and dated by their commit, so that a round is counted on its own day. The day's rounds table reads none (acta/improvements.md:2579), but two rounds were recorded on 2026-12-03. W-774's build review round 1 passed, committed 1eeda552 at 22:51Z on opus/W-774. W-784's spec round 1 was signed at 23:28Z, and its log is kept only on opus/W-784. The retro lists only the officina checkout's own ci/ (retro.ts:693-700), so a log that stays on its branch is never counted. Under D-289 am.2 the series lands as one sha, so every build round in the series stays off master until that merge. That already covers W-770 (review 1), W-761 (reviews 1-2) and W-779 (reviews 1-3), and no daily entry shows any of them. After the merge, no later entry goes back to count a past day. One cause, the one-sha series, is behind all five opera, and this is its first filing, so the route is a lesson, not an own opus (D-234). Evidence: acta/improvements.md:2575-2579; opus/W-774:studio/ci/W-774-review-1.log:1-5; opus/W-784:studio/ci/W-784-spec-1.log:1-6; opus/W-770:studio/ci/W-770-review-1.log; opus/W-761:studio/ci/W-761-review-2.log; opus/W-779:studio/ci/W-779-review-3.log; packages/cli/src/retro.ts:693-700 (repo root); queue.yml:27. Owner: eng-lead. Route: lesson.
- selftest×sandbox-git-env: Change: a clerk files one lesson of class script×selftest-misses-sandbox-git-env, with this fix: a kept script's selftest has one row that runs under the GIT_* variables the Bash sandbox injects into every call, inherited live and never scrubbed, and the kit README names that row. This is s210 retro point 1. finish-w784.sh (selftest 55/55, red 24/24, EL-signed) stopped at its first real run with exit 2 at CHK:env, before it wrote anything. It refused GIT_CONFIG_COUNT (safe.directory x2), GIT_CONFIG_PARAMETERS, GIT_EDITOR and GIT_SSH_COMMAND, which the sandbox injects into every call. prep-w784.sh had the same line. The cost was fix pass 2185, an EL re-sign (kit 2186) and two dead shas. No lesson in lessons/ names this. The class is new and seen once, so no own opus (D-234). Evidence: ~/.bisellium-evidence/current-state.md:7 (update 953); ~/.bisellium-evidence/current-state.md:10 (update 950); ~/.bisellium-evidence/W-784-finish-script-2182/finish-w784.sh.pre-2185:32; ~/.bisellium-evidence/W-784-finish-script-2182/fix-2185.diff:15-25; ~/.bisellium-evidence/current-state.md:5 (update 955). Owner: ops-lead. Route: lesson.
- codex×builder-beside-seat: Change: a clerk files one lesson of class process×evidence-writer-dispatched-beside-codex-seat, with this fix: the producer starts no evidence-writing subagent while a kit holds a codex-ro seat, and a meet kit with a Codex seat runs only once every build kit it waits on has exited. This is s210 retro point 2. In update 949 the producer started builder kit 2182 beside leads' meet 2181. codex-ro refused the qa-lead seat's first attempt (exit 2: "the evidence tree is not quiet: W-784-finish-script-2182 changed"), and the seat was rerun alone. The guard failed closed, so the cost was one seat rerun and no false verdict. L-394's own fix already says the producer makes no evidence writes until codex-ro exits, and L-414 and L-427 are the same theme. All three are prose, and in each case codex-ro refuses mechanically, so no own opus. W-781 (greenlit) narrows which writes the quiet check ignores, and it would still rightly refuse a build kit, so it does not absorb this. Evidence: ~/.bisellium-evidence/w784-finish-meet-2181/qa-lead.exit.attempt1:1; ~/.bisellium-evidence/w784-finish-meet-2181/qa-lead.ro.attempt1.log; ~/.bisellium-evidence/w784-finish-meet-2181/collated.md:3; ~/.bisellium-evidence/current-state.md:11 (update 949); lessons/L-394.md:8; lessons/L-414.md:8; lessons/L-427.md:8; queue.yml:31. Owner: ops-lead. Route: lesson.
- stacked×spec-probe: Change: fold s210 retro point 3 into W-772's brief note. W-772's line from meet 2181 (a stacked layer's own studio/opera/<id>.md is carried as one separate commit, or the stacking step refuses) also gains the spec-time probe that the same collation set as the interim rule: `git cat-file -e <lower tip>:studio/opera/<id>.md`, plus whether the planned checkout is ladder-usable. Each is a row, so neither is left to an architect kit. W-784 paid for both gaps. rebase.sh exited 11 on the missing record (update 947), and the clone was not ladder-usable (next.ts:892, :1412). Together they cost route 2180, meet 2181, two kept scripts and a Patron hand step. The clerk's W-772 line is still owed (update 957), and opera/W-772.md has no such line yet. W-772 already refuses stacking (P6). The point does not block a kept opus, so it is a fold, not an own opus (D-234). Evidence: ~/.bisellium-evidence/w784-finish-meet-2181/collated.md:14; ~/.bisellium-evidence/current-state.md:13 (update 947); ~/.bisellium-evidence/current-state.md:12 (update 948); ~/.bisellium-evidence/current-state.md:3 (update 957); opera/W-772.md:22. Owner: eng-lead. Route: fold (W-772's brief note, with meet 2181's line).
- folded×w389: Change: 2026-12-02's replay×folded-third should re-rank W-389 rather than file a new opus. W-389 is greenlit and already "unfolds a folded commit Subject" in the reds replay, and it was deferred by End state v1 (D-234). No new opus for this is in queue.yml or opera/. s211 hit the same refusal on W-784 ("patch 1's subject is folded over two lines"), a fourth opus, and 2026-12-04's entry counts it. Evidence: acta/improvements.md:2565; opera/W-389.md:3; opera/W-389.md:6; queue.yml:183; ~/.bisellium-evidence/current-state.md:1 (update 959). Owner: ops-lead. Route: re-rank W-389 (producer).
- owed×lessons: Change: none new, because two proposed lessons are still owed. 2026-12-01's dry×fail-unrecorded (retro×dry-review-fail-unrecorded) and 2026-12-02's owned×two-readers (mechanism×files-owned-readers-disagree) are not in lessons/: the newest is L-433, and no lesson carries either class. Evidence: acta/improvements.md:2503; acta/improvements.md:2564; lessons/L-433.md:4. Owner: eng-lead. Route: lesson (both still owed).
- d246-measure: Change: none, because the window is unchanged since 2026-12-02's d246-measure: median 2 (at most 2), max 3 (at most 4), 0 escapes, and no escape×delta-rule lesson. It stays PENDING while W-716's spec is open, and W-716 is still greenlit. W-784 falls outside the window's first five. Evidence: acta/improvements.md:2611; acta/improvements.md:2615; acta/improvements.md:2567; opera/W-716.md:6. Owner: qa-lead. Route: none.
