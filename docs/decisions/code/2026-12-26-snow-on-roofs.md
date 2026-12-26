---
status: accepted
date: 2026-12-26
topic: Content pipeline
---
# Snow on a look's roofs is a skin that dives under the slates

**Decision.** A [look](2026-12-26-building-looks.md) can have snow on its shingles, stone slabs or turf (`roof.snow`). `building/snowcap.ts` lays it as one skin over each slope of shingles or slabs; on turf `dress.ts` lays it over the turf's own rounded surface (`soft`). Where snow lies, the skin stands above the slates; where none does, it runs down under them. So the snow's edge is simply where the two meet, and no outline has to be cut.

- It goes from the eaves up, in tongues and patches, and always stays along the ridges, and in a narrow line down the hips, where two slopes' skins meet and are rounded over.
- At an eave it hangs over whole, with icicles, or has slid well clear. In between, a strip of it showed under the lowest slates and read as torn cloth.
- It has a material of its own, plain and unpatterned. That is one more draw call in a house that has snow, and none in one that hasn't.

**Not used: the courtyard's snow shader** ([every lit surface whitens on its upper side](2026-12-23-snow-in-every-material.md)). It is tied to the places of the opening, and it only paints: a roof seen from above needs the snow's thickness at its edges to read as snow and not as white slates.

**Two looks, not one with two roofs.** The pass's painting has slabs on some houses and turf on others. A look has one roof, so `mountain-pass-turf` is a second file, and whoever places the houses mixes them. It copies the walls and openings of `mountain-pass`: change both.

**A wall's stones end lower under a steep roof** (`dress.ts`): stones that stand far out of the wall came through the eave of a pointed tower. `chalk-hills` walls end about a centimetre lower for it, under their eaves.

**What it costs.** Every village shape stays inside the 16,000 faces a look may use. Nothing of it blocks a wizard, and no scene has to be compiled again.
