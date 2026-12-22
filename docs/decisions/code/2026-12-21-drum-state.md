---
status: accepted
date: 2026-12-21
topic: Sim and determinism
---
# The practice drum is turn-state plus rooted bodies, and blows reach it through a mode hook

**Context.** The drum needs arms that turn, straw that weapons can knock down, and brass that only a Heavy cracks, all under rollback.

**Decision.** `World.drum` (`sim/src/drum.ts`) holds the arm angle and speed, the fold and knock-down timers and each seat's progress, all listed in `buffers()`. Straw and brass are bodies (archetypes `hung` and `drum`) moved from the angle each tick; hung bodies push nobody. `Mode.struck` sees each weapon blow before it lands, so the drum decides what falls or cracks, and in this room a blow on a friend only nudges. The `drum` room is derived from the practice ground's compiled layout (`DERIVED_ROOMS` in `content/src/scene-room.mjs`).

**Why.** As bodies, the straw and the drum are hit by the existing cone, reach and aim code, so a blow that looks like it connects does. A derived room needs no second kit scene and draws with the practice ground's art.

**Rejected.** Hit tests of the drum's own: a second copy of the weapon cones. The yard's straw goblin archetype as it is: it has health, moves and fights. A hand-made room file: rooms are generated.

**Consequences.** Spells would also touch these bodies; only the weapons-only Sigil is unlocked here. A drum placed in another map needs a `drum` marker and that mode's hooks.

**Record.** [The first stage](../../explorations/2026-12-21-first-stage.md).
