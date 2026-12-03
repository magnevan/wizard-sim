---
status: accepted
date: 2026-12-03
topic: Spell grammar and elements
---
# A coat obeys the queue's cancels

**Decision.** When a shot, beam or spray picks up a coated force field's elements on its way out, opposites cancel rune for rune as they do in the queue: Fire against Cold and Ice, Water against Lightning, Earth against Lightning, Life against Arcane. So Steam (Fire and Water) never travels with Ice or Cold: an Ice shard shot out through a Steam field loses its Ice to the field's Fire, a Steam spray through a Cold field loses its Fire. A shot that has nothing left is spent at the field, as an emptied queue casts nothing. Steam's scald and Ice's freeze go when what makes them is cancelled. Guard coats already mixed this way; all three now share one helper. Code: `elements.ts` `cancelOpposed`, `effects.ts` `withCoat` and `coatMissile`, `guards.ts` `mixCoat`.

**Why.** The user, on the Shard stream's extras: "Think maybe steam should be disallowed with ice and frost. Feels like they would cancel." The queue already made that true (none of the 684 queues runes can make holds Steam beside Cold or Ice); the field coat was the one way round it, adding elements with no cancel check. Asked how far to go, the user chose every queue cancel over Fire alone or a coat that's simply refused.

**Rejected.** Cancelling only Fire against Cold and Ice in a coat (a second, narrower rule players would have to learn); a field that won't coat a shot it would cancel (the shot passing through unchanged hides that the elements met).

**Costs accepted.** A coat can now weaken or spend an ally's shot: shooting Ice out through your own Fire field wastes it. Players already meet this rule in the queue.

**Record.** [Thread](../../threads/spell-effects-3d.md), Missiles step 8.
