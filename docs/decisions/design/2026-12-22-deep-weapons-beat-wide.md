---
status: proposed
date: 2026-12-22
topic: Weapons and guards
---
# A weapon grows with depth, not width

**Decision.** Built for the user to try. A conjured weapon's damage comes from its deepest element: each further rune of it adds more than a whole rune's damage, in every hit the weapon lands on a body. Any other element adds only a sliver of damage and keeps its status: wet, frost and the chance to stun count every rune as before, while a burn still catches but grows with the damage, so an extra Fire burns less than it did. The two numbers are `ARMS.deepRune` and `ARMS.wideShare` in [config.ts](../../../game/packages/sim/src/config.ts), both on the F2 Tune panel. On a tie the element that leads the weapon counts in full. A Steam rune is a Water and a Fire, so one of the two is the extra and a single Steam hits softer than before. Damage to walls is unchanged.

**Why.** Pools start at one rune each and deepen slowly, so a deep weapon is a late one and a mix is what you can make first. Before this, four Fire did no more damage than one Fire, Water, Lightning and Arcane together. The user on [#5](https://github.com/magnevan/wizard-sim/issues/5), 2026-12-22: "I think going deeper in an element should definitely scale the weapon proportionally, but maybe going wide should not benefit as much"; then, in the project thread: "I think we should maybe try giving a very small benefit for wider runes, and to compensate - a much larger benefit for deeper runes".

**Trade-off.** A weapon's mix is now chosen for its statuses, not its damage. Mixing in an element that takes the lead can lower damage, because it changes the weapon: Fire with Arcane is a wand, which hits softer than a sword but from range. And a deep weapon out-damages the same runes as a spell on one standing target, where weapons used to be the cheap, weaker option ([current state](../../current-state/weapons.md)).

**Rejected.**
- Proportional depth with extras at half damage, the first proposal: the user wanted a bigger gap.
- The same rule for motes, orbitals, glyphs and guards: each counts its runes its own way, so each needs its own look.

**Record.** [#5](https://github.com/magnevan/wizard-sim/issues/5) has the measurements.
