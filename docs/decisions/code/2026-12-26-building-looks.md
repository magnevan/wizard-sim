---
status: accepted
date: 2026-12-26
topic: Content pipeline
---
# Buildings take a look from a file of its own

**Decision.** A building file says what stands where; a *look* (`tools/kit/looks/<name>.json`) says what it is made of. The file or its placement names one (`look: "old-wood"`), and `world/building/dress.ts` lays the pieces by rule: logs, beams, boards or rough stone on the walls, casings and shutters round the openings, shingles, straw or turf on the roof. No look means the academy's stone, drawn as before.

**Why.** What tied every building to the academy was one shared set of materials and stonework written out by hand in each file. A new people would have meant new files for every shape. With looks, shapes and styles multiply: a new shape stands in every look, and a new look dresses every shape.

**Rules that make it hold.**
- **A look dresses only.** It never moves a wall or changes its height, so collision (`compile.py`), footings and the sim don't know looks exist; `compile.py` passes the name through. Roof pitch and overhang are the look's.
- **The academy's stonework is taken off first** (`looks.ts plainFor`), so any existing building can be tried in any look.
- **Colour is on the mesh, not in materials.** Two materials, a neutral wood grain (`tools/kit/grain.py`) and the plain sandstone, draw nearly everything, plus turf and lit panes; they load only for a map that stands a building in a look. Looks write colours as they should be seen; `dress.ts` divides by the picture's own mean. A village in four looks costs the same shaders as one.
- **Chance comes from the names** (building and volume), so a house is the same every time and two placements of one building in one look share a mesh.

**Turned down.**
- Whole houses as Meshy models: Magne asked for buildings in the building system, and a model can't be changed, fade by storey or take another style.
- Writing each house's dressing by hand as volumes and courses: that is what made the academy the only style.
- A material per colour: more draw calls and shaders for every look added.

**Limits.** Straw and turf need four-cornered roofs (turf also lies as a mound on a round house); other roofs get shingles. A look can turn every sloped roof into a nearly level one (the chalk hills'), but not a one-storey house into a tall one: a region may need a shape of its own beside its look. Round windows sit on the wall, uncut. Arched doors are not made yet. Steps to a raised door are only drawn: a wizard walks through them. Large academy shapes in rough stone are heavy (the court's hall: 370,000 triangles); the village shapes are what this is tuned for. The word *look* is used because `style` already names a stonework set within a file.
