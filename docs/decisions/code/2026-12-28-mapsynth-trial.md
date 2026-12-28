---
status: superseded
date: 2026-12-28
topic: 3D view
superseded-by: [code/2026-12-28-wood-ground]
---
# The Mapsynth ground is a trial behind an option

**Decision.** `?mapsynth=0` or `1` puts a strip on the game page that switches the old wood between today's ground and one with leaves and stones grown with [Mapsynth](https://github.com/xirtus/Mapsynth) (F8), and times both in turn. Without the option nothing changes: the ground's shaders don't carry the code and the picture isn't fetched. `game/packages/client/src/world/mapsynth.ts`, `mapsynth-strip.ts`.

**Why.**
- Stills were too close to choose from, so the user asked to switch between the two while playing and to test the frame rate.
- The code is left out of the shaders rather than switched off by a uniform, because every ground program would otherwise compile it for all players.
- The ground shaders have no texture unit to spare, so the trial's sheet (forest floor, stones, today's earth, each with its height in alpha) takes the earth tile's place.
- "Time both" goes by the graphics card's own clock where there is one: a frame rate capped by the screen hides the difference.

**What it costs so far.** Only ground coming into view is painted (`ground-cache.ts`), so a wizard standing still pays nothing. In a cloud session without a graphics card, painting the whole view anew took about 14% longer (11.0 s against 9.6 s, six runs each). Not yet timed on a real graphics card.

**Rejected.** Mapsynth's rock on the cliffs: beside today's painted rock it looked like crumpled foil in three tries.

**When it ends.** Once the user picks: either the grown ground becomes the wood's own and the switch goes, or all of it goes. Mapsynth itself isn't in the repo, only the picture.
