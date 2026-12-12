---
status: accepted
date: 2026-12-12
topic: Content pipeline
---
# The room export samples floors with a tolerance, so it writes the same file on every machine

**Context.** `python tools/kit/room.py court --check` failed on Linux (shapely 2.2.0, numpy 2.5.3, scipy 1.18.1): two court cells came out differently from the committed file, which was exported on the user's Windows machine ([#120](https://github.com/magnevan/wizard-sim/issues/120)). The cause is upstream of the sampling. `compile.py`'s floors differ between the two machines in their last digits (about 1e-14 u), because the machines' maths libraries answer `cos`, `sin` and `atan2` a unit in the last place apart. In places the floors also differ in topology: hairline cracks and zero-width spikes, left by the unions, sit in different places. The export took each cell's floor with a strict `contains_xy` at the cell centre, and 336 of the court's 132,192 centres lie exactly on a floor's edge (closer than 1e-14 u; the next-nearest centre is 5e-4 u away). For those centres the last digit decided the floor. One such cell fell on a crack in the rock on Windows, and another on a crack in the north-west woods on Linux.

**Decision.** In `room.py`'s `export`, each floor's union is closed and then set in before sampling: `buffer(SEAM).buffer(-2 * SEAM)` with mitre joins, where `SEAM = 1e-6` u. A crack thinner than 2 SEAM is closed, and a centre within SEAM of an edge counts as on the edge, which is outside, as before. A centre that no floor contains still takes its neighbour's floor (N, W, E, S first). `footprint_walls` takes `cos` and `sin` through `cos_sin`, which rounds them to 12 places: about twenty footprint corners lie exactly half-way between two multiples of SNAP (0.05 u), and there libm's last digit picked the side.

**Why.** SEAM is 1e8 times the noise and 500 times smaller than the nearest real distance of a centre from an edge, so no real geometry moves. Checks:
- Exporting from the floors the user's machine compiled (the committed `game/packages/client/src/lab/kit-<scene>.json`) gives byte for byte what this machine's own compile gives, for the court, infirmary, practice and buildings.
- Under an LD_PRELOAD shim that moves every libm transcendental answer by up to one ulp at random, the old code changed the court in 6 seeds out of 6. The new code was byte-identical in all 30 runs that compiled (16 seeds for the infirmary and 14 for the court). The other two court seeds stop in compile.py's own check: a pier is "not wholly on one flat terrace".

The court changes in 18 cells and the infirmary in 1 (listed in the commit). Six of these cells sit on a seam that splits the cell's area 50/50 between two floors. Before, noise put each of them inside one floor; now the neighbour rule decides. The rest sit on a crack or a corner, and they now take the floor that covers 54% to 97% of the cell.

**Rejected.**
- Counting a centre on an edge as inside (highest floor wins): it changes 146 court cells and 117 infirmary cells.
- The earlier draft on this branch, which set floors in and then let a centre near only one floor have it: it gave the same 18 cells, but it was harder to reason about.
- Snapping the compiled vertices to a grid: GEOS can then make new self-intersections, and it would not close the cracks.
- Regenerating the file on Linux: that only moves the failure to the user's machine.

**Consequences.** A floor drawn narrower than 2 µu, or a cell centre placed within 1 µu of an edge on purpose, would read as no floor. Neither happens at the scenes' scale. The compile itself is still machine-dependent in its last digits. Any new step in `room.py` that compares compiled coordinates exactly, or rounds them (snap), needs the same care.

**Record.** [#120](https://github.com/magnevan/wizard-sim/issues/120).
