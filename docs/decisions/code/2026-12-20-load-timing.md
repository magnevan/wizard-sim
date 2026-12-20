---
status: accepted
date: 2026-12-20
topic: 3D view
---
# Each load times its own stages, from start to the first frame with nothing left to wait for

**Context.** The load is slow and nobody knew which stage was. The kit scene timed its own fetch, build and batch; nothing timed the shader warm-up, the effects' rehearsal or the page's start.

**Decision.** `load-timing.ts` holds one open load at a time: `View3D.load` opens it, the code doing a stage adds its time, and the first `draw` with `busy` false closes it. It prints a `[load]` line per stage, lists the last load in F4 Stats, and `scripts/loading-check.mjs` prints it (`--query` adds URL options to compare). What no stage covers is shown as `other`. `entry.ts` raises the resource timing buffer so the page's start can be read on the dev server too.

**Why.** The same timers run in the player's browser and in the check, so a number seen on one machine can be read the same way on another. They're always on: a few `performance.now` calls a load.

**Rejected.**
- `performance.measure` marks only: needs DevTools open, and the check would have to rebuild the stages from them.
- Timing in the check script from outside: it can't see the stages inside one frame (ground bake, warm-up).

**Consequences.** A new step in a load shows up in `other` until it's given a stage. Two loads that overlap (a switch during a load) report as the newer one.

**Record.** [Load-time thread](../../threads/load-time.md), [first measurement](../../explorations/2026-12-20-load-time.md).
