#!/usr/bin/env python3
"""W-704 behaviour 5: the kept texts name the canonical seats. In studio/leges, studio/prompts and .claude/agents, every
old seat id used as a seat argument (`--sella <old>`, `--sella <old>.<ID>`) or a code span (`<old>`, `<old>.<ID>`) becomes
its canonical seat; a lex's amendment-log row (a line starting "| 20") is a record and keeps its words. eng-lead and
eng-architect stay as written: on this branch they are ordinary live aliases, and W-725 makes them permanent names again (D-262 B). Then the ui input prompt's seat lines. Usage:
w704-texts.py <repo>; prints each file it changed. All or none: `git ls-files` must exit 0, every listed file must be
readable and writable and every exact phrase must occur once; each is checked before the first write, and a rejection exits 2
naming it, with nothing written."""
import json, os, re, subprocess, sys
def refuse(why):
    sys.stderr.write(f"w704-texts: refused: {why}; nothing written\n")
    sys.exit(2)
def once(rel, text, a):
    n = text.count(a)
    if n != 1: refuse(f"{rel}: {json.dumps(a[:60])} occurs {n} times, not once")
if len(sys.argv) != 2: refuse("usage: w704-texts.py <repo>")
R = sys.argv[1]
OLD = {"producer": "production-lead", "ladder-lead": "production-architect", "guest": "production-guest",
       "architect": "engineering-architect", "builder": "engineering-builder", "builder-codex": "engineering-builder",
       "builder-terra": "design-builder", "ui-lead": "design-lead", "ui-architect": "design-architect",
       "spec-reviewer": "qa-reviewer-engineering", "ui-spec-reviewer": "qa-reviewer-design", "sec-lead": "ops-reviewer-security"}
alt = "|".join(sorted(map(re.escape, OLD), key=len, reverse=True))
ARG = re.compile(r"--sella (" + alt + r")(?=$|[^-A-Za-z0-9])")
SPAN = re.compile(r"`(" + alt + r")((?:\.[A-Za-z0-9<>-]+)?)`")
ls = subprocess.run(["git", "ls-files", "studio/leges", "studio/prompts", ".claude/agents"], cwd=R, capture_output=True, text=True)
if ls.returncode != 0: refuse(f"git ls-files exited {ls.returncode} ({ls.stderr.strip()})")
files = ls.stdout.split()
SEAT = [("# UI input prompt: the ui-lead's dispatch", "# UI input prompt: the design lead's dispatch"),
        ("when `next` orders the ui-lead's input", "when `next` orders the design lead's input"),
        ("dispatch the ui-lead seat (Codex `gpt-6-astra`)", "dispatch the design-lead seat (Codex `gpt-6-astra`)"),
        ("You are the studio's ui-lead (Codex gpt-6-astra), giving your UI input", "You are the studio's design lead (design-lead, Codex gpt-6-astra), giving your UI input")]
# sentences about the seats themselves, rewritten whole (an id swap alone would misstate them), and one amendment row per
# changed lex (D-261, D-262)
WHOLE = {
    "studio/leges/design.md": [
        ("Magister: the design lead, Codex `gpt-5.6-sol`, who writes and signs UI specs and prototypes; Claude Opus 5.5 reviews the UI spec and the UI build, and Codex `gpt-5.6-terra` builds (D-150 C). Until W-452 lands, the old seat ids `architect` and `ui-architect` keep running.",
         "Magister: `design-lead`, Codex `gpt-6-astra` (the UI lead folded in, D-260), who gives the UI input and holds the Patron-delegated UI rulings; `design-architect`, Codex `gpt-5.6-sol`, writes and signs UI specs and prototypes (D-262 A); Claude Opus 5.5 reviews the UI spec and the UI build, and Codex `gpt-5.6-terra` builds (D-150 C). Old seat ids (architect, ui-architect, ui-lead) read as their seats through `sella_aliases` (W-704)."),
    ],
    "studio/leges/production.md": [
        ("   prototype; the design lead (Codex `gpt-5.6-sol`) writes and signs UI specs and prototypes (D-150 C).",
         "   prototype; the design architect (`design-architect`, Codex `gpt-5.6-sol`) writes and signs UI specs and prototypes (D-262 A)."),
        ("   Until W-452 lands the old seat ids (`ui-architect`, `ui-spec-reviewer`, `ui-lead`) keep running,\n   and opera in flight finish on them (D-150 B).",
         "   Old seat ids read as their seats through `sella_aliases` (W-704), and opera in flight\n   finish on the seats they started under (D-150 B)."),
    ],
}
ROW = {
    "studio/leges/design.md": "| 2026-11-22 | Header: `design-lead` on Codex Astra is the magister and holds the UI rulings; `design-architect` on Codex Sol signs UI specs; old ids read through `sella_aliases` (W-704) | Patron (D-260, D-262) |",
    "studio/leges/production.md": "| 2026-11-22 | Seat ids are `{collegium}-{role}` (W-704): the magister is `production-lead`; the design architect signs UI specs; old ids read through `sella_aliases` | Patron (D-261, D-262) |",
}
# preflight: every read and every phrase, before the first write
planned = []
for rel in files:
    if not rel.endswith(".md"): continue
    p = os.path.join(R, rel)
    if not (os.path.isfile(p) and os.access(p, os.R_OK | os.W_OK)): refuse(f"{rel} is not a readable and writable file")
    try:
        text = open(p, encoding="utf-8").read()
    except (OSError, UnicodeDecodeError) as e:
        refuse(f"{rel} is unreadable ({e})")
    pre = text
    for x, y in WHOLE.get(rel, []):
        once(rel, pre, x)
        pre = pre.replace(x, y)
    out = []
    for line in pre.split("\n"):
        if not line.startswith("| 20"):
            line = ARG.sub(lambda m: "--sella " + OLD[m.group(1)], line)
            line = SPAN.sub(lambda m: "`" + OLD[m.group(1)] + m.group(2) + "`", line)
        out.append(line)
    new = "\n".join(out)
    if rel in ROW:
        rows = [i for i, l in enumerate(new.split("\n")) if l.startswith("| 20")]
        lines = new.split("\n")
        lines.insert(rows[-1] + 1, ROW[rel])
        new = "\n".join(lines)
    if rel == "studio/prompts/ui-input.md":
        for a, b in SEAT:
            once(rel, new, a)
            new = new.replace(a, b)
    if new != text: planned.append((rel, p, new))
# the writes, after every check passed
for rel, p, new in planned:
    open(p, "w", encoding="utf-8").write(new)
    print(rel)
