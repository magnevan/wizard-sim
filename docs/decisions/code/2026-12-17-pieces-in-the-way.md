---
status: accepted
date: 2026-12-17
topic: Content pipeline
---
# Standing pieces keep out of the ways

**Context.** The court's road lamps (`along: road` in `courtyard-formal`) put a lamp every 14 u on the pavement side of every kerb above a road. The ruin path in the gorge ends on the road across a short kerb, so a lamp stood in the path's mouth at sim (-6,14). Another stood on the paving's rounded corner 1 u from a parapet's end at (-32,29), leaving a pinch a wizard snags in. Planting already kept out of gateways, doors and flight heads and feet (`plant-in-way`), but other standing pieces didn't.

**Decision.** In `compile.py`:
- **Path mouths.** A run of kerb or seam (0.3 m or less) between two paved walkable levels of different materials, or a run of steps along an edge, no longer than `MOUTH_MAX` (5 cells), is a mouth. Its zone is `MOUTH_PAD` round the run.
- **Dress keeps out of the ways.** Every dress rule's spot test (`ok_at`) skips mouths and flights' heads and feet (`WAY_PAD`). A dress piece on the floor is never placed where it would close a way (`narrows`).
- **No pinch.** A road lamp stands against a wall or parapet (within `PINCH`, 0.3 u) or at least `PASS` (1.2 u; a wizard is 0.9 u across) clear of it.
- **Warnings** for anything set by hand or by another rule. `in-way` fires for a standing dress piece, set piece or vignette (over 0.3 m, on the floor) in a mouth, a flight's head or foot, or a door. `narrows-path` fires for one that cuts the walkable ground round it (its level within 0.3 m) into two parts each over `PASS_PART` (4 u²) where a wizard fits. A smaller part is a sliver against a wall, not a way.
- **Exemptions** are only by piece type, in one list, `STANDS`, with a reason each: the court's armillary inlay, the purifier tower and drum, the great hall, the formal planters.

Tested in `tools/kit/test_ways.py`. A piece in a mouth and one closing a path to under 1.2 u both warn, and both mouth tests fail with the mouth rule off.

**Effect on the opening.** Both lamps are gone, and their rows keep their 14 u spacing. Four wall-foot plants that stood at flight feet are gone. A few vine runs at those parapets shifted along them. The opening and court raise no `in-way` or `narrows-path`.

**Why.** The ways are found from the ground itself, so a new map's paths, stairs and plazas get the same clearance with nothing placed by hand. The floor's union is closed over hairline seams before it is eroded, because abutting floor pieces otherwise split a way that isn't there.

**Rejected.** A width test alone: the gorge lamp left over 3 u each side, yet it stood in the path's mouth. A pinch rule for every dress piece: benches face the view from just inside a parapet and stores stand against walls by their own rules, so it dropped 60 pieces that are meant to stand there.
