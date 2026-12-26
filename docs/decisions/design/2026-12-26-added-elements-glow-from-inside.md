---
status: accepted
date: 2026-12-26
topic: Visuals and deaths
---
# Added elements break out of weapons and held shields, and light a glyph's frame

**Context.** Most added elements didn't show: a glyph and a held shield drew only their leading element, and a weapon one added element, as a new surface over its head. The user asked how weapons, shields and glyphs should look with more than one (2026-12-26).

**Decision.** The leading element sets the shape. The user picked "C: glows from inside" from paintings of three directions, then turned down its first build on weapons and shields: "Just the stripes on the surface is too subtle. And the arcane stamp looks terrible"; "Glyph looks ok in picture". So:

- On a **weapon or held shield** each added element takes a stretch of the thing over and breaks out of it. Fire chars the stone and melts it, with flames off its edges; Cold freezes it over and mist sinks from it; Ice turns it clear; Water runs over it and off its underside; Steam rises from it; Lightning darkens it and bolts jump over it; Arcane turns it to violet crystal with violet light burning round it. Several elements share it, a stretch each.
- What comes off the surface is thin in front of the thing and full round its edges, so its shape stays clear.
- On **healing hands** and the **whip's** lash, which have no solid part, the elements burn on the palms and along the lash; the end of the lash by the hand stays lightning.
- A **glyph's** figure stays the leading element's. The frame round it (or a line glyph's rails) is shared among the added ones, and each lets its own effect rise from its part.

The user approved this second build: "Looks more or less correct, we can ship it" (2026-12-26).

**Why.** Every element can be told apart from the game's height, which thin glowing cracks and a small rune could not do.

**Turned down:** thin glowing cracks with a round Arcane seal (the first build, above); the whole surface becoming the added element, with nothing left of the lead's; streams of each element circling the thing (lively, but busy with four wizards).

**What it costs.** One draw for all the gas and one for the bolts, only while somebody carries an added element; the gas is marched per pixel, so its cost grows with how much of the screen the things cover. The bench is `game/bench/four-glows.json` (four wizards with weapons and shields that carry two or three elements). On the laptop, three runs each: median 24.1 ms a frame against 23.4 before it. Earth on a leaf has no gas of its own and shows least.

**Not covered:** a shield wall still shows two added elements at most.
