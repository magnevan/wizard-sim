---
status: accepted
date: 2026-12-15
topic: 3D view
---
# Silhouette features grow into volumes: towers, turrets, chimneys, cross gables, a raised ridge and a porch

**Context.** The opening map's buildings read as boxes with plain roofs next to the art target (`docs/reference/court-kit/court-whole-paintover.png`: towers with spires, turrets, dormers, gilt finials). The user wants the building kit ([thread](../../threads/building-kit.md)) extended so any footprint can carry towers and turrets with spires, chimneys, cross gables, a stepped ridge and an entrance porch, without hand-placing every piece. Dormers, buttresses and pinnacles already existed.

**Decision.** In `game/packages/client/src/lab/building/features.ts` (the panel is the Roof tab's Silhouette section in `src/lab/editor/building.ts`):
- A volume carries `features`, each a handful of numbers (`tower`, `chimneys`, `crossGable`, `raise`, `porch`). `expand(doc)` grows each into plain volumes of its own each time the building is drawn, ids `<volume>~<feature>~<n>` with `of` naming the volume. Everything else (shell, courses, piers, openings, finials, capping, leaning roofs, columns, steps) then draws them as it draws any volume. Nothing grown is saved.
- Grown volumes inherit the volume's stonework: courses hung from the wall top always, those from the base only when the part stands on the same ground, and corner pilasters only on square parts. They inherit roof dressing (capping, finials, raking cornice) and a narrowed copy of the first window set on the faces that show.
- A tower is a square, octagonal or twelve-sided volume at a corner or against a wall. `from` above 0 makes a turret corbelled on three stepped rings. Its spire is a steep hip roof, so finials and capping come free. A square tower can carry an octagonal belfry with louvres under the spire.
- Chimney stacks sit on ridge lines (`roofLines`), just inside gable walls, or set back on a slope. Each is a flat-topped volume rising from below the roof to `rise` above it, with a cap and a necking band and one or two pots.
- A cross gable is a gabled volume running from the wall line (or `out` metres proud, from the ground) back to the volume's middle, so its back end stays under the main roof. Its pitch is lowered if needed to keep its ridge under the main one. With `out` 0 it rises from the wall top behind the cornice.
- A raised ridge is the volume's footprint clipped to a band along the ridge axis, standing on the wall top `by` metres tall with a copy of the roof, kept 3 cm inside the ends.
- A porch grows into a landing with steps down its front and a gabled colonnade on it. A round-headed door is added to the wall behind (in the expanded copy only).
- The editor draws `expand(doc)` and picks a grown part as its volume. `place.ts buildingGroup` draws the expanded building but centres it on the volume's own footprint, as `compile.py` does.
- `compile.py` gets the ground parts only (porch landing and colonnade, ground towers, pavilions with `out` > 0) from `tools/kit/building_features.py`, which lays them out the same way, line for line. `building-features.test.ts` runs it and compares ids, outlines, heights, steps and column walls.

**Why.** Drawing features as volumes reuses every rule the kit already has, so a tower gets its cornice, windows and finial and a porch gets its columns and steps for free. The features also adapt when a wall moves. Grown, not saved, means a feature stays a few numbers that can be changed, copied and hidden.

**Rejected.**
- Baking features into the file as ordinary volumes: they would stop following the volume, and a change would mean deleting and redrawing them.
- Custom meshes per feature (as dormers are): each would need its own courses, windows and finials again.
- Running the TypeScript layout from compile.py: the repo has no TypeScript runner for node, and the Python mirror is small. Only ground parts matter for walking and collision.
- Splitting the main roof where a cross gable or raised stretch meets it: the kit never cuts volumes, and the overlap stays hidden under the slates.

**Consequences.**
- Features are laid out against their own volume, not each other. Two that overlap (a cross gable under a dormer, a chimney inside a turret) both draw. Dormers buried in a grown part are dropped by their existing check.
- Above-ground parts (turrets, chimneys, a raised stretch) don't reach `compile.py`, so a column of the porch that stands inside a turret's corbel would differ between the two. That is unlikely and not handled.
- A placed building with features needs its scene recompiled (`compile.py <scene> --room`, then `content:build`) like any building change.
- The volume's "peak" in the panel ignores its features.
- A tower that starts below 2.4 m (`GROUND_TOWER`, head height) stands on the ground: it is drawn from the volume's base and walled in the game. A turret starting just above the ground would let wizards walk under a wall a metre up, and its corbel rings (0.84 m deep) would sink into the ground.
- A feature read from a file that lacks a number its kind needs, holds a string there, or has a kind the code doesn't know is skipped by both features.ts and building_features.py (`valid`), and the editor shows it as "not drawn" with only a remove button. The two sides check the same list, so a bad file never makes them disagree.
- Cross gables per wall are clamped so each stays at least 0.8 m wide; a wall too short for one gets none.
- The porch door goes in the clear stretch of wall under the porch nearest its middle, clear of pilasters. A door centred on a pilaster would be dropped by the openings' pier check without a word.
- A porch's front has one bay between its columns (three on a porch 4.6 m wide or more), so the door in the middle never stands behind a column.
- On any building, a door keeps its place over a window it would overlap, and an opening is left out when a volume (a tower, a turret) stands over its middle, either side or its hood, not only its middle. Before, a porch door lost to the window it overlapped, and windows showed half under a turret.
- A pier counts as buried in a neighbour only where the neighbour stands over both its foot and its middle. A corner pilaster under a corbelled turret used to vanish, leaving its plinth as an open box.
- building_features.py rounds halves up as JavaScript's `Math.round` does (`jsround`), not Python's halves-to-even `round`, so a count or wall of 2.5 picks the same answer on both sides.

**Record.** [The thread](../../threads/building-kit.md). Demo: `tools/kit/buildings/academy-hall-rich.building.json` beside `academy-hall`.
