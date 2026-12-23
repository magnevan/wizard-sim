---
status: accepted
date: 2026-12-23
topic: Sim and determinism
---
# Going round a wall, an enemy looks where it walks

**Context.** The user, after playing the [fan and the crowding](2026-12-23-room-for-six.md): "they look like they're walking into the wall when they need to get around it". Every enemy faced its target every tick, through rock too, so it slid along a wall sideways with its face to it. Behind rock, goblins looked more than 45° off their path for up to 47% of the time. They hardly ever really pressed into the rock (under 2%), but a brute did at a corner, for about 1.5 s: its line past the corner is cleared for a goblin's width.

**Decision.**

- **While `steer` takes a body round something, it faces the way it walks** (`enemies.ts`, the approach); with a clear way again it faces its target, as before.
- **On its way to a target a body turns at `WALK_TURN`,** so that neither a corner nor coming out from behind it is a snap. A wind-up still faces its target at once: blows are judged by the face.
- **A shieldbearer keeps its shield towards its target** all the way round, as before: it turns too slowly to look away and be back in time.
- **A detour bends along rock it touches** (`nav.ts` `slide`) instead of pressing into it. Players' barriers don't count: enemies break those.

Behind a wall, six goblins and a brute now look off their path 9% of the time, from 96% (`fan.test.ts`).

**The scripted players had a wall fault too.** On Survive's middle map the bots (`bot.ts`) walked straight at an altar and stuck on the ring wall for good, on main as well; they now find their way (`wayTo`). With them fixed, a scripted wizard alone clears 1.7 waves over 40 seeds, 1.8 without this change and 2.4 before goblins fanned out.

**Rejected.** Clearing the line for each body's own width: a wide body beside a wall then never has a clear line to anything, and wavers between cells.
