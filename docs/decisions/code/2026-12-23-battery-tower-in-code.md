---
status: accepted
date: 2026-12-23
topic: 3D view
---
# The battery's tower is built in code, in the walls' own stone

**Context.** Magne, walking past the domed tower on the court's west side (#704): "the large building on the left looks weird, blurry textures, weird shadows". It was a Meshy model cut down to 9,600 triangles with one 2048 px picture stretched over a tower 12 u across and 20 u tall. Its walls and pilasters were warped, its mouldings torn open, its stone smeared next to the sharp walls around it, and shadows were painted into the picture. The packed art of the public build (PR 697) made no difference: the source art looks the same.

**Decision.**
- `world/battery-tower.ts` builds it, to the same picture (`meshy/kit-src/court/setpiece-battery-tower.png`): the drum, plinth, cornice and windows with the building system (`volumeGroup`), the battlements and round windows as cut stone, the dome, spire and pipes as turned and bent metal. It wears the walls' stone (`masonMats`, `plainStone`), the buildings' gilt and glazing, and the pipes' star. Its footprint, height and the hook on its east side are the old model's, so the map and the goblin with the lantern are untouched.
- Leaf shade ends 6 to 7.5 m up a building's stone (`CL_FOOT` in `kit-ground.ts`). The pattern is thrown along the sun with no idea of height, so the tower's head, taller than any tree near it, was blotched with leaves. This holds for every building.
- `meshy/kit/battery-tower.glb` (4.9 MB) is gone. The lantern `tools/kit/tower_lantern.py` cut from it stays.

**Rejected.** A new Meshy model with more triangles: one picture still has to cover the whole tower, so it stays blurrier than the tiled stone beside it. Sharpening the old picture: the shape was broken too.
