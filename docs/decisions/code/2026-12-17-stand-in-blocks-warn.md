---
status: accepted
date: 2026-12-17
topic: Content pipeline
---
# Stand-in blocks and flat stone floors are compile warnings; the campus at A-09 is two academy ranges

**Context.** The district's greybox draws buildings it doesn't have yet as raised terraces of roofing that nobody walks on (`greybox.py` TERRACES: `t-campus`, `t-pylon`, `t-battery-wall`, `t-wheel-house`, `t-quay-sheds`; the infirmary has two more). In the game these read as white boxes with a flat grey top. The map lead found one at A-09, sim (109, 5), and another south of the drill yard's rim, sim (-165, -15); both are `t-campus` blocks from `greybox.py` FRONTS. Stone ground in a material that `tess_layout.py` doesn't lay (`paving`, `plaza`, `plinth`) is drawn as one flat colour (`kit-render.ts` FLOOR), so it reads as a stand-in too.

**Decision.** `compile.py` gives a `stand-in` warning in two cases:
- each separate block of a terrace that has the `roof` material and is not walked on. The warning names the terrace, gives the block's middle and area, and says to place the building and paint the ground under it.
- each walked terrace whose material is in FLAT_STONE. The warning names the laid stones to use instead, LAID_STONE, which a test keeps equal to `tess_layout.py` LAID.

The map editor shows both with its other findings. On the opening today that's 17 blocks (7 academy blocks, 6 pylons, 2 battery wall blocks, the wheel house, the quay sheds) and one flat floor: the court's sunk plaza (`court.t-dais-at-2-m`).

The A-09 blocks are now two buildings. In `greybox.py` CAMPUS, each rect is painted as the halls' ground (`k`, lawn under the walls), and `campus_buildings()` stands a `range-academy` on it. Its front faces the nearest road cell, and its length is the rect's length along that front. The range nearer the road gets 2 storeys and the one behind gets 3, because the camera looks north over the near one. Between them is a 6 u yard of the start court's flags (`t-campus-yard`). In front, down to the road, is an apron of setts (`t-campus-apron`). Lawn runs round both. Each floor is painted before the halls' ground, so it runs a little under the walls. The cistern's basin keeps its own `basin` material ([code/2026-12-17-dry-basin](2026-12-17-dry-basin.md)).

A range's `length` is in metres (`building_range.py` range_of divides it by the file's cell). `campus_buildings()` first passed corners, so a 12 u rect asked for 6 m. `range-academy` can't stand shorter than its two pavilions plus 30% of its middle (9.8 m), so each range was clamped to two pavilions with almost no range between them. Seen from behind, that was the slot between two roofs. The pale slab in it was the cistern basin's edge steps (`t-basin`, 0.9 m down, edge `steps`), cut into a notch where the campus ground stopped at the basin. Now the basin's radius is 24 u instead of 28, so the rim keeps 3 u or more between its steps and the ranges, and the steps keep the basin's round line. Two ways of keeping the round basin failed `kit-steps.test.ts` (a tread folded): painting the campus over the basin's edge, and widening the rim round each range with rects. The ranges are now 24 u (14.4 m) long. `compile.py` warns (`building-range`) when a placement asks for a length shorter than its building can stand.

**Lawn slivers.** The apron stopped one cell short of the road east of the front range, leaving a 2 u strip of lawn lying in the paving. `greybox.py` now runs `road_fillet.py` `pave_slivers` after the campus is painted: any lawn cell with a paved floor on both sides (east and west, or north and south) takes the paving that holds it, the apron before the road. On the district sheet that paves the strip at A-09 and 13 other single cells along the start court, the yard, the cistern rim and the harbor road (`test_road_fillet.py`).

**Why.** A stand-in is something not built yet. A warning lists every one in every compile, so none is taken for finished work and none has to be found by eye in a still. Replacing them all at once would cost load time (below), so the list is how to work through them.

**Scene cost.** Each range is one group marked noBatch, merged by material (`place.ts` mergeBuilding). Counted headless with stand-in materials, that is 3 to 4 meshes and 6 to 7 scene nodes a range, so 2 ranges add about 7 meshes and 14 nodes. The three roof blocks they replace were floor terrace geometry in the batched kit meshes. The new floors are laid stones (flags and setts) in the stone layouts already drawn.

**Frame-cost budgets** (`game/scripts/frame-cost.budget.json`, SwiftShader counts, buildings category only; every other count and every spot's total is unchanged): district buildings walked and updated 50 to 80 a spot (measured 54); infirmary bend buildings 72,000 to 142,260 triangles (measured 118,550) and 30 to 40 calls; opening buildings walked and updated 260 to 290; road 107,570 to 139,550 triangles (measured 116,290) and 30 to 40 calls; main gate 227,730 to 257,980 triangles and 60 to 70 calls.

**Load cost.** A building is meshed when the room loads, and identical placements share one mesh (`view3d/kit-buildings.ts`, keyed on the building, its range and its footings). Measured headless, a `range-academy` 6 cells long costs about 320 ms and 28k triangles at 3 storeys, and about 210 ms and 23k at 2. At A-09's 14.4 m it is about 420 to 990 ms and 29k to 37k triangles a range (headless, noisy). Most of that is the pavilions' windows (about 3,000 faces each), turned into triangles by `mesh.ts` `geometry()`. Profiling found no single slow spot there. Rewriting the string edge keys and the spread pushes gave no measurable gain, so the code was left as it was. The fix for the class is to build building meshes at content-build time (issue 219).

**Rejected.**
- Three ranges, one in front and two behind. The back two nearly touched the front one, leaving a slot between pavilions where a wizard stood between two roofs.
- One merged range. It loses the 2-storey front.
- Warning only in the map editor. The editor isn't open for every compile, and CI reads the compile's warnings.
