---
status: accepted
date: 2026-12-15
topic: 3D view
---
# Styles of old paving are floor materials of their own, laid and painted as weathered is

**Context.** The user wants several versions of the stone path look so places can differ in vibe (a formal court, a worn coast road, a military battery). The weathered paving is two halves: `tools/kit/tess_layout.py` lays it stone by stone (sizes, rows, palette from `tess_proof.LAY`, missing stones from `WEAR`), and the floor shader's weathered half (`kit-stones.ts`) chips, stains, mosses and frays it into the meadow with fixed constants.

**Decision.** Each style is a `mat` (`flags`, `coast`, `setts`, `ruin`, `cobbles`) defined once in `tools/kit/stone_styles.py`: its laying (`lay`, plus an optional per-style corner `round`), its wear and a `look` of twelve numbers written into the layout file beside its palette. The shader's weathered half reads `look` as three vec4 uniforms: moss, dust, stains, chipping, grass-over, mortar joints, tone drift, odd repair stones, soil drifts burying the paving (a field over the ground, not per stone, so a drift crosses stones and joints alike), cracks and tilt. `weathered`'s own look adds none of the new effects, so it paints exactly as before. Weeds (look: weeds) are the lawn's margin-grass fans (`kit-ground.ts marginGrass`), rooted at worn stones' corners and in missing stones' holes (`kit-stones.ts jointWeeds`). The client's half (`lab/stone-styles.ts`, no imports so the build's `kit-art-for.ts` can read it) names each style's stone sheet and the tile drawn in its gaps, and `kit-render.ts` makes the style's floor material from that tile. Test patch: `kit3d.html?layout=patch-stones`.

**Why.** A material per style means a scene picks a look per terrace with no new scene format, and the layout file only grows by the style's stones (a style with bigger stones is lighter). Putting the knobs in the layout's `mats` keeps one home (the Python table) for everything but the sheet and gap tile.

**Rejected.** A per-terrace style field on `weathered`: a new scene field through the compiler, the editor and composing, for what a material name already says. New painted stone sheets per style: the two existing sheets (`sett`, `weathered`) carry the grain well once tinted; a sheet per style can come later if one reads wrong.

**Consequences.** `stone_styles.py` is part of the layout code's fingerprint, so changing a style re-lays every scene on its next compile. The material index is packed in 5 bits in the stone table (`kit-stones.ts`), so at most 32 laid materials.
