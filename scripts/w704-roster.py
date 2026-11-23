#!/usr/bin/env python3
"""W-704 behaviour 4: the real roster's cutover, applied to studio/bisellium.yml as exact line replacements (each must
match once, so a drifted manifest stops the script). Usage: roster.py <studio/bisellium.yml>. The builder sets
sella_aliases' since, live_until (since + 90 days, SPLIT 5) and last_opus at the roster commit. All or none: the manifest must
be readable and writable and every exact preimage must occur once; each is checked before the one write, and a rejection
exits 2 naming it, with nothing written."""
import json, os, sys
def refuse(why):
    sys.stderr.write(f"w704-roster: refused: {why}; nothing written\n")
    sys.exit(2)
if len(sys.argv) != 2: refuse("usage: w704-roster.py <studio/bisellium.yml>")
p = sys.argv[1]
if not (os.path.isfile(p) and os.access(p, os.R_OK | os.W_OK)): refuse(f"{p} is not a readable and writable file")
try:
    s = open(p, encoding="utf-8").read()
except (OSError, UnicodeDecodeError) as e:
    refuse(f"{p} is unreadable ({e})")
def once(a):
    n = s.count(a)
    if n != 1: refuse(f"{json.dumps(a[:90])} occurs {n} times, not once")
    return s.index(a)
def rep(a, b):
    global s
    once(a)
    s = s.replace(a, b)
rep("hooks: { default_sella: guest }", "hooks: { default_sella: production-guest }")
rep("magister: producer, lex: leges/production.md", "magister: production-lead, lex: leges/production.md")
rep("magister: architect, lex: leges/design.md", "magister: design-lead, lex: leges/design.md")
rep("magister: eng-lead, fallback: producer,", "magister: engineering-lead, fallback: production-lead,")
SELLAE_START = "sellae:\n"
SELLAE_END = "probationes:\n"
i, j = once(SELLAE_START), once(SELLAE_END)
s = s[:i] + """sellae:
  # W-704 (D-241, D-243, D-260, D-262): every live seat is {collegium}-{role}; old ids live on in sella_aliases below.
  - { id: production-lead, collegium: production, kind: orchestrator, model: claude-opus-5-5 }
  # W-452 (D-129 C): production's spec signer; the orchestrator never signs specs for the ladder it runs.
  - { id: production-architect, collegium: production, kind: agent, model: claude-opus-5-5 }
  # W-452 (D-150 C): the engineering spec signer; spec_seats.legacy_signer, so it signs every opus started before spec_seats.since.
  - { id: engineering-architect, collegium: engineering, kind: agent, model: claude-opus-5-5 }
  # D-260, D-262 A: the design magister (ui-lead folded in): gives the UI input and holds the delegated UI rulings.
  - { id: design-lead, collegium: design, kind: agent, model: gpt-6-astra, harness: codex }
  # D-091 A, D-262 A: the design spec signer (kind: ui and design specs), never ruling on its own spec.
  - { id: design-architect, collegium: design, kind: agent, model: gpt-5.6-sol, harness: codex }
  - { id: engineering-lead, collegium: engineering, kind: agent, model: claude-opus-5-5 }
  # W-089: seats are templates, not enumerated builders — one row per build
  # tier, instance identity minted at dispatch as `<seat>.<opus-id>`
  # (resolveSeat/seatInstance, @bisellium/adapter-native). The five lettered
  # rows below are retired tombstones: kept declared so every record that
  # ever named one stays readable and blocking-clean, refused as a live
  # dispatch target. W-704 (D-243 items 1-2): a Codex build is a route of the one builder seat.
  - { id: engineering-builder, collegium: engineering, kind: agent, model: claude-sonnet-5, routes: [ { model: gpt-5.6-sol, harness: codex } ] }
  # D-099 B: the kind: ui builder.
  - { id: design-builder, collegium: design, kind: agent, model: gpt-5.6-terra, harness: codex }
  - { id: builder-a, collegium: engineering, kind: agent, model: claude-sonnet-5, retired: true }
  - { id: builder-b, collegium: engineering, kind: agent, model: claude-sonnet-5, retired: true }
  - { id: builder-c, collegium: engineering, kind: agent, model: claude-sonnet-5, retired: true }
  - { id: builder-d, collegium: engineering, kind: agent, model: claude-sonnet-5, retired: true }
  - { id: builder-sol, collegium: engineering, kind: agent, model: gpt-5.6-sol, harness: codex, retired: true }
  - { id: qa-lead, collegium: qa, kind: agent, model: claude-opus-5-5 }
  # SPLIT 2 (D-148): the security reviewer is an ops seat.
  - { id: ops-reviewer-security, collegium: ops, kind: agent, model: gpt-5.6-sol, harness: codex }
  # W-162 (D-046): the live seat `spec_reviewer` names; exactly this model, never the design magister.
  - { id: qa-reviewer-engineering, collegium: qa, kind: agent, model: gpt-5.6-sol, harness: codex }
  # D-091 A: the UI lane's spec reviewer, distinct from its Codex signer.
  - { id: qa-reviewer-design, collegium: qa, kind: agent, model: claude-opus-5-5, harness: claude-code }
  # D-033: declared so the closed codex lane's records (W-102–W-109) stay
  # readable and blocking-clean; not a live dispatch target.
  - { id: pre-reviewer, collegium: qa, kind: agent, model: gpt-5.6-terra, harness: codex, retired: true }
  - { id: ops-lead, collegium: ops, kind: agent, model: claude-opus-5-5 }
  - { id: production-guest, collegium: production, kind: human }
# W-704 (W-531, D-241): the role contract's table. Every old id reads as its seat forever and runs live, with a notice,
# until live_until (or past it while an opus at or below last_opus is in flight); a permanent name (D-262 B) is the
# seat's own, interchangeable with its id. An entry's model and harness are the routing the old id ran on.
sella_aliases:
  since: 2026-11-22T00:00:00Z
  live_until: 2027-02-20T00:00:00Z
  last_opus: W-714
  ids:
    producer: production-lead
    ladder-lead: production-architect
    guest: production-guest
    eng-lead: { to: engineering-lead, permanent: true }
    eng-architect: { to: engineering-architect, permanent: true }
    architect: engineering-architect
    builder: engineering-builder
    builder-codex: { to: engineering-builder, model: gpt-5.6-sol, harness: codex }
    builder-terra: { to: design-builder, model: gpt-5.6-terra, harness: codex }
    ui-lead: { to: design-lead, model: gpt-6-astra, harness: codex }
    ui-architect: design-architect
    spec-reviewer: qa-reviewer-engineering
    ui-spec-reviewer: qa-reviewer-design
    sec-lead: ops-reviewer-security
""" + s[j:]
rep("spec_reviewer: spec-reviewer\n", "spec_reviewer: qa-reviewer-engineering\n")
rep("ui_spec_signer: ui-architect\nui_spec_reviewer: ui-spec-reviewer\n", "ui_spec_signer: design-architect\nui_spec_reviewer: qa-reviewer-design\n")
rep("""spec_seats:
  since: 2026-11-01T04:24:32.000Z
  collegia:
    engineering: { signer: architect, reviewer: spec-reviewer }
    ops: { signer: ops-lead, reviewer: spec-reviewer }
    qa: { signer: qa-lead, reviewer: spec-reviewer }
    production: { signer: ladder-lead, reviewer: spec-reviewer }
    design: { signer: design-lead, reviewer: ui-spec-reviewer }
""", """# W-704 (W-590): legacy_signer signs every opus started before since, so the design magister moves without moving them.
# D-262 A: design-architect signs design specs; design-lead holds the delegated UI rulings (ui_ruler).
# qa-lead stays on Opus until the post-merge Sol records PR (D-269 item 2), so its specs are reviewed on Sol by qa-reviewer-engineering (D-150 C: one writes, another model checks).
spec_seats:
  since: 2026-11-01T04:24:32.000Z
  legacy_signer: engineering-architect
  collegia:
    engineering: { signer: engineering-architect, reviewer: qa-reviewer-engineering }
    ops: { signer: ops-lead, reviewer: qa-reviewer-engineering }
    qa: { signer: qa-lead, reviewer: qa-reviewer-engineering }
    production: { signer: production-architect, reviewer: qa-reviewer-engineering }
    design: { signer: design-architect, reviewer: qa-reviewer-design, ui_ruler: design-lead }
""")
# the one write, after every preimage matched
open(p, "w", encoding="utf-8").write(s)
