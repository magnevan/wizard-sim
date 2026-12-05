# Modular buildings on the kit

Status: active 2026-12-05; direction agreed, step 1 (massing, grey boxes) first slice built on branch `worktree-modular-buildings-plan` (not merged); next: the rest of step 1, then the art test before the Meshy credits expire on 2026-12-16 · Last touched: 2026-12-05
Record: [the plan](../explorations/2026-12-05-modular-buildings.md) · [design record](../decisions/design/2026-12-05-buildings-are-painted-masses.md) · [code record](../decisions/code/2026-12-05-building-bays-and-roofs.md) · scenes `tools/kit/scenes/patch-buildings.scene.json` and `court-b.scene.json` · [the kit](../../tools/kit/README.md) · [the courtyard thread](kit-courtyard.md) (where the set-piece buildings came from)

## Where it stands

The user agreed on 2026-12-05 that buildings become painted masses at real size, like building in The Sims: paint a footprint, set doors, windows and the roof, and the rest fills in by rule. Set pieces stay for one-offs. Interiors are out of scope. The library and workshops become masses. The north side of the courtyard is to be redesigned: the court is the academy's southern outcrop, and the academy runs on north, off the map. Open: wall art A (whole made bays) or B (painted wall, made features), until the art test.

Step 1, first slice, no credits: a level with `"kind": "building"` compiles into square corners, bays of 2 or 3 cells, pilasters at bay lines, door or window per bay and a roof mesh (hip, gable on a rectangle, or flat), drawn as labelled grey boxes. Storeys come from the eaves height `h` in 4 m storeys. Two scenes: `patch-buildings` (a gabled hall, an L-shaped range, a lodge with a diagonal front, a wing over a drop) and `court-b` (the courtyard with the old hall and gate towers taken out and three masses on the north side: the great hall's west range 27.6 x 12 m and east range 19.2 x 12 m, three storeys, either side of the north road, and two-storey west lodgings 14.4 x 9.6 m). `court-b` is a first massing to react to, not a design; no gateway joins its two ranges yet. The original `court` scene is unchanged.

To look: in `game/`, `npm run dev`, then `http://localhost:5187/kit3d.html?layout=court-b&x=95&y=34&view=90` or `?layout=patch-buildings&x=42&y=22&view=90`, or open the scene in the editor (`editor.html?scene=court-b`).

## Next

In this order:
- [ ] A gateway through a mass (`v: gate`), replacing `PASSAGES` in `tools/kit/room.py`.
- [ ] Towers as stacked sections on a building's corner.
- [ ] A building tool in the map editor: paint a footprint, storeys buttons that set `h`, the roof kind.
- [ ] The joining checks: `facade-hides-play`, `building-size`, a door needs walkable ground.
- [ ] The library and workshops as masses, with chamfered fronts toward the armillary.
- [ ] A real redesign of the north side: three plans, per [making a place](../campaign/making-a-place.md), on the brief that the academy runs on north off the map.
- [ ] Step 2, the art test: a Codex sheet, the user's OK on the picture, 30 to 60 Meshy credits, before the credits expire on 2026-12-16. The same small building built as A and as B.

## Done

- 2026-12-05: step 1, first slice: `kind: building` in the scene format, bays, storeys, square corners, roof meshes, grey-box drawing, and the scenes `patch-buildings` and `court-b`; pictures in [the plan](../explorations/2026-12-05-modular-buildings.md#step-1-first-slice).
- 2026-12-05: the plan, and the user's answers to its questions (design record above).
