---
status: accepted
date: 2026-11-30
topic: Engine and stack
---
# The pixel game and its test rooms are retired

**Decision.** The user decided on 2026-11-30 to delete the pixel game and the test rooms only it used. Gone: the pixel client (`classic.html`, `main.ts`, `view.ts`, the pixel `art/`, the F1 help panel, the room ambience), the labs built on it (the VFX Lab `vfx-lab.html`, the Model Viewer `models.html`, `bodies3d.html` and the older 3D fire lab `fx3d.html`), about 33 pixel scripts, the pixi.js dependency, and three rooms: the legacy Arena, the tutorial prototype and the Academy art test, with their maps and hash trails. Stayed: the sim, maps, tests and hash trails of the Sanctum (the golden run's room), Survive, the battery, the drill yard and the terraces, which wait for 3D scenes before the page offers them again; the Arena's portal ring ([code record](../code/2026-11-30-default-wave-portals.md)); every generated prop and source asset; and the two `vfx-lab/` files the 3D effects lab uses (its crowd scenes and the knob panel). `?selftest`, the golden replay in Chrome, moved to the 3D page ([code record](../code/2026-11-30-golden-selftest-on-3d-page.md)).

**Why.** The 3D game replaced the pixel one as the public page on 2026-11-25 ([the move to 3D](../log.md#2026-11-25-the-game-moves-to-the-3d-kit-renderer-the-map-editors-scenes-feed-the-sim-explorations2026-11-25-port-3d-planmd)), and keeping two renderers meant every change to the sim, input or HUD had to keep both working and checked. The user: "We can delete the pixel game as well, I can always go back in time if we want to look at it." So nothing is archived; git history has it.

**Rejected.** Keeping the pixel game playable beside the 3D one until the battery and the yard exist in 3D (the plan on 2026-11-25).

**Record.** [Port to 3D](../../threads/port-3d.md) lists what is still to port: a help panel, room ambience ([#38](https://github.com/magnevan/wizard-sim/issues/38)) and the checks the pixel page carried ([#37](https://github.com/magnevan/wizard-sim/issues/37), [#39](https://github.com/magnevan/wizard-sim/issues/39), [#40](https://github.com/magnevan/wizard-sim/issues/40)).
