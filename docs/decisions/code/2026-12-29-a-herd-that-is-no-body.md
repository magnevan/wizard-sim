---
status: accepted
date: 2026-12-29
topic: Sim and determinism
---
# The stag's herd is state of its own, not bodies

**Context.** Eight animals run round a ring all through the fight ([the stag](../design/2026-12-29-the-stag-hits-the-stone.md)), and no spell, wall or wizard touches them while they are smoke.

**Decision.** `stag.ts` keeps them in `w.stag`: where each is, what it does and for how long. Only what can be touched is a body: the stag while it lies there, the lamps (Fire heats them) and the wolves. One more body that nothing touches is who the herd's blows come from, so that wards, armour and going down work as with any enemy. It is `KIND.ally` with `Archetype.apart`, the only bodies that are no part of any fight, and an enemy only for as long as its blow lands.

**Why.** As bodies they would need an exception in every rule that meets one: aiming, collisions, wards that push, status effects, the count of enemies left, navigation. They would also take eight of the slots that wolves and a party's things need.

**How they are drawn.** `view3d/stag.ts` reads the state each frame and draws them with the fur and smoke of the wild animals (`pelt.ts`). The lamps' light on the ground is a short list of flames that the world's lit materials read (`mood.ts` `mdGlow`), because baked light can't go out. A scene without such lamps pays for one comparison.

**Rejected.** Bodies with a flag "is smoke": every new rule would have to remember it.
