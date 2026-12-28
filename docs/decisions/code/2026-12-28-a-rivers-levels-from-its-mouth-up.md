---
status: accepted
date: 2026-12-28
topic: Content pipeline
---
# A river's levels are laid along its line, from its mouth up

**Context.** The land maker cut the ground into shelves of 1.5 m from the terrain's height, corner by corner. Roads, bridges and level lakes then moved the ground near them, and a river crossing all of that went up as well as down: on 32 ids nearly every land had places where the water stepped uphill, up to 19 on one.

**Decision.** `tools/wilds/region-scene.mjs` sets the water's height along each stream's own line, before shelves are smoothed:

- A bridge holds the water at its deck's level for `CALM` u to either side. A lake and the sea are level all over: all of one body is flattened first, at its bridge's height if it has one.
- Between those the level follows the ground but never falls going upstream. Where two held heights contradict each other the land is thrown away ("a river would run uphill"), which costs about 5 s.
- Steps nearer than `APART` u along the river become one fall of at most `TALL` shelves. Only a bridge and a lake held at heights further apart, close to each other, make a higher one.
- The ground beside the water goes with it and eases back to its own height within `EASE` u, but not on a road's verge or in a place something stands on.
- The finished shelves are checked again along the same lines ("a river runs uphill"), since ramps are laid later.

**The falls' drawing** (`game/packages/client/src/world/kit-fall.ts`) works on lands already dealt: the lip is bent past the dealt edge by a noise that depends only on the place, so it is the same on every screen, and `fallStones` puts the rocks with the same rock material and batch as the shores' loose stones, so they add no draw call of their own. Only falls of country rivers change; the opening's are as they were.

**The harbor's waves** (`view3d/storm-wave.ts`). The foam's pattern used to be read at a place that moved with the water's front, so when the front ran back the whole pattern went with it and bunched up like cloth. Going out, the pattern now stays almost where it lies and is thinned. The rule for who gets wet is as it was; foam can still be seen for about 2 s on stone that the rule already calls dry.

**Alternative.** One slope of water over several steps, drawn only: the sim's shores and the drawn edge would no longer agree, and a river that climbs would still climb.
