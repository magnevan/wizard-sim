---
status: accepted
date: 2026-12-24
topic: The opening and the battery
---
# Runaway wagons on the haul road, a soaked brute at the bend, and lamps that go out towards the court

**Context.** The user agreed to a map and four pictures of the opening's last two stops ("Yes, build toward these", 2026-12-24). The story puts three small things round [the quarry's](2026-12-24-the-quarry-on-the-haul-road.md) hammer: loaded wagons let go at you on the way up, one more brute on the way out whom you break yourself, and a road that goes dark towards what comes next. No rule in them is new.

**Decision.**

- **Two wagons, one after the other.** Goblins stand behind each. They start once a wizard on the road has the wagon and its pushers in the picture, heave for 1.1 s, and let go. The second goes only when the first has stopped. Each keeps to its own side of the road, so there is always a wizard's width free on both sides.
- **What stops one.** Beating its pushers first, a wall or glass raised in its way (it is thrown aside against the rock), or a stack of cut blocks in the corner at the road's foot, where it lies in sight and out of the way. It runs over goblins too, but not the ones who let it go.
- **A hit** takes 45 of a wizard's 100 health, less with a ward, throws them aside and floors them for 0.9 s. It never kills from full health.
- **The bend.** Nobody is there until the quarry's hammer has stopped, so everybody has Earth. A brute stands under the burst end of a trough, soaked by the water on the floor as anybody would be. He has already been under the hammer, so he starts hurt: that is why one rune of Cold holds him and a blow or two of Earth breaks him. Two archers stand up the ramp behind him, one more for each wizard after the first. Nothing says what to do. As you come up the cut the view leans north, so you see him whole, dripping, before he sees you. If everybody goes down, the party is up again at the foot of the cut and the fight starts over; if the quarry's own fight is still on and starts over, so does this one.
- **The lamps.** Once the bend is won, the west road's five lamps flare violet and go out one at a time, each about 15 u ahead of whoever walks there. The academy's other street lamps go with the last one. (A violet light over the west gate's stair, there at first, misled a new player; [cracks and three goblins](2026-12-24-the-runners.md) show the way on instead.) The road now runs on into [the court](2026-12-24-the-ring-off-its-track.md). The lamps can come on again one by one from the court outward (`relightWestRoad`), for the opening's end.

**Measured** with scripted wizards.

| | One | Two | Four |
|---|---|---|---|
| From the first heave to being hit, standing still in the wagon's way | 2.9 s | 2.9 s | 2.9 s |
| The brute, by Cold and then Earth | 4.4 s | 4.1 s | 8 s |
| The whole bend | 19 to 20 s | 14 to 15 s | 17 to 20 s |

One wizard who never freezes him, with Fire and Lightning, has the brute down in 6 to 7.3 s, but is worn out by then: the whole bend takes 16 to 34 s, and they go down once or twice and get up again. With blows alone the brute takes 81 s and the bend 85 s, with many falls: slow, but it gets there.

**Trade-offs.** A brute with a full brute's health did not freeze for long enough on one rune each, so the hurt one is a special case in numbers, not in rules. A wizard who stops where only the wagon's front shows is left alone until they come on: nobody is run over by something they couldn't see being let go.

**Checked by** `game/packages/sim/test/wagons.test.ts` and `bend.test.ts`. Play it from `?at=quarry` and `?at=bend`; stills with `game/scripts/haul-shots.mjs`.

**Open.** No sound yet: the user hears every new one first. What is needed is in issue #765.

**Record.** [The opening thread](../../threads/opening.md), [the district](../../campaign/01-opening/district.md).
