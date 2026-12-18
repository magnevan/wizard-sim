---
status: accepted
date: 2026-12-18
topic: Content pipeline
---
# Placement slips on the route: rails kept clear, lamps and towers by paving, warm paving, textured slate

**Context.** The route re-film of 2026-12-18 (`/mnt/project-files/walk-2026-12-18/gaps.md`, gaps 5, 7, 8 and 10) found
props placed where a real builder wouldn't put them: vines heaped on the cornice in front of the court canal's
balustrade so they read as shrubs growing through it (A-06); a coast-road bench on the gorge bridge's deck, set against
its rail in the walkers' path (A-10); the infirmary road's four lamps standing 2 u out on the lawn with dirt at their
feet (B-02); the gorge bridge's bell tower, an open arch on four piers, alone on the lawn with no path to it (A-11). The
coast road's flags and the court's ruin path read grey-blue and green-grey beside the warm sandstone (A-06, A-12, A-14),
and roofs near the camera read as flat fields of saturated blue (S-00, S-02, A-03). The map lead asked for each fix
by rule, with a check that fails compile where one fits.

**Decision.**
- **Vines over a balustrade** (`compile.py` vines get `rail: 1` on a parapet section; `kit-render.ts` vinePiece and
  hangVines): the cascade grows with no crown (`foliage.ts` cascade, `crown: 0`) and no root clump, and is not lifted
  onto the top: its strands hang from under the rail's foot, as the A-06 repaint has them.
- **`rail-crowded`, a compile error**: a grown shrub (not a tree or a low drift) whose leaves' reach, or a seat whose
  footprint, comes within `RAIL_U` (0.6 u, the balustrade's own stone) of a parapet's line on its own level (within
  0.35 m); and a seat within `BRIDGE_SEAT_U` (2.5 u) of a bridge's rail (`v: 'bridge'`). Lamps, piers, towers and pier
  caps may stand at a rail (a gateway, a newel's lamp), so they are left out.
- **`along: view` benches** skip parapet sections in line with a bridge face (`bridge_rails`: the deck runs on over
  the drop past its arch, `BRIDGE_RUN` 24 u), and drop a bench that would crowd the other rail in a corner or come
  within `BRIDGE_SEAT_U` of a bridge's rail round one; a `scatter` drops a shrub that would crowd a rail. So no rule
  makes a `rail-crowded` error itself. Curved balustrades (`sweep.parapet`) count as rails too.
- **`off-path`**: a street lamp (`LAMPS`) more than `LAMP_VERGE` (1.5 u) from any laid paving is an error; a set piece
  that lays paving to its base (`paving: edge`) with none within 1.5 u of its footprint is a warning, because a landmark
  may stand in a meadow on purpose (the court's armillary, which the court thread owns). Fixed by standing the
  infirmary road's lamps and the two at walk A's cistern junction on the road's paving, about 1.2 u in from its edge
  (on the verge they stood in a dirt patch, B-02 round 2), and painting a forecourt of the road's paving round the
  bridge tower's foot from the road (`greybox.py`), so walk A passes through its arch on paving.
- **Warm paving**: `coast` and `ruin` take warm buff palettes (the walls' stone family; the ruin's green now comes from
  its moss alone). `test_warm_palettes.py` holds every laid style warm: mean red over blue by at least 0.2 of its
  brightness and over green by 6. The drill yard's `setts` (warm and cool,
  [code/2026-12-17-battery-setts](2026-12-17-battery-setts.md)) and the battery's mauve-tan `sandsetts`
  ([code/2026-12-18-warm-stone-shade](2026-12-18-warm-stone-shade.md)) are deliberate mixes and are left out.
- **Roof slate** (`building/place.ts` roofSlate): a greyer tint, the slates' relief and normal turned up and the broad
  tone patches stronger, so a roof near the camera reads as laid slate. One material for every building's roof.
- **The north road's lodge** (`greybox.py` HALLS, hall-2, south of the road to the yard) stands 6 u further back from
  the road, its bed in front, so its ridge sits at the frame's foot at S-02 and A-02 instead of beside the walkers.
  The rule stays tall north of a walk, low and set back on the camera side.

**Rejected.**
- Leaving vines off balustraded parapets altogether: the repaints keep them there, hanging below the rail.
- Making every seat by a rail an error for legroom: the coast benches face the road with their backs to the rail, which
  is how a bench by a balustrade stands; only one in the rail's stone, or on a bridge, is wrong.
- Lowering the start cloister's south range and its cloister walk (S-00): both are already low (5.6 and 3.8 m) and
  close the teaching court on the camera side; the walk's lean-to roof is what fills that frame's corner, and with the
  slate textured it reads as roof, not a flat slab. A shaded roof still goes saturated blue under the grade's shade
  tint (A-03's garth walk); that is gap 1, the shade tint, in its own task.
- A tower check as an error: it would block the court's armillary, a design the court thread is still choosing.
