---
status: accepted
date: 2026-12-23
topic: Sim and determinism
---
# The walk to the cold store: a cap that counts statues, and wind as lost ground

**Context.** The harbor's first fight should be about getting to a door, not about killing. Freezing goblins with Water has to be worth it although a frozen body takes no extra damage.

**Decision.** In `#ice`, goblins walk in for as long as the store is wild, up to a cap that counts everyone standing, statues too, and a statue's freeze can't run out before the ice breaks (`walkIn`, `keepStatues`). The wind takes half of a wizard's ground on the way up the quay, after they have moved (`blow`, in the mode's `late` hook). Fire counts on the crystal through the same function that melts the bay, whatever the cast's shape (a cast on yourself reaches nothing), with a rest between counts and only from near by.

**Why.** With the cap counting statues, one good splash empties the way for the rest of the walk, which is the whole lesson. Taking the ground back after the step leaves walking speed and its prediction alone. The rest between counts makes a held spray and three placed fires take equally long.

**Rejected.**
- Extra damage on frozen goblins: it would change every fight in the game for the sake of one.
- A stronger wind that pushes: it moves a wizard who stands still, which reads as the game taking the controls.
- The crystal as a body with health: every enemy, aim and count would have to be told that it isn't one.

**Consequences.** Without the wind the numbers fall apart, because a wizard outwalks a goblin nearly two to one ([measured](../../explorations/2026-12-23-your-own-ice.md#the-walk-to-the-store)). Any place that wants a chase on foot has to deal with that.
