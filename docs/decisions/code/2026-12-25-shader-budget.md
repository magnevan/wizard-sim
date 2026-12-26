---
status: accepted
date: 2026-12-25
topic: 3D view
---
# Each full map has a budget for the shaders its load makes

**Context.** The opening's shaders went from 344 programs and 15.5 MB of source on 22 December to 451 and 25.7 MB on the 25th, and its shader stage on the laptop from 23 s to 92 to 95 s. Each change was reviewed on its own and none looked large. Nothing counted the total.

**Decision.** `npm run check:frame-cost` counts the programs a room's load makes and their source, and holds both to `shaders` in `scripts/frame-cost.budget.json`: the count plus a twentieth. Over it, CI fails and lists the largest programs with what wears them. A raise needs `--write --why "<reason>"`, like every budget in that file.

**Why.** The counts are the same on any machine, where compile times are not, and the check already loads both full maps in CI, so it costs no extra job. Source size stands beside the count because one ground program costs as much as dozens of small ones.

**Rejected.** A budget in seconds: CI has no graphics card. A cap on one program's size: it misses many copies of a middling one, which is what happened.

**Consequences.** Counts come from the check's own page (a test picture, low shadows, no anti-aliasing), which makes fewer than a player's: 298 programs for the opening, where the game's own load made 389 the same day. Compare them only with each other. Starting counts: the district 248 programs and 7,905 KB, the opening 298 and 12,263 KB.

**Record.** [Load-time thread](../../threads/load-time.md), [the perf work gate](2026-12-21-perf-work-gate.md).
