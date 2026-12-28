---
status: accepted
date: 2026-12-27
topic: 3D view
---
# Stone country bridges: field-stone paving and a painted wall of arches

**Decision.** In the green country every second bridge on a road is of stone, the longest first (`tools/wilds/region-scene.mjs`). The others, all bridges on tracks and on the roads that lead out of the land, and all in the pass and the chalk hills stay [planks with log rails](2026-12-27-where-the-way-ends.md). A stone bridge's floor is named `t-stone-bridge-*`, and the client goes by that name alone, so Survive's river crossing with its own bridge is left as it was. It is paved with field stones (`textures/country-paving.png`), and along the water it has a wall of arches, one flat picture of an arch repeated (`textures/bridge-side.png`, `world/kit-bridge.ts`). Astra painted both, after its own repaint of the game's picture of such a bridge.

- **The floor's material is `paving`, not `cobble`.** Cobble gets its stones laid one by one, and these covered the painted paving.
- **The arch is painted, not cut.** The camera never turns and looks down steeply, so the opening shows as a dark curve a hand high. Its picture holds the dark and the water's colour under it. A real opening would need water and a vault under the deck.
- **The wall leans out at its foot** (`ARCH.foot`), over water nobody walks on. Upright, it was a thin strip from the game's camera and lay in its own shade.
- **Whole arches only.** Each straight stretch over one height of water gets the number that comes nearest the picture's shape, and the picture stretches to fit.
- **The paint is greyer than Astra's.** The green country's gold light brought the brown back, and unchanged it came out orange.

- **Under the water runs a strip of the wall's stone,** out from its foot. A bank that meets the bridge aslant left a corner open there, and the sky's navy showed through.
- **The low walls stand on the rails' line,** at the deck's edge, so `land-looks.mjs` checks them as it does the rails.

**Not done.** The painting's wheel ruts across the paving aren't built, and there is no foam where the wall meets the water.
