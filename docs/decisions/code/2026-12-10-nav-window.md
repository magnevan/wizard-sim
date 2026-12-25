---
status: accepted
date: 2026-12-10
topic: Sim and determinism
---
# Enemy nav covers a window round each wizard, not the whole room

**Context.** Issue #17: nav's grid and its four distance fields covered the whole room, so a big room cost in step time and in state what its area cost. The court (408 x 324 cells at 0.5 u) carried 2.2 MB of nav state, most of what `hashWorld` hashed, and a four-seat rebuild flooded four fields of 132,000 cells every 0.3 s even after #55's bucket queue. The user chose (2026-12-10) to keep nav only near the wizards, because enemies always spawn near them.

**Decision.** In `game/packages/sim/src/nav.ts`, each seat's field covers a window of the grid, `NAV.windowW` x `windowH` (64 x 48 u, so 128 x 96 cells; config.ts, Tune › Enemy nav), at most the room's grid:
- `placeWindow` centres it on the wizard at each of that seat's rebuilds, its corner floored to `NAV.windowSnap` (4 u) steps and kept inside the grid. The corner is state (`nav.origin`), and so are the window's size and snap step (`nav.win`, fixed when the world is made, so a tuned size or snap applies at the next room load).
- The room's own rock is still marked once over the whole grid, outside state (#55's cache); each rebuild copies the window's part of it and marks the spell walls and barriers into the window only. `nav.blocked` and `nav.field` are MAX_SEATS x window cells.
- After the flood, `markOut` tells apart why a cell wasn't reached. It first floods the window over the room's rock alone, from the wizard. An unreached cell that the room's rock alone leaves joined to the wizard is shut out by the players' walls (a Place self-ring, a Ring of ice, an alcove walled off): it stays unreached, `cutOff`. An unreached cell that the room's rock cuts off, and that connects through such cells to a window edge with more room beyond it, is marked `OUT` (a field value): its way, if any, lies outside the window.
- `route` answers three ways: a way on the field; walled off inside the window (`cutOff`: the enemy batters what it's pressed against, so a ring of spell walls round the wizard is battered in every room); or away (outside the window, or in an `OUT` pocket). An enemy that's away walks straight at the wizard (since 2026-12-25 [round the rock in its way](2026-12-25-way-round-without-a-field.md)), and `cutOff` and `atBarrier` are false for it, so it never batters the room's rock.

Rooms no bigger than the window (the Sanctum, Survive, the terraces and the practice ground) keep a window the size of the grid at the corner 0, so they steer exactly as before.

**Why.** The cost no longer grows with the room. Measured with a probe stepping `tickNav` alone in node, the best of 40 periods of 0.3 s (the machine was loaded, so medians were noisy): the court went from 2.1 ms to 0.5 ms a period with one wizard and from 10.7 ms to 1.9 ms with four (the worst single tick from about 6.7 ms to 1.3 ms); the infirmary with four from 13.0 ms to 1.9 ms. Nav state went from 2,195 KB to 240 KB in the court (1,192 KB to 240 KB in the infirmary), and `hashWorld` in the court from about 5.4 ms to 1.8 ms.

**Rejected.**
- A coarse field over the whole room plus a fine one nearby (option 2 on #17): better long routes, but nothing chases across the map, and 2 u cells either close the 3 u gates or invent gaps. It can be added later on top of the window.
- Hand-drawn fight regions per map (option 3): every map would need them, and a fight that drifts out of its region breaks.
- An away enemy walking to the nearest frontier cell instead of straight: it needs a search per enemy per tick and only helps an enemy that started far from every wizard, which the spawns don't do.

**Consequences.**
- Enemies have no wake or leash radius (each chases its nearest wizard wherever it is), so nothing has to fit inside the window; an enemy spawned far outside it walks straight and can stand pressed against a building until its wizard comes within 32 x 24 u. If spawns ever move far from the wizards, this is the first thing to revisit (the window's size, or the coarse field above).
- A way round that leaves the window (a pocket whose door is more than about 24 u off) is not found: the enemy inside it walks straight instead.
- When players' walls close the only way inside the window but the room has a long way round outside it, the enemy batters the walls instead of walking the long way, as the whole-room field would have had it do.
- A first version marked every unreached cell open to a window edge `OUT`, including those outside a ring of spell walls, so enemies in the court stopped battering a self-ring. The review on PR #108 caught it; `nav-window.test.ts` now covers a self-ring in the court.
- The golden hash and every mode's hash trail were re-recorded: the nav buffers changed shape in every room, and in rooms bigger than the window enemies far from the wizards move differently.

**Record.** [Issue #17](https://github.com/magnevan/wizard-sim/issues/17); builds on [the bucket queue and rock cache](2026-12-10-nav-field-bucket-queue.md).
