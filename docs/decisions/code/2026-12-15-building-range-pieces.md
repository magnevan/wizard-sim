---
status: accepted
date: 2026-12-15
topic: 3D view
---
# A range piece is one building file that stretches, stacks and changes roof per placement

**Context.** A place like the start cloister was one big building file drawn on the scene's grid: every range of it hand-placed volume by volume. To build more courts and streets, one range (a block of a given length, storeys and roof) should be made once and stood many times, each placement its own size.

**Decision.** A building file may carry `range: {stretch?, storey, storeys, main?, roofs?}`, and a scene building object may carry `range: {length?, storeys?, roof?}`. `rangeOf` (`game/packages/client/src/lab/building/range.ts`) makes the placement's building from the file without changing it:
- **Length** (metres over all, along plan x): points inside `stretch` (plan x from, to; default the whole width) scale, points past it move on by the growth, points before it stay. So end pavilions keep their width and only the middle grows. It shrinks to no less than 30% of the stretch.
- **Storeys**: the `main` volumes (default: those standing on the ground) rise or drop by `storey` metres per storey against the file's `storeys`, with `raiseTops`, so volumes on top ride with them; their window sets under the first storey's height gain or lose a row per storey, and their turrets (towers starting 2.4 m up or higher) start as much higher or lower, never under 2.4 m.
- **Roof**: the `roofs` volumes (default `main`) take the roof kind given (flat, hip, gable, shed).

`compile.py range_of` mirrors it line for line. A malformed range, the file's or the placement's, or a placement over 200 m long or 12 storeys (`rangeProblem` / `range_problem`, held to the same cases in `tools/kit/range-cases.json`), is problem `building-range`, and the file is placed as it stands; the inspector says so, and says the length a too-short placement really stands at and puts the placement's `range` on the `building.<name>` instance; the game (`view3d/kit-buildings.ts`) and the map editor apply `rangeOf` from it, and the editor's inspector edits Length, Storeys and Roof on a placed building whose file has a range. `building-in-game.test.ts` holds the compiled outlines to the TypeScript ones.

**With features, wings and footings.** The range is applied to the file before anything grows from it: features (`features.ts expand`, `building_features.py ground_volumes`) are laid out from the stretched and raised volumes, a bent outline is split into wings after the stretch (compile.py blocks it whole, as for any building), and the footings down to lower ground are worked out from the placement's own outline, keyed by the same volume ids. `building-in-game.test.ts` holds both sides to the same ground volumes for range-academy (chimneys, a cross gable, turrets) and an L-shaped variant at three placements; `test_range.py` stands the long range with its stretched end over a lower strip and checks its footing.

**Why.** Stretching inside a marked span keeps the details that must not stretch (end bays, pavilions, corner towers) as drawn, without a separate repeat-a-bay model; the file stays a normal building the building editor edits. Storeys by raising tops reuses the editor's own height drag, so courses, piers and roofs follow as they do there.

**Rejected.** Repeating a bay module N times: needs a new file kind and its own editor, and openings already spread per bay. Per-placement free overrides of any field: a second copy of the file under another name does that today, without a merge rule.

**Consequences.** A window set with a fixed `count` keeps its count when a range grows; give it `every` to fill a longer wall. Only volume outlines stretch, so anything else placed at a plan point stays where the file put it. The cloister is not yet rebuilt from range pieces.

**Record.** [building kit](../../threads/building-kit.md) · [placement](2026-12-07-building-placement.md) · [arcades](2026-12-15-building-arcades.md)
