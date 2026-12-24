---
status: accepted
date: 2026-12-24
topic: 3D view
---
# Worked stone is a rule of the ground at a cliff's foot

**Context.** The quarry on the haul road was drawn with the cliff kit's red rock and the plain rock floor, so it read as a canyon. The picture the user agreed to has pale sandstone in big straight steps, with saw and wedge marks and a trodden floor.

**Decision.** A terrace marked `worked` is a quarry's ground, and `compile.py` marks every open edge that drops on to it 0.4 m or more as cut (`cliff.face` `cut`). The renderer builds those faces in code (`world/kit-cut.ts`) and paints them in one material.
- **How high.** All of the drop where the ground on top is worked too, else 65 % of the drop to the highest worked ground at its foot, one height along the whole edge, with the cliff kit's natural rock above: the line where the work stopped. With a height for each foot, the rock over the lower cut came through the back of the higher one at the corners.
- **The shape.** Straight runs in courses of blocks 2.6 to 5.4 u long, standing about 0.1 to 0.45 u out from the line; a wizard's middle comes no nearer than 0.7. The grid cuts each corner by a short diagonal. It stays a chamfer where people walk, because a wizard can stand right where the square corner would be, and is made square where nobody does (the benches' foot). The two blocks at a corner stand equally far out and are cut to one mitre. A face that ends on a corner goes on 1 u round it, so the pale stone stops square against the red.
- **Levels by tone.** In golden light one sand colour for floor, wall and top hid the 3 m drops. The walls are a step darker and redder than the floor, the tops paler and cooler, laid out in the beds of the blocks taken off them, and the top course stands 0.04 u proud, so every bench ends in a light rim. Check it on a still in grey tones.
- **Steps.** Where nobody walks at the foot (the benches), blocks not yet taken out stand before the face.
- **The ground.** The mats `quarry` (dust, chips banked at the walls' feet) and `quarry-bench` (clean cut stone) are painted in `kit-ground.ts`. A `rut` in the scene is a wagon's way; its two ruts share the ground map's fourth channel with the fight grounds, since a cell is only ever one of the two.
- **One light.** The quarry's dust is lit as if level on its ramps too. Lit by their slope, the ramps showed a straight line wherever the wagons' way began to climb.

What can be walked on doesn't change: the faces are drawn where the edges already were.

**Rejected.**
- *A row of the Meshy worked face* (`setpiece.quarry-face`): one step tall, 21.75 u a piece, with a back and an underside that mustn't show. It fits neither the benches' corners nor their heights, and its orange stone stands apart from the rest.
- *`sandstone-plain` as the tile*: it drew black here. It is 1254 px wide, which isn't a multiple of 4, probably the cause; `dressed-stone` has the same grain.
