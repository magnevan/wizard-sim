---
status: accepted
date: 2026-12-15
topic: 3D view
---
# A building fades out of a wizard's way volume by volume, for every seat's wizard

**Context.** The opening's kit buildings (the start cloister, the north road's halls) are long ranges with pitched roofs, and the camera looks north and down over them. The see-through fade cut a dithered circle about one wizard height across round each local wizard, so a wizard behind a range showed in a small hole in a roof that filled up to half the screen, and a remote partner behind one didn't show at all. Magne asked for more of the building to fade.

**Decision.** `place.ts mergeBuilding` gives every vertex of a building its volume's index (`fadeVol`). In `view3d/fade.ts`, a ray from the camera to a wizard that hits a building also records which volumes it met; each such volume eases toward a ghost (a share `ghost` of its pixels kept, dithered) above a band `low` u at its foot, thinning over `soft` u, and eases back after, at its own pace (`in`, `out` seconds, smoothstepped). The volume's shadow thins the same way (a depth material with the same dithered discard, swapped in while the building is cut), so the ghost doesn't leave its shade over the wizards. The rays go to the wizard's body (feet, middle, head, either side within its radius) and to the ground just in front of it toward the camera, each ending short of its point, so a wall beside a fully visible wizard (at a door, on stairs) never counts; a building's volumes are tested by their boxes, found once from the vertices, which is also where each volume's foot (the base its thinning starts from) comes from. The circle hole still cuts everything else as before. Every active seat's wizard is a target, a local one first (the camera's fallback height reads the first). The knobs live in one table, `FADE`, overridden live by `?fadeKnobs=` (Tune › URL options › Fade knobs).

**Why.** A volume is what a player reads as "that range": fading all of it, roof and upper wall, clears the wizard and the ground round them, and the whole-volume edges look built rather than a hole punched in a roof. The foot band keeps the footprint, so the court's edge stays readable. A partner hidden behind a range is as lost as you are, so remote seats count.

**Rejected.** Rays to a ring of ground round the wizard: they end inside any wall within a step or so of it, so a building ghosted when a visible wizard walked up to it. Raycasting a building's meshes for every ray: a full mesh test per ray each frame on 100k-vertex merges. A bigger screen circle: still a hole in a roof, and a big one cuts through unrelated pieces. Fading the whole building: the start cloister is one building, so the whole court would ghost. Real transparency (alpha blending): sorting trouble with the stone's shaders and the shadow pass; the dither already used reads the same at this distance.

**Consequences.** A building's volumes past 32 don't fade on their own (the circle still cuts them). Merged buildings carry one more float per vertex. A volume much bigger than a range (a long hall) ghosts all along; split it in building mode if that reads badly.

**Record.** [the ranges as kit buildings](2026-12-15-opening-ranges-as-kit-buildings.md) · [building kit](../../threads/building-kit.md)
