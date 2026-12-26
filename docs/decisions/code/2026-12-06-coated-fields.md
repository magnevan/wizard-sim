---
status: accepted
date: 2026-12-06
topic: 3D view
---
# Coated fields: the coat is a layer in the glass pane's shader

**Context.** Shield's step 1: a wizard's coated force field (`WALL.curtain` with an owner: Shield plus Fire, Cold, Water, Lightning, Life or Arcane) drew as a flat tinted stand-in. Round `shield-3` asks the user how a coat should show, with two Codex sheets; the draft builds sheet A (the coat lives on the glass, the pane's crest, edges and seam always showing), my recommendation, while the user decides ([thread](../../threads/spell-effects-3d.md)).

**Decision.**
- `force-field.ts` draws a wizard's curtains with the same pane, seam, hits, passes and breaks as a barrier (`ForceFields.draws`); the stand-ins skip them. A place's curtain (the battery gate's fire, owner `TERRAIN`) stays a stand-in: it isn't a force field.
- The coat is a layer in the pane's fragment shader (`COATS`), composited over the glass body and under the inked crest, edges and seam, so the field always reads as Shield's. One function per look; each takes a strength `k`.
- Which coat: `coatOf` reads the wall's rune counts (`walls.els`). Fire and Water together are Steam (the sim keeps both counts; there is no Steam element). Cold and Ice count as one. The look with the most runes leads, its strength rising with each rune; the next look is the lesser coat, at a strength from its share of the runes, drawn with the same function, so it is the same parts sparser (sheet A's panel 8). A third coat isn't drawn yet.
- The lesser coat is laid over the lead, not under it: under an opaque look like Fire it vanished.
- Every coat carries its own dark or saturated layer, because colour at half alpha over the pale paving comes out as the paving: Fire a deep red outline, Lightning a dark violet halo round each bolt, Cold a steel-blue film, Water a deep teal film whose rivulets hide what's behind rather than add light, Steam grey in its rolls, Life a green film.
- Fire reuses the Burning sheath's recipe (`fire-body.ts`, since removed): Fire's painted `flow` sheet (`fire-sheets.ts`) panning up the glass, bent by noise, eroded by a threshold that rises with height so it breaks into tongues, toon heat bands in HDR. The pane gains `uFlow`.

**Rejected.** Flames, frost and vapour from noise alone: the first draft's flames read as pink blotches and its vapour as nothing on the sand. Particles or separate meshes per coat for the draft: a shader layer follows the pane's flex, rise and break for free; particles can come later where a coat needs depth (Steam rolling off the crest, Life's leaves).
