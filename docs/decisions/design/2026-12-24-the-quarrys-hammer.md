---
status: accepted
date: 2026-12-24
topic: The opening and the battery
---
# The quarry's hammer breaks whatever is frozen under it, and stopping it gives you Earth

**Context.** Earth is learned in [the quarry](2026-12-24-the-quarry-on-the-haul-road.md). The user agreed to the pictures of its floor and of the blow ("Yes, build toward these", 2026-12-24). An Earth well drives the great hammer, and has too much in it. What the hammer does to the goblins is what Earth will do in your own hands: it breaks the frozen. The numbers and the smaller choices below are the builder's; the user can turn any of them round after playing.

**Decision.**
- **A blow every 3.2 s**, the same on every screen: the head rests, rises for 1.5 s and falls in 0.2 s. The rise is the warning, and it has to tell from anywhere on the floor: the head's shadow gathers on the slab, grit runs off the beam and the well brightens.
- **On the slab** a blow does 60 to a wizard (never a kill from full health, frozen or not) and 120 to a goblin, before wards, and whatever is frozen breaks outright, a brute as well. A goblin counts as on it with any part of its body over the rim. **Round it**, 6 u out, everybody is floored: a wizard for 0.6 s, a goblin for 1 s.
- **The beat was set to the freeze, not the freeze to the beat.** One placed Water and one placed Cold, held for a full rune each, keep a brute frozen for 3.4 s, so a blow always finds him. With the 4 s first planned he thawed first when he froze just after a blow. (Later the same day [freezes got twice as long](2026-12-24-freezes-last-twice-as-long.md); the beat stayed.)
- **First sight.** A goblin iced fast by the burst trough stands on the slab, others beside it. The head stays down until somebody steps on the floor. Then the view goes to the hammer once, for 5 s, [in a gap](2026-12-24-the-view-waits-for-a-gap.md), while it rises and breaks him. After that it leans up to 5 u north while the hammer pounds, so that the head stays in sight.
- **The fight.** Two lots, together as many brutes as there are wizards, and at least two. Hurting any of them from outside the floor starts it too. The second comes down the cut when the first brutes are dead, or after 30 s. If everybody goes down it starts again from the head of the haul road.
- **X held for 1.8 s at the well between two blows stops the hammer**, head in the air. A blow throws off whoever holds it, and the hold starts over. It can be done while the others still fight. Earth comes to everybody 1.3 s later, and the downed get up.
- **The snow stops on the haul road**, so that you climb out of the harbor's cold into the warm quarry of the pictures.

**Measured** with test wizards (one rune of each element, seeds 5 and 9), from the first step on the floor until nobody is left; the runs were stopped at 100 s. Round the hammer one wizard leads the brute over the slab while the others soak and chill him.

| | Leading the brutes over the slab | Cold and Lightning anywhere |
|---|---|---|
| One | 41 and 54 s, 12 to 15 health lost | 59 s, 59 lost |
| Two | 57 and 76 s, 296 to 354 lost, nobody or one down | 71 s, 394 lost, two down and a fresh start |
| Four | 57 and 70 s, 529 to 567 lost, three down | 69 s, 896 lost, four down and a fresh start; the other run not done in 100 s |

So the hammer saves health for every number, by 10 to 25 percent for two and by a third or more for one and for four, and nobody had to start over with it. The time it saves varies: one of the two runs for two wizards was slower than fighting anywhere. Fire with Lightning won no run with any number: it neither stops a brute nor breaks one, and the scripts stand still to cast within his reach. A person will do better, but the brutes are hard without freezing.

**Since.** The well is [the Earth source of five standing stones](2026-12-25-five-sources-in-motion.md): it lifts the head by taking its weight, so the cog is gone, and it stands 3.5 u further south-west, clear of the hammer's tail.

**Trade-offs.** The hammer floors you as well as them, so whoever lures has to time it; friends can soak and chill from outside the ring. A plain fight away from it works too, so nobody is made to learn the rule here; the bend after it asks again.

**Rejected.** A 4 s beat (above). A ring of 9 u and one brute more than there are wizards, the first numbers: the ring reached nearly the whole floor, so every blow floored the friends who were soaking and chilling as well as the one who lured, and leading brutes paid only for a wizard alone. A head that blocks like a wall: while it is low it shoulders people aside instead. A dust ring drawn like the Earth rock's impact: at that size it looked like a rope lying on the floor.

**Still open.** Whether Fire needs to do more to a brute: Fire with Lightning can't yet win here by scripts. For the ground's real look: the thin dark lines where the bench tops meet their cliff caps are plain to see behind the well and at the cut. Sounds: none goes in before the user has heard it (issue 762).

**Record.** `game/packages/sim/src/quarry.ts` (`QUARRY`), `game/packages/sim/test/quarry-hammer.test.ts`, played from `?at=quarry`.
