---
status: accepted
date: 2026-12-29
topic: 3D view
---
# A lake is dry where one of seven shapes is, and the shader asks the same question

**Context.** Walls of water swing with an arm, open and shut, and stop bodies, shots and sight ([the design](../design/2026-12-29-the-lake-stands-aside.md)).

**Decision.**
- **Seven fixed shapes** (`sim/src/lake.ts`, `DRY`), each a box or a disc eased open and shut, in one typed array. `airAt` gives the distance to the nearest water from their plain distance functions, the shore's and the high ground's. Rays march by that distance (`waterOn`), bodies are held or carried by it. No walls are made or removed.
- **A lane keeps `run`**, how far it has been torn open, and narrows to a tip there. The sim has it, not only the picture, so nobody walks where there is still water.
- **The view repeats the distance functions in GLSL** (`client/src/view3d/lake-water.ts`) with the shapes as uniforms. The water's face leaves out what is dry; each shape has one strip for its wall and one for its lip, placed in the vertex shader and left out where another shape is dry. Nothing is built again as an arm turns.
- **How see-through water is** follows from how much of it lies along the bent ray ([its own record](2026-12-29-a-lake-looked-through.md)).
- **The view smooths what jumps**: a square that goes under in one tick is drawn filling at 14 u/s, and a lane that has shut stays for a second as a jet.

**Rejected.**
- Rows of the game's own walls along the edges: hundreds to move each tick, and they'd block the wall pool.
- A height field for the water: the edges here are vertical, and it would need a fine grid over the whole lake.

**Consequences.** The rules are written twice, in TypeScript and in GLSL. The view rounds a lane's corners by 1.6 u and lets the walls lean by about half a u, so the picture and the rule differ by that much. A new shape kind needs both.
