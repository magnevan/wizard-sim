---
status: accepted
date: 2026-12-17
topic: Content pipeline
---
# A roof block standing in for a building is a compile warning; the campus at A-09 is three academy ranges

**Context.** The district's greybox draws buildings it doesn't have yet as raised terraces of roofing that nobody walks on (`greybox.py` TERRACES: `t-campus`, `t-pylon`, `t-battery-wall`, `t-wheel-house`, `t-quay-sheds`; the infirmary has two more). In the game they read as white boxes with a flat grey top. The map lead found one at A-09, sim (109, 5), and then another south of the drill yard's rim, sim (-165, -15). Both are `t-campus` blocks from `greybox.py` FRONTS.

**Decision.** `compile.py` gives a `stand-in` warning for each separate block of a terrace whose material is `roof` and which is not walked on. The warning names the terrace, gives the block's middle and area, and says to place the building and paint the ground under it. The map editor shows it with the other findings. On the opening that's 18 blocks today: 8 academy blocks, 6 pylons, 2 battery wall blocks, the wheel house, and the quay sheds (two blocks).

The three blocks at A-09 are now buildings. `greybox.py` CAMPUS paints each rect as the halls' flat ground (`k`), and `campus_buildings()` stands a `range-academy` on each one. Its front faces the nearest road cell. Its length is the rect's length along that front. The range nearest a road gets 2 storeys and the ones behind get 3, because the camera looks north over the near one.

**Why.** A stand-in block is a building that isn't built yet. A warning lists every one in every compile, so none is mistaken for a finished building, and none has to be found by eye in a still. Replacing them all at once would cost load time (below), so the list is the way to work through them.

**Load cost.** A building is meshed when the room loads, and identical placements share one mesh (`view3d/kit-buildings.ts`, keyed on the building, its range and its footings). Measured headless, a `range-academy` 6 cells long costs about 320 ms and 28k triangles at 3 storeys, and about 210 ms and 23k at 2. Most of that is the pavilions' windows (about 3,000 faces each), turned into triangles by `mesh.ts` `geometry()`. The two back ranges are identical, so A-09 costs about 530 ms. Profiling found no single slow spot in `geometry()`: string edge keys and spread pushes rewritten gave no measurable gain, so they were left as they were. The real fix for the class is to build building meshes at content-build time rather than at load. That is its own piece of work.

**Rejected.**
- Merging the three rects into one range. It saves one mesh, but it loses the 2-storey front and turns three buildings on a slope into one long wall.
- Keeping placeholders and only warning in the map editor. The editor isn't open for every compile, and CI reads the compile's warnings.
