---
status: accepted
date: 2026-12-25
topic: Sim and determinism
---
# An enemy with no field finds its own way round the rock beside it

**Context.** Issue #843: in the battery's fight on foot a goblin stopped for good between two tree trunks at (12, -24), so the fight never ended. He was 46 u from the wizards, outside their [nav windows](2026-12-10-nav-window.md), and an enemy out there walked in a straight line. With four scripted wizards it happened in 40 runs of 40.

**Decision.** In `game/packages/sim/src/nav.ts`, `steer` still walks an enemy with no field straight, unless the room's rock stands within 4 u (`LOOK`) ahead. Then `wayRound` floods a patch of grid 24 u across (`ROUND`) about the enemy, picks the cell where leaving the patch makes the shortest walk (the rest counted as a straight line), and heads for the farthest cell on the way there that it can see. A way out that ends less than 6 u nearer the target is not taken (`GAIN`): without that, an enemy at a long wall turned back every other tick and twitched. The flood follows from the room's rock and two cells, so it needs no state, and the ways found lately are kept and reused.

**Why.** The cost stays with the enemy that is blocked, not with the map: a flood of about 2,400 cells when a blocked enemy or its target changes cell, counted as `nav.round`.

**Rejected.**
- A field over the whole room: the cost the windows were made to remove.
- Bigger windows: every wizard pays for them always, and the opening's far stretches are still outside.
- Moving the two trunks: the same trap is in many places.

**Consequences.**
- A wall longer than the patch still holds an enemy, such as the two long walls of the road below the battery's south gate, to the west of them.
- Beside a cast wall or a glass an enemy walks straight as before: the patch knows only the room's rock, and would take it round a wall that is there to hold it.
- Scripted walkers (no wizard's field asked for) walk as before.

**Record.** [Issue #843](https://github.com/magnevan/wizard-sim/issues/843); changes what [the nav window](2026-12-10-nav-window.md) says of an enemy that is away.
