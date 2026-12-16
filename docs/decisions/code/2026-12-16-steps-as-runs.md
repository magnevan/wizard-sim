---
status: accepted
date: 2026-12-16
topic: 3D view
---
# Steps edges drawn as runs: one smooth flight round a curve

**Context.** The user saw stairs "look broken when they go around curves". Terrace edges of kind `steps` (`edge.steps.*`, `sweep.steps`) were drawn one section at a time: each straight piece a box of treads laid end to end with no joint. Outward bends opened wedge gaps showing dirt, inward bends overlapped and poked through, tread lines didn't meet across a joint, and short chamfer pieces jogged in and out (the yard's south plaza, sim (-170, -41), was the worst).

**Decision.** `lab/kit-steps.ts` draws them the way `kit-masonry.ts` draws plain walls. The sections of one drop are joined into runs (`wallRuns`). Each run's traced line is first smoothed: walked at 0.2 m, then a moving mean over at least 1 m, wider for deep flights so the furthest tread on the inside of a bend keeps a radius. Next it is moved out wherever it runs in behind the traced edge or behind a corner of its upper floor's outline (that outline need not follow the edge), and smoothed again; this is done twice. The building system's own `sweep` (`building/trim.ts`, now exported) then sweeps one stair profile along it with mitred joints, so treads, risers and nosings run on unbroken. Each open end gets a cheek: a block whose top follows the nosings' line and stands 3 cm above it. An end shared with another run (two drops meeting end to end, as at the court) has no cheek. Both lines are drawn onto the shared point, and each run butts the other with the profile's own end face.

The top of the profile is a strip of dressed stone 1 cm proud of the upper floor. It reaches at least 0.4 m back, and at each point as far as the traced edge plus 0.12 m: measured along that point's mitre, and past any corner of the edge between two points. So it covers the whole band between the traced edge and the smooth line, which can be nearly 1 m wide at inward bends of a deep flight, and the bare earth the floor's paving leaves along its outline. No slot opens there for a body to dip into. Everything is in the walls' dressed stone without the run-measured foot (`plainStone('tread')`), tinted by the upper floor's paving family (`PAVE_TINT`: the start court's rose `cobble`; other families keep the sandstone), so steps read as part of the paving they lead down from. The stone is laid by the faces' own coordinates: along the run, with each face of the profile one course, so the joints of a tread and its riser are staggered.

Where the steps can be walked is unchanged: `room.py` still reads the compiled sections, and this is drawing only. Each run is drawn as meshes of about 4 m, each marked `walk` (`userData.walk`), so the view stands bodies on them and never fades them as occluders. A ground-height test raycasts only the piece under it. The sections themselves draw nothing (`piece` returns null).

**Why.** The sweep and the run-joining already exist and are tested, and a profile swept along one line cannot gap or overlap at a joint (the tests check, on every run of the opening and the district, that every tread's pieces share their joints, that none folds, and that the top course covers everything from the traced edge to the first nosing). Smoothing the line, rather than rounding each corner on its own, is what turns a chamfered trace into a curve. Pushing it outward keeps the floor's traced corners from standing out over the first tread, where their sides showed.

**Rejected.**
- Rounding each corner with its own fillet. Chamfers close together left sharp inward corners where a deep flight's treads folded over.
- Keeping the smooth-stone picture (`TEX.tread`). The map lead asked for the building system's stone, which also matches the balustrades and walls the steps meet. The court's pink comes back as a tint on that stone, not as a second texture.
- Clipping the upper floor to the smooth line. The floors belong to the compiler, and the collision outline would then differ from what is drawn.

**Consequences.** No regeneration is needed: the compiled scenes are unchanged. Flights (`flight.*`) are straight by construction and keep their own builder.
