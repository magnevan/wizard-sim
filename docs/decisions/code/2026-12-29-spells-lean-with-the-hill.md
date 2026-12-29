---
status: accepted
date: 2026-12-29
topic: 3D view
---
# A spell's effect is worked out over level ground and its picture leant along the hill

**Decision.** The sim is flat, so what a spell hits never minded a slope, but most effects were drawn level round one height: uphill they sank into the ground, downhill they floated. Now their shaders still work over level ground, and what they draw is sheared up and down by the slope they lie on (`view3d/fx/lean.ts`). `leanShaders` redefines `viewMatrix`, `modelViewMatrix` and `cameraPosition` in a material's own shaders, so particles, strips and ray-marched gas all follow with one uniform and no change to their code. The camera of the fluid's air is sheared in the same way (`leaned`).

**Which slope.** What runs along a line (a beam, a spray, a rock's tail) takes the rise along that line over its reach; what is thrown out round a spot takes the slope there out to its radius (`OnHill`). A step of more than 0.6 u in half a u is a ledge, not a slope, and the count stops there. A stair or a ramp counts as a slope. A beam eases to a new slope over about a tenth of a second.

**What doesn't lean.** Decals, ground strips and ring walls read the ground's height point by point, and are marked with `lies`. Lit stone (shards, chips, paving tiles) isn't drawn by these shaders: each piece asks for the height where it lands or lies, but the paving tiles an earthquake lifts tip by one slope for them all, since asking the ground under each would cost its height five times over. Lights are lifted by `leanAt`.

**Its limit.** One lean is one flat slope. On a crest or in a hollow a wide effect lies along the mean of its two sides, so its rim can stand a little over the ground or under it.

**How to see it.** `npm run fx-hills` draws spells on level ground and on made slopes, side by side; `&hill=` in the effects lab does it for one.

**Rejected.** Reading the ground's height in every particle's shader: it needs the land as a texture and a change to each effect, and gas marched through a box can't be bent so. Rotating the effect instead of shearing it: what stands upright, like flames and splashes, would lean out from the hill, and the reach over the ground would shrink.
