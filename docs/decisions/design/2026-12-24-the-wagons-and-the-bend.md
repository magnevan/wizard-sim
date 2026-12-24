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
- **The bend.** Nobody is there until the quarry's hammer has stopped, so everybody has Earth. A brute stands under the burst end of a trough, soaked by the water on the floor as anybody would be. He is a smaller one, at 55% of a full brute's health and more with each wizard after the first: one rune of Cold holds him, the first blow of Earth on him frozen takes a third of his health, and the third such blow finishes him. Two archers stand up the ramp behind him, one more for each wizard after the first. Nothing says what to do. As you come up the cut the view leans north, so you see him whole, dripping, before he sees you. If everybody goes down, the party is up again at the foot of the cut and the fight starts over; if the quarry's own fight is still on and starts over, so does this one.
- **The lamps.** Once the bend is won, the west road's five lamps flare violet and go out one at a time, each about 15 u ahead of whoever walks there. The academy's other street lamps go with the last one. (A violet light over the west gate's stair, there at first, misled a new player; [cracks and three goblins](2026-12-24-the-runners.md) show the way on instead.) The road now runs on into [the court](2026-12-24-the-ring-off-its-track.md). The lamps can come on again one by one from the court outward (`relightWestRoad`), for the opening's end.

**Measured** with scripted wizards.

| | One | Two | Four |
|---|---|---|---|
| From the first heave to being hit, standing still in the wagon's way | 2.9 s | 2.9 s | 2.9 s |
| The brute, by Cold and then Earth | 6.5 to 8 s | 7.1 s | 7 to 7.5 s |
| The brute, by Fire and Lightning, never frozen | 13.5 s | 11.5 to 13 s | 10.6 s |
| The whole bend, freezing him | 14 to 28 s | 13 to 18 s | 15 to 27 s |
| The whole bend, never freezing him | 23 to 25 s | 19 to 23 s | 17 to 20 s |

Eight seeds each. In one of eight, two or four wizards all go down and start the bend over, and it takes 43 to 55 s. With blows alone one wizard needs 101 s with many falls, and two or four don't get there in two minutes.

**Changed the same day.** He was at 45% of a brute's health with a quarter of that gone, because a freeze was too short for more, and two breaks finished him. Once [freezes on enemies lasted twice as long](2026-12-24-freezes-last-twice-as-long.md) the trick was over before anybody had enjoyed it, and a wizard who missed it was hardly slower. Now it takes three breaks, and the trick takes him down in about half the time. At a full brute's health the trick took five, and one or two wizards who missed it mostly didn't win within two minutes. At 70 to 80% it took four or five.

**Trade-offs.** The brute has less health than others of his kind, a special case in numbers, not in rules. A wizard who stops where only the wagon's front shows is left alone until they come on: nobody is run over by something they couldn't see being let go.

**Checked by** `game/packages/sim/test/wagons.test.ts` and `bend.test.ts`. Play it from `?at=quarry` and `?at=bend`; stills with `game/scripts/haul-shots.mjs`.

**Open.** No sound yet: the user hears every new one first. What is needed is in issue #765.

**Record.** [The opening thread](../../threads/opening.md), [the district](../../campaign/01-opening/district.md).
