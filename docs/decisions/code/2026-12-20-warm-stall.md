---
status: accepted
date: 2026-12-20
topic: 3D view
---
# The shader warm-up moves on when no program has become ready for 2 s

**Context.** The warm-up waited until every program reported ready or `WARM_CAP_MS` (15 s). Timing it ([2026-12-20-load-timing](2026-12-20-load-timing.md)) showed it ran to the cap on every load. Some effect programs (the 13 to 15 KB fragment shaders that read the depth uniforms `uDepth`, `uRes`, `uNear`, `uFar`, and the sprays' and fire floor's) never report ready until something draws them. Left to report on their own they took 80 to 96 s; drawn, they finish in about a second.

**Decision.** `compiled()` in `view3d/fx/stage.ts` resolves when the programs are all ready, or none has become ready for `WARM_STALL_MS` (2 s), or at the cap. The programs it left are counted in the load's `shaders` note and compile at their first draw, behind the loading screen (the settle frames, and at boot the rehearsal).

**Why.** With Chrome's shader cache warm, a room switch went from 27 s to 3.8 s and a boot from 31 s to 28 s (the boot's wait was mostly real compile). The first frames after the screen stayed smooth (worst frame in the first half second: 28 ms).

**Rejected.**
- Lowering the cap: still a fixed wait, and a slow GPU with a cold cache needs the long one.
- Not waiting at all: a cold cache then compiles everything in the first drawn frames, after the screen is gone.

**Consequences.** A program not ready at the move-on that is first drawn only later in play (a room switch has no rehearsal) can hitch once. The check's "worst frame after the screen" watches boot only. Revisit if a switch shows a hitch.

**Since 2026-12-22** nothing is moved on from: every program is waited for behind the loading screen, and only one that stops reporting is waited for in a way that holds the page ([shader wait](2026-12-22-shader-wait.md)).

**Record.** [Load-time thread](../../threads/load-time.md), [first measurement](../../explorations/2026-12-20-load-time.md).
