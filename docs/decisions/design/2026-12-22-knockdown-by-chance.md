---
status: proposed
date: 2026-12-22
topic: Statuses
---
# Knockdown is a chance that depends on the body, and a scrap of a hit never floors you

**Decision.** Proposed, to be built and felt in play ([#144](https://github.com/magnevan/wizard-sim/issues/144)). Earth's knockdown works like Lightning's stun: a chance that rises with the Earth runes and the size of the hit, and falls with the size of the body. A goblin goes down most times, a brute seldom. Below a minimum hit there is no knockdown at all, so a rock that breaks a stone slab and leaks a point of damage no longer floors the wearer. The numbers are the builder's to propose; stun's are `STATUS.shockRate` and `shockRef` in `game/packages/sim/src/config.ts`.

**Why.** Today any Earth damage that gets through stone armour knocks its wearer down. The user on the issue, 2026-12-22: "Iirc we made lightning stun probabilistic depending on the enemy. Knockdown could follow a similar model, but maybe with a minimum threshold".

**Trade-off.** Knockdown stops being something you can count on. A charged rock at a brute may now do nothing but damage and push, so the threshold and the chance need a try against each enemy.

**Open.** "Minimum threshold" is read here as the smallest hit that can knock down. How it is measured (damage dealt, or the share that got through a ward) is left to the build.

**Record.** [#144](https://github.com/magnevan/wizard-sim/issues/144); the slabs that raised it: [stone armour](2026-12-13-stone-ward-slabs.md).
