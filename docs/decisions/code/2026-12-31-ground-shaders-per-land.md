---
status: accepted
date: 2026-12-31
topic: 3D view
---
# The ground's shaders are written for the kind of land

**Context.** The user's first load of a wide land took about two minutes. One such land has 339 different fragment shaders. Timed one by one in Direct3D's compiler (`d3dcompiler_47.dll` under wine, from the cloud), two of them took 94 and 114 s, the meadow and the laid stone with the meadow in its joints; no other took more than 14 s. Different shaders compile side by side, but one can't be split, so the load waits for the slowest. Most of those two was code for other lands: the pass's snow and the chalk hills' turf (added 2026-12-27 to 30) stood behind `if (grLand > 1.5)` with `grLand` a uniform. The compiler can't know which side runs, so it works through both, and its time grows much faster than the code.

**Decision.** What kind of ground a map has is written into the ground's shaders as constants (`groundKindGlsl` in `kit-ground.ts`): the land, open country or not, an old wood or not, settled or not. The kind is in each program's key (`groundKey`). Materials that outlive a map (the floors' textures, the edge grass, the spell marks) are compiled again when a map of another kind is drawn (`followGround`, from `cloudify`). In the same compiler, the meadow without the other lands' code took 23 s and the laid stone 28 s.

**Cost.** The first land of each kind in a page compiles its own seven or so ground programs, which used to be shared; three keeps them for the next one of that kind. Each is far smaller than what was shared.

**Rejected.**
- *Vectorised noise* (the four corners' hashes in one `vec4`): 6% less bytecode, no less time.
- *Only the land, with the rest left as uniforms:* the old wood alone costs the meadow 5 s and the laid stone 9 s on lands without one.
