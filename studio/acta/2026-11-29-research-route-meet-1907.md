---
author: "producer"
kind: consultation
title: "Meet 1907: route for kit 1905's failed source check"
at: "2026-11-29T12:00:00Z"
---
# Meet 1907 (s171, 2026-11-29): route for kit 1905's failed source check

Source: /home/runner/.bisellium-evidence/research-route-meet-1907/collated.md (the collation; this record states only what it says).

Seats, all exit 0: ops-lead (Opus 5.5) a-amended; production-architect (Opus 5.5) c, which is a's probe2 plus a fresh check only; qa-lead (Sol) a. Question: the route after kit 1905's source check failed.

## Route ruled (leads; no Patron-only call)

1. Route a. Rule (f) is not amended (3/3): loosening the gate after it failed backfills evidence. New kit 1908; kit 1905 stays as it is.
2. `probe2.sh`, a kept script (curl only, no Codex), runs after the workers over every URL in w1-w4.md and report.md. It does a GET with the body discarded, not `-sI`, and records the requested URL, `%{url_effective}`, the status and the UTC date in probe2.tsv.
3. The check seat's rule replaces (f) in kit 1908's check prompt. A worker source line passes only if its URL equals a probe2 row's requested or final URL with a 2xx status and a date; otherwise it must appear under "not read". Every report fact traces to a passing worker line, or carries `[context: <file>]` naming a declared input (docs/SESSION-HANDOFF.md, research-gaps-meet-1903/collated.md, D-281, D-284, D-285); any other fact or URL fails. The check states its limit: probe2 shows a page is public and reachable, not that the worker read it.
4. A fresh synth and a fresh independent check (2/3: ops-lead, qa-lead), since the current synth has untagged context facts and editing it would backfill. The synth prompt tags each context fact `[context: <file>]` and lists non-2xx URLs under "not read". Workers w1-w4 are reused, not rerun.
5. Budget: two Sol seats, 1200 s each, one at a time, a quiet wait before each; cap 4% of the Codex week (the seats said 3, 4 and 5); refuse launch if the week reading is over 80%; one attempt, no rerun inside the kit.

## Lessons owed (item 6, filed post-forge in the records PR)

- L1: a check rule must be one the kit's own outputs can satisfy; the self-test maps each rule to the file that proves it (L-396).
- L2: probe the URLs workers actually cited, after they cite them, never only a pre-run seed list (L-397).
- L3: a check seat is told which context inputs a report may rely on, and the synth tags them (L-398).
- L4 (from s170): codex-ro writes `<out>.session.log` itself and needs a usage file of 150 s or more; Codex seats need a quiet wait (L-394).
