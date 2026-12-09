---
author: "producer"
kind: consultation
title: "Route 2407: W-124 behaviour 5 fails a third time (W-580 held/deferred)"
at: "2026-12-09T00:00:00Z"
opus: "W-580"
---
# Route 2407 (s246, engineering-lead): W-124 behaviour 5's third occurrence

Source: `~/.bisellium-evidence/w794-ci-red-route-2407/engineering-lead.route.md` (route for W-794's first
full ci red).

`packages/cli/src/next-ladder.test.ts`'s W-124 behaviour 5 (the `zombiePid()`/`liveChild()`/`tickOf` rows,
`:466-480`, reading real `/proc` state under parallel load) failed on this box for the third time, in
W-794's first full ci. Proven by reading the code: W-794's diff cannot reach this row (`greenlitAt`'s only
callers are `checkpointHold` on the `done` path and `w495.test.ts`; b5 sits at `build`/`reds`, touching
only pid, `/proc` start ticks and output mtime). The route assigned the red to the test, not to W-794's
build (lex §9 step 4 bent, named): a ladder-runner diagnosed in isolation (5 runs, no record written), then
committed the red log as `chore(studio): W-794 gates (red, W-124-b5 flake)`, then ran a second full ci at
the same tree. No builder fix, no source change inside W-794.

First two occurrences: W-572's first certify (2026-11-10, `not ok 77`, the reason W-580 was filed) and
W-492's mint certify (2026-11-01, `studio/acta/2026-11-07-report-W-527.md:65`). This is the third.

W-580 (`studio/opera/W-580.md`) already holds the fix as a greenlit opus, owned by engineering-lead: make
b5 deterministic (an injected `/proc`/pid reader, or move the row out of the parallel batch), proven by 20
runs under `--test-concurrency=14` with load and a mutation test. It is held by D-178 (the process freeze
until M4 passes) and deferred under D-234 (end state v1's 19-kept list). The route does not require it to
land before W-794 merges, but asks that this third occurrence go to the next leads' meet to be pulled
forward off its hold/defer.

Separately (route item 4): the gate summary that mislabeled this run's tail as "existing candidate
regression" (`packages/commands/src/run.test.ts`'s fixture string, picked up ahead of the real `not ok`
line) is W-466's own known defect (`studio/acta/improvements.md:1231`); that lesson's "File:" note is still
open — no fix opus exists for it yet.

Lessons owed, filed this session: L-442 (W-580's third occurrence, pull-forward at the next leads' meet),
L-443 (W-466's summary fix is unfiled).
