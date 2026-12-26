---
status: accepted
date: 2026-12-22
topic: Sound
---
# An archer's arrow lands with a thunk, not a pew

**Decision.** An enemy archer's arrow that strikes someone plays a padded thunk with a small wooden tick, one of two at random. One that ends on the ground, a wall or a guard plays a hard clack and a short rattle of the shaft, quieter. It no longer hums as it flies. The volleys in the `#flame` test room use the same thunk.

**Why.** Magne, while playing: "enemy archer hits are weird (slow moving bubbles) and have a very ugly sound" (issue #582). The shot carries Arcane's look, so it landed with Arcane's impact twice over, on top of a punch. Astra made the new sounds by ear and Magne chose "Use all of them".

**Trade-off.** The ear no longer hears a punch when an arrow hits, so an arrow and a blow are told apart by sound alone.

**Open.** By Astra's own ear the wall hit suggests packed ground more than stone.

**How.** `composeArrow` in `game/packages/client/src/audio/recipes.ts`; `byArrow` and `watchMissiles` in `director.ts` tell an arrow by its missile type.

**2026-12-26, more takes.** Arrows are shot by the dozen on the generated roads, and all of them landed on three recordings. There are six now for a body, four for stone and timber, and five of their own for an arrow that flies out its range and comes down in grass, earth, leaves, snow or a puddle's bottom, which used to sound like a wall. Made by Astra, let in before the user had heard them ([record](2026-12-26-the-road-has-sounds.md)).
