---
status: accepted       # accepted when written; the user can veto (then rejected, with a line saying why)
date: YYYY-MM-DD       # the day it was decided; the file name starts with it
topic: Sim and determinism   # one of TOPICS.code in tools/docs-check/decisions.mjs
# fights: [archer, runes]   # only if it changes how fights go: what it touches (README.md, "Changes that a fight feels")
# supersedes: [code/YYYY-MM-DD-slug]
# superseded-by: [code/YYYY-MM-DD-slug]
---
# The decision, as a short sentence

**Context.** What forced a choice: the constraint, the bug, the measurement.

**Decision.** What the code does now, and where (`path/to/file.ts`, the function or constant).

**Why.** The reason over the alternatives; numbers if it was measured.

**Rejected.** The options that lost, and why, one line each.

**Consequences.** What this makes easy or hard later, and what would make it worth revisiting.

**Record.** Links to the thread, exploration, issue or design record this came from (optional).
