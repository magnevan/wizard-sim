---
status: accepted
date: 2026-12-16
topic: 3D view
---
# Walls stand on a plinth by rule, drawn in their trim

**Context.** Magne, 2026-12-16, on how floors meet structures: "Otherwise having some base plinth also just helps generally". The opening's buildings all carry a plinth course in their files, but nothing made a new building file have one. The contact film (code/2026-12-16-contact-at-the-foot) darkens the line where a wall meets the ground; a plinth gives it a shape too.

**Decision (solved by rule; a file may opt out, none needs to opt in).**
- *Buildings.* `building/trim.ts coursesOf` gives every volume that stands on the ground (base at most 0.05 m) and has no plinth of its own a default plinth: the `plinth` profile at scale 0.5, so 0.42 m high and 0.08 m out. It is broken at doors, passages and arcade openings, as every course is. A file opts out with `plinth: false` (model.ts `Building.plinth`). A volume's own plinth course (any course from the base at its foot, `isPlinth`) replaces the default, so the opening's buildings, which all have one (0.84 m on the gate lodges and kiosk, about 1 m on the academy buildings), keep theirs unchanged.
- *Stone, in the trim mesh.* Every plinth, default or authored, wears the plinth stone (`surface.ts PLINTH`): a shade darker and rougher than the dressed stone, larger blocks, more moss at the foot. It is not a material of its own. The dressed stone (`trimStone`) carries it as its `alt`, and a face marked `alt` (model.ts `Face.alt`; mesh.ts writes 2 into its 'foot' attribute) reads the alt's colour, relief, rounding, blocks, foot and moss in the same shader. So a plinth adds no mesh and no draw call: a building merges by material (place.ts mergeBuilding), and its plinth is in its trim. A first version gave the plinth its own material: +227 meshes on the opening and +15 to +24 draw calls a station (the lead's review on PR 222: nothing that adds calls merges while main runs at 10 to 20 fps).
- *Masonry.* Retaining walls and parapets (`kit-masonry.ts`) draw their plinth the same way, in their trim mesh. Their plinth starts at the lower floor (0.84 m high, 1.05 m on walls over 3 m): the same height as the gate lodges' and kiosk's. They opt out of the default, which would only lie buried in their footing.
- *Outer line.* The default plinth's face is 0.08 m out from the wall; the authored ones at scale 1 to 1.2 are 0.16 to 0.19 m out. A road border row is laid to that line.

**Cost.** No added meshes, draw calls or materials (measured in the game on the opening against main). The plinth faces were already drawn in a mesh of their own before merging; their triangles are unchanged. The fragment shader of the dressed stone mixes eight numbers by the face's mark. The contact film's foot search got faster on the way (a tiny-triangle fast path, exact corners only for pieces under 3 m across, reused vectors): about 165 ms on the opening, against about 215 ms before.

**Tests.** building-trim.test ("a plinth by rule": present with nothing in the file, 0.3 to 0.45 m high, 0.08 m out; `plinth: false`, an authored plinth and an upper volume get none). building-mesh.test ("a plinth in the trim mesh": a merged building has as many meshes with its plinth as without, and the plinth's faces are in the trim, marked alt). kit-masonry.test ("masonry plinth": its plinth faces from the lower floor, marked alt; no default plinth under it).

**Rejected.**
- *A material of its own for the plinth.* One more mesh for every building and wall run (see above).
- *Base courses round box pieces* (planters, troughs, a topiary's tub: an 8 to 12 cm chamfered skirt, 47 on the opening). Built and measured: as one mesh they add 2 draw calls at every station (it spans the map), and split by batch cell to fold into the walls' trim they added 2 to 6. Subtle at game camera, so left out until a box's base can go in a mesh already drawn.
- *An editor warning for a building without a plinth.* Every ground wall wants one; a rule needs no one to act.
- *Raising the opening's authored plinths to the default.* They were judged in review at their height; only files with none get the default.
