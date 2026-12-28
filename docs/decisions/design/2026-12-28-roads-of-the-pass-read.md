---
status: accepted
date: 2026-12-28
topic: World, map and story
---
# The mountain pass's roads are pale gravel you can follow

**Decision.** Every road on the mountain pass is one unbroken way of pale, fine gravel about a cart and a half wide, with two wheel tracks, a broken strip of straw down its middle and straw hanging in over its edges. Trodden yards and footpaths wear down to the same pale grit. The bare slate between the straw is darker and has less contrast, so an open patch never looks more like a road than the road does, and whole slopes are thick with straw while others are nearly bare.

**Why.** Magne, 2026-12-28, on the new lands: "on the mountain it doesn't look like the roads connect". They did in the map, but they were drawn with the same dark earth as the bare patches beside them, and the straw covered all of a road except its ruts. Asked "Rebuild the mountain pass's roads to look like Astra's painting?", Magne picked "Yes, aim for the painting".

**What it costs.** The road is the lightest ground on the pass after the snow, so the land reads a little tamer than when it was all slate and straw.

**Rejected.** Keeping two faint ruts: wilder, but hard to follow from the game's camera.

**How.** `passWay` in `game/packages/client/src/world/land-look.ts` draws the road from how far its middle is (`lwRoad`), which the ground map holds on the pass in the place of the ridge between the ruts (`buildGround` in `kit-ground.ts`). The gravel is a fourth tile of `land-pass.png`, painted by Astra from a crop of its repaint of a game still.
