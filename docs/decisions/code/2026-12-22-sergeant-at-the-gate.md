---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# The gate's people are allies with a post; the sergeant is moved by hand

**Context.** [The sergeant holds the battery's south gate](../design/2026-12-22-sergeant-at-the-battery.md) with a guard and whoever was saved at the infirmary. They must fight, keep their ground, never die, and be the people you met.

**Decision.** `sim/src/battery-guard.ts` keeps one byte a body (`battery.post`: her, the guard, or which patient) and five numbers for what she is doing (`battery.guard`).

- The guard and the saved are ordinary allied soldiers. Two hooks hold them: `EnemyRules.allyPost`, where they stand, and the new `allyMinds`, which enemies they may go for. `Mode.spares` keeps their last health, and an enemy doesn't go for a spared one while it lies floored.
- She is the yard's archetype, passive, moved and swung by her own code as in the yard (`bout.ts`), here with `steer` so that she goes round the well. Her yard body leaves the world once the drill is over and nobody is near the yard. Until then there are two of her, and only a party split between yard and battery could tell.
- Their bodies exist only while a wizard is within 60 u of the gate. On the way back they are at their posts.
- Who comes is read from `w.party.saved`, so it holds after a save or a jump.
- The hurt people's models have no attack. All of Meshy's people share one skeleton, so on loading they are lent the guard's slash (`model-pose.ts` LENT: its turns above the hips, not his proportions) and his sword. It costs no new file.

**Rejected.** Exporting a slash into each model: the source meshes are on one laptop, and it adds the same clip three times. An archetype of her own with an attack: a second way for her to swing, that would drift from the yard's.

**Consequences.** Both battery hash trails moved: the new pool is in the hash from the first tick, and the fight on foot sends other numbers.

**Later.** One of them leaves the gate to lead the party west ([the crystal is a body](2026-12-22-crystal-is-a-body.md)).
