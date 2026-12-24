---
status: accepted
date: 2026-12-24
topic: The opening and the battery
---
# The quarry's hammer breaks whatever is frozen under it, and stopping it gives you Earth

**Context.** Earth is learned in [the quarry](2026-12-24-the-quarry-on-the-haul-road.md). The user agreed to the pictures of its floor and of the blow ("Yes, build toward these", 2026-12-24). An Earth well drives the great hammer, and has too much in it. What the hammer does to the goblins is what Earth will do in your own hands: it breaks the frozen. The numbers and the smaller choices below are the builder's; the user can turn any of them round after playing.

**Decision.**
- **A blow every 3.2 s**, the same on every screen: the head rests, rises for 1.5 s and falls in 0.2 s. The rise is the warning, and it has to tell from anywhere on the floor: the head's shadow gathers on the slab, grit runs off the beam and the well brightens.
- **On the slab** a blow does 60 to a wizard (never a kill from full health) and 120 to a goblin, before wards, and whatever is frozen breaks outright, a brute as well. **Round it**, 9 u out, everybody is floored for 0.6 s, both sides.
- **The beat was set to the freeze, not the freeze to the beat.** One placed Water and one placed Cold, held for a full rune each, keep a brute frozen for 3.4 s, so a blow always finds him. With the 4 s first planned he thawed first when he froze just after a blow.
- **First sight.** A goblin iced fast by the burst trough stands on the slab, others beside it. The head stays down until somebody steps on the floor. Then the view goes to the hammer once, for 5 s, while it rises and breaks him. After that it leans up to 5 u north while the hammer pounds, so that the head stays in sight.
- **The fight.** Two lots, together one brute more than there are wizards. The second comes down the cut when the first brutes are dead, or after 30 s. If everybody goes down it starts again from the head of the haul road.
- **X held for 1.8 s at the well between two blows stops the hammer**, head in the air. A blow throws off whoever holds it, and the hold starts over. It can be done while the others still fight. Earth comes to everybody 1.3 s later, and the downed get up.
- **The snow stops on the haul road**, so that you climb out of the harbor's cold into the warm quarry of the pictures.

**Measured** with test wizards (one rune of each element, seeds 5 and 9), from the first step on the floor until nobody is left; the runs were stopped at 100 s.

| | Leading the brutes over the slab | Cold and Lightning anywhere |
|---|---|---|
| One | 57 to 70 s, 30 to 106 health lost | not done in 100 s, 258 lost |
| Two | 56 to 61 s, 104 to 159 lost | 52 to 55 s, 109 to 152 lost |
| Four | 62 s with two down; the other run not done in 100 s | 59 to 61 s, 341 to 385 lost |

So the hammer pays for a wizard alone, and makes no difference for two. Four test wizards get in each other's way round it. Fire with Lightning, and blows alone, lost with every number of wizards: the scripts stand still to cast, and a person will do better, but the brutes are hard without freezing.

**Trade-offs.** The hammer floors you as well as them, so fighting beside it costs you your footing every 3.2 s. A plain fight away from it works too, so nobody is made to learn the rule here; the bend after it asks again.

**Rejected.** A 4 s beat (above). A head that blocks like a wall: while it is low it shoulders people aside instead. A dust ring drawn like the Earth rock's impact: at 9 u it looked like a rope lying on the floor.

**Still open.** Whether four people use the hammer at all, and whether Fire needs to do more to a brute. Sounds: none goes in before the user has heard it (issue 762).

**Record.** `game/packages/sim/src/quarry.ts` (`QUARRY`), `game/packages/sim/test/quarry-hammer.test.ts`, played from `?at=quarry`.
