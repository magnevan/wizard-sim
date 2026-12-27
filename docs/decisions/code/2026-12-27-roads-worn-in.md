---
status: accepted
date: 2026-12-27
topic: Content pipeline
---
# A settled land's floors are bent at load, for the eye only

**Decision.** On a settled land the drawn ground is no longer level. Roads lie worn in where the [weather's file](2026-12-26-land-that-settles.md) says feet went, between low banks, and meadows rise and fall in long swells. `world/relief.ts` works this out from the ground map when the scene is built and moves the meshes' own corners; `?bentground=0` leaves everything level. Small stones lie half sunk along the roads (`kit-ground.ts` `cliffFoot`). The user asked for ground that looks less flat, "to dip a bit along where people walk", and found the second depth tried "arguably a little bit deep"; this is a quarter shallower.

**The sim doesn't know.** Heights in the sim would have to agree on every machine, and every kit piece stands on a level floor. The view's `heightAt` adds the relief, so bodies, spells and the camera follow the drawn ground. It is level under buildings, paving and walls, and at every step and edge, where things must meet.

**In the meshes, not in a shader.** A shader would have to move the floor, the grass, every prop and everything that reads a depth, each its own way. Moved once, a frame pays only for the finer floors.

**Finer only where it bends.** Cut fine everywhere, a wide land took 2.3 million triangles; cutting an edge only while the ground leaves it by more than 0.18 u (0.07 near a road, where marks and feet are looked at closely), and keeping short humps to within 10 u of a road, takes about 590,000 (its level floors are 44,000). Pieces are halved by their longest edge until no corner lies in the middle of a neighbour's edge, or the floor would crack. A floor's rim follows the ground to 0.03 u, since the next floor's corners fall elsewhere. The slabs that carry a road from one level to the next are cut and bent too; left as plain boxes they stood over the worn road at their foot, a green strip right across it.

**Only the rows in view are drawn.** A floor is one mesh over the whole land, so every frame worked on every corner of it: on the user's laptop the bent ground cost 0.5 to 1.8 ms a frame, most in towns. Its triangles now lie in rows 8 u deep from north to south, and each draw takes the rows from the first in view to the last. Tiles would draw less still, but each is a node of its own that every frame walks.

**Light.** The floor shaders take a normal that leans past 0.9 for a side and paint it as one, in hard-edged patches. So the corners lean half as far as the ground and the floors' own normal takes them further, only where the land is bent (`grBent`). A slope between two levels is lit as if it were level, or it stands out as a pale oblong.

**Limits.** Flat things laid on the ground must take their height at more than one point (`fx/decal.ts` does). A land that hasn't settled, and the opening, stay level.
