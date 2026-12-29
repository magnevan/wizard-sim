---
status: accepted
date: 2026-12-29
topic: World, map and story
---
# Pots burns the hay of people who haven't paid, and you can stop it reaching the barn

**Decision.** On [the gang's land](2026-12-29-the-gang.md), a rick of hay stands beside the place where the goblins fill their pots, with a barn behind it.

1. **As you come into view Pots throws the first pot at the hay**: "First one's free!" It burns, sinks and blackens.
2. **The fire creeps through the stubble towards the barn**, a step every few seconds, for as long as he lives. It is fire on the ground like any other: it burns whoever stands in it, goblins too.
3. **Water puts it out** wherever it reaches, and it goes on from what is left, so a splash in the middle isn't enough. With Pots beaten it dies down by itself, and beating him before the pot has left his hand saves the hay as well.
4. **The barn can be saved for a while after it has caught.** Saved, it pays some coins and bread. Lost, it smokes on, and Pots has the last word.

On two quiet stretches of road one of the gang rides a goat, in somebody's straw hat. It bolts from a wizard with him on its back, and is only to look at. In the camp lies a sack nobody has touched; its tag can be read once the camp is quiet.

**In the hands.** One of the party goes for the fire and the others for the goblins, or everybody goes for Pots and trusts to being quick. Alone, you choose.

**Why.** The user approved the story it is in ("That sounds ok", chat, 2026-12-28): Pots "burns a haystack where people haven't paid [...] Put the fire out with Water, or drive him off before it reaches the barn." How fast it creeps, the reward and the words are ours.

**What it costs.** One more thing to watch in a fight that has flames on the ground already. The road's fight doesn't wait for it: a party that ignores it loses only the reward.

**Rejected.**
- A clock or a bar for the barn: the fire's own way over the ground shows how far it has come.
- The hay goes out at the first splash: then there is nothing to choose between the fire and the goblins.

**Record.** `game/packages/sim/src/rick.ts` (`RICK` has the numbers) and `sack.ts`; drawn by `client/src/view3d/rick.ts` and `goat-rider.ts`; placed by `tools/wilds/region-scene.mjs`. Test: `rick.test.ts`.
