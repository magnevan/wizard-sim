---
status: accepted
date: 2026-12-28
topic: World, map and story
---
# A back yard tells who lives in the house

**Decision.** Behind a village's houses lie fenced yards ([every place has a reason](2026-12-28-every-place-has-a-reason.md)), and each shows one household at its work: a potter's kiln and shard heap, a dyer's three vats and cloth on the line, a wheelwright's cart up on a block, beehives under a roof, a fish smoker, a goat, hens, an orchard, washing, and an old widow's bed gone over. Thirteen in all (`YARDS` in `tools/wilds/yards.mjs`).
- **No two yards are the same size or shape.** A poor household has a small one, a trade a big one. What tells the household always lies there; the rest comes in groups that are left out when there's no room.
- **The hens, the cock and the goat move** (`view3d/animals.ts`). They peck, scratch, bathe in the dust, graze and wander inside the fence, and run when a wizard comes close. Two never stand in one another.
- **They are only for the eye.** Every player's own picture moves them, so two friends don't see a hen in quite the same spot. Nobody bumps into them, no spell harms them, and goblins don't mind them.
- **The snowy pass has no orchard and no bees.**

**Why.** The yards were all the same rectangle with cabbages in it, so a village was a row of like houses. The user picked all ten of Astra's painted yards (2026-12-28), and asked for two things: that sizes differ, since like ones don't look organic, and that the animals are rigged so they move.

**What it costs.** 37 still pieces and the one picture they share (about 5 MB) and four animals (about 1.2 MB). An animal is fetched only when a wizard comes near one.

**Rejected.**
- Animals in the shared simulation, so that all see the same and spells could hit them: they would have to go into every rollback and snapshot, for something nobody plays with. It can still come if hens should ever matter.
- Meshy for the models: Astra modelled, textured and rigged them all from its own drawings, so they match the paintings and cost no credits.
