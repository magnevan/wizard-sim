---
status: accepted
date: 2026-12-23
topic: Sim and determinism
---
# The fan is worked out afresh each tick, from where the bodies stand

**Context.** [Goblins fan out round you](../design/2026-12-23-goblins-fan-out.md). The trial had it per goblin, with a memory of its own per body.

**Decision.** `planFan` (`game/packages/sim/src/fan.ts`) runs once a tick before anyone walks. For each wizard and ally it orders the goblins on it by bearing, cuts the circle at the widest gap, and notes how far round each has yet to go. `fanSpot` bends the approach by that, `fanEdge` steps a goblin round during its cooldown. An archetype opts in with `fans`; `heavy` is the brute's shove (`shoves` in `body-ticks.ts`). Knobs: `FAN`, F2 Tune, Enemy nav.

**Why.**

- **No new state.** Places follow from positions, targets and slots, so a rollback replays them and arrivals and deaths need no case of their own.
- **Pace is by slot** (`paceOf`), not `speedMult`: the battery's rules set that back to 1.
- **Once per target, not once per goblin:** the cost is the goblins that are after somebody, times wizards and allies, plus one small sort each (`fan bodies` in the work counts; none with fewer than two such goblins).
- **The side step between blows closes a gap when nobody new comes.** Goblins in contact don't walk. Three of nine struck down on one side, wizard standing still: ten seconds on, the widest open side averages 83° with the step and 127° without (158° before the fan). While newcomers keep coming the fan alone does it: 85° with the step, 87° without, 152° before.
- **The side step asks for more room than the approach** (`elbow`): goblins stand about 90° apart when they touch you, not 40°, or `spread` pushes them off again. With 40° three goblins on a wizard walked round and round, 484° each in 20 s; now 9° in 10 s, as with no fan.
- **Walls, orders and posts as before.** No clear way to the target, or to where the bend leads: the nav field. A body under an order to hold or flee, or on a mode's post, never gets here.

**Measured** (`prototypes/03-goblin-movement/measure.mjs`, scripted): in the design record. The balance report's Survive, one scripted wizard, eight seeds: 2.0 waves cleared on average from 2.6, and one is left standing at the end, from two. The plain waves with a scripted party don't clearly change: 5.0 cleared from 4.5, over few runs. The scripts don't move to avoid being surrounded, so expect less of a drop for a person; judge it by play.

**Rejected.** A slot kept per goblin (state in `buffers()`, and cases for every death and arrival). A general push by weight between all enemies: only the brute was asked for, and it would change every mixed crowd. A frozen or rooted goblin still stands in a brute's way as before.

**Consequences.** The hash trails of the battery's lesson and Survive changed on purpose. Everyone in a fan still presses in when there is no room; crowding is next and can hang on the same order.
