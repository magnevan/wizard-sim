---
status: accepted
date: 2026-12-15
topic: 3D view
---
# The start's cloister and the north road's halls are kit buildings standing on flat ground terraces

**Context.** The opening's first minute (walk stills S-00 to S-03, A-02, A-03) was filled by the white wall boxes with flat roofs that a terrace with `edge: wall` draws: the start court's cloister ranges (`start.scene.json`, terrace `t-cloister`) and the campus placeholders either side of the road to the yard on the north road (`greybox.py`, terrace `t-campus`). The building kit (`docs/threads/building-kit.md`) can now stand a building in a scene by name, solid in the sim.

**Decision.** The cloister is one building, `tools/kit/buildings/start-cloister.building.json`, whose plan units are the start scene's corners (cell 1.2 m, the scene's corner size), so its volumes are drawn straight over the scene's grid: the four court ranges, two corner towers, the lecture hall and the south range either side of the passage, and the garth's ranges and gate towers. It is placed once (`cloister`, at the plan's middle, front S). `t-cloister` became flat ground (h 0, `flags`, `edge: open`, `walk: false`) reaching the scene's edges, so the ranges are about 4 m deep instead of 2.4 m; the court lost one corner on its north, east and west sides, and the bench machine and postings moved in with it. On the north road, `greybox.py`'s two `HALLS` rectangles are a new terrace `t-halls` (meadow, h 0, not walked) with a building standing on each, its front to the road: `academy-hall.building.json` (three storeys and a front tower) north of the road to the yard, and the low two-storey `academy-lodge.building.json` south of it, fronting the road to the yard with its ridge along that road, since the camera looks north over it onto the road (the hall there, and the lodge turned end-on, hid the walkers).

**Why.** One building per place keeps the whole cloister editable in building mode as one thing, with its pieces lined up by eye on the scene's own grid; one placement keeps the scene simple. Ground under a building that isn't walked means the uncovered slivers (a few tenths of a corner where a terrace's corners are cut on the diagonal) block like the building's own plinth.

**Rejected.** A building file per range: eleven files and placements to keep aligned for one place. Keeping `t-cloister` as a walled terrace and standing the building on it: a building has to stand wholly on one flat terrace (compile.py `building-ground`).

**Consequences.** The cloister's plan is tied to the start scene's grid: moving the court means moving the volumes in building mode too. Volumes stop a few tenths short of the diagonal cuts at the terrace's convex corners (the towers' inner corners are canted to fit).

**Record.** [building kit](../../threads/building-kit.md) · [in the game](2026-12-10-buildings-in-the-game.md)
