---
status: accepted
date: 2026-12-23
topic: Sim and determinism
---
# Who goes in is the nearest six, asked again each tick

**Context.** The user, on more goblins than fit round one wizard: "they don't just stand in line, but rather keep some distance or go to another target" ([design record](../design/2026-12-23-goblins-fan-out.md)). [The fan](2026-12-23-fan-round-the-target.md) already orders the goblins round each target once a tick.

**Decision.** `planFan` (`game/packages/sim/src/fan.ts`) lets the nearest `FAN.fit` in; one at its blows counts as `FAN.keep` nearer, so it keeps its place. The rest wait: `prowl` gives each its own distance and place in a ring, a short walk every couple of seconds and a stand in between. In `nearestPrey` a target with no room seems `FAN.detour` further off (`crowdedOut`), so a goblin with nowhere to go picks a friend who has room.

**Why.**

- **No new state,** as with the fan. Who waits follows from positions. A goblin's own target, already in the state, keeps it from swinging between two wizards: another with no room either seems `FAN.keep` further off than its own.
- **Walk, then stand.** The goblin has one forward walk; a slow sideways circling would slide. It faces where it walks and watches you when it stands, and the facing it had last tick says which it was doing.
- **With a wall or a shield between, nobody waits:** they all come on and batter it, as before.
- **A frozen, stunned or floored goblin holds no place.** Otherwise freezing the front six held the whole pack off.
- **An order or a mode that picks the target** (`orderTarget`, `EnemyRules.target`) is obeyed: those goblins wait, but don't look for a friend.
- **Six:** what fits. A pack of 12 lands as many blows on a wizard who stands still with six going in as with all of them (92 in 30 s either way); the rest only pushed.

**Measured** (`prototypes/03-goblin-movement/measure.mjs`, ten goblins, 20 s). Standing still: 53 blows, from 48. Walking to and fro: 24, from 33. Twelve on two wizards 6 u apart: six on each, where all twelve stood round one, and twice the blows between the two. The balance report's Survive doesn't change.

**Rejected.** Attack tokens handed out by a director: state, and cases for every death, for the same result. A second fan further out that walks round steadily: it reads as a dance.

**Consequences.** Skulkers can use the same prowl: they are ones who wait by choice.
