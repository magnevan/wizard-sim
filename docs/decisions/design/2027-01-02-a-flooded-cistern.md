---
status: proposed
date: 2027-01-02
topic: Enemies
fights: [flooded-cistern]
fights-line: A new fight indoors, over walkways and water, against a necromancer who calls the dead out of it
---
# A flooded cistern

**Decision.** The second place made for fighting indoors is a flooded cistern: one hall of 30 by 18 u, walkways over chest-deep water, and a necromancer on the far side who calls the dead up out of it. It is a fight to rate (`flooded-cistern`, from the hall of doors), with a look of its own after the painting the user liked. Rules: `packages/sim/src/cistern.ts`; the fight: `challenges/cistern-1.ts`; the look: `packages/client/src/view3d/places/cistern.ts`.

- **Two rise every 9 seconds, near you, for as long as he stands.** Clearing them settles nothing. He keeps to his place, behind a pier that no spell reaches him past, until a wizard is within 9 u or has hurt him.
- **Three ways to him.** The short one runs through a dead knight. The long one goes round by the walls. The water is open everywhere: it slows and soaks you, and Cold lays ice on it that anybody walks on, by the rules of the generated lands (`wade.ts`).
- **The gate behind you.** When he falls it opens, where you came in, and a second necromancer walks in with three skeletons. You have to go back the way you fought for. With him the dead fall too.

**Why.** The user picked it with two others from three painted places (2027-01-01) and asked for "more constrained space and lack of escape routes". A hall full of water does that without more walls: you see the whole room from the start and can't be anywhere at once. It also gives Cold a use that isn't harm.

**What the scripts showed.**

| Version | The script at the player's level |
| --- | --- |
| The first one, with a second dead knight behind the gate | Won 0 of 12 |
| Two rising every 9 s, and skeletons in that knight's place | Won 18 of 32 for 1.2 health bars, 97 s |

It never lays ice, so these numbers leave out the way across that the place is built for. Nobody wins by shooting from the start: both callers stand where no spell from there reaches.

**Found on the way.** Nine of the first 32 goes never ended, because a knight's blow had thrown the wizard out through a wall. It could happen in every walled fight, and [no longer can](../code/2027-01-02-no-blow-through-a-wall.md).

**Rejected.**
- Deep water that nobody can enter: then the walkways are corridors, and Cold does nothing.
- Water that rises or falls while you fight (the wheel on the wall): a second rule in a room that already has one. The wheel is there if it's wanted later.
- The dead rising right beside you: they come up at least 3.5 u off, in 1.3 s, so there is time to see it.
- More enemies in place of the gate: the walk back makes the same room a different fight.
