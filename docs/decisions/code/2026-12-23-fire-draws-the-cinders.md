---
status: accepted
date: 2026-12-23
topic: Sim and determinism
---
# Flames are remembered in a short list, so whoever fire draws needs no search

**Context.** [The cinders](../design/2026-12-23-fire-draws-the-cinders.md) run to the newest flame in sight. Fire is in many places in the sim: floor cells, zones, sprays, beams, missiles, burning props. Searching them for every creature on every tick would walk the whole map.

**Decision.** `blazes.ts` keeps the twelve newest flames in the world, each with its place, size, birth and end. Whatever makes fire calls `kindle`; a mode does the same for what it lights (a cart, a bale) and `douseBlazes` when that is out. A spray or beam moves its one flame along instead of lighting more. A floor's flame is over once the floor no longer burns at its middle and half-way out on four sides, whatever put it out.

- The list is part of every world, so every recorded hash changed. With the list left out of `buffers()` the old hashes still passed, so nothing plays differently.
- Enemies ask for `lured` in `archetypes.ts`, and `putOut` for how soaked one can be before it goes out. Neither is tied to the cinder.
- **One radius, wider than the drawn body** (0.5 u against about 0.27), rather than a second one for being hit: every blow, spray and aim test already reads `bodies.r`. It also keeps a pack from standing in one heap.
- **Drawn apart from the posed models** (`view3d/cinders.ts`): all of them in four instanced draws, posed in code. In a room with the shield fight the view is made at load, so its shaders are ready before the first one shows.

**Rejected.** A distance field over burning cells, as the flow fields are: right for hundreds of creatures, costly for six.
