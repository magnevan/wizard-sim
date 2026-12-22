---
status: accepted
date: 2026-12-21
topic: Content pipeline
---
# A bridge floored in grass is a compile warning

**Context.** The gorge bridge west of the battery was painted as part of the ward line's field, a meadow terrace, so its deck grew lawn, flowers and bare earth (walk pin p17, #415). Nothing said so: to the compile it was a walkable level like any other.

**Decision.**
- `compile.py` warns (`grass-bridge`) when a level crossing water between railed, parallel faces is floored in one of `LAWN_MATS`. The arch pass already tells a crossing from two banks or a pier, so the check sits there and needs no test of its own.
- The gorge bridge is its own terrace (`t-gorge-bridge` in `tools/opening-paper-map/greybox.py`) in the roads' `weathered` stone, and the paving runs a few units on to the field, so the stone ends on land.
- A coping under a railing stops at the railing's middle (`kit-render.ts` copeIn), on bridges and on walls with blind arches. It reached past the railing's inner face and showed as a pale line along the floor on the north side.

**Why a warning.** A turf bridge can be meant, as a landmark in a lawn can (`off-path`), and a warning shows in the map editor's findings all the same.

**Limits.** The arch pass doesn't see a crossing with open edges, a curved one or one wider than 12 u, so neither does the check.
