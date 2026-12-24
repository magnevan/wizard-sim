---
status: superseded
superseded-by: [code/2026-12-24-portal-stands-in-the-camp]
date: 2026-12-24
topic: 3D view
---
# A portal's edge is torn cloth drawn in the shader, and the camp behind it is a painting

**Context.** The approved pictures show goblin casters hauling the air open like heavy cloth, with their camp at dusk behind it. The portal opens from a slit to any width, is abandoned, and shuts, all on one flat sheet (`view3d/enemy-magic.ts`, `Tear`).

**Decision.**
- **The cloth is two torn outlines and the band between them**, each with straight pulls between uneven snags (`torn`), a thin bright edge, and creases that run in from the snags and gather where a holder pulls. The hole widens by moving both outlines, so every width has its own shape and nothing stretches.
- **The camp is one picture** (`content/assets/shaman/camp.jpg`), painted wider than the widest hole and fixed in place, so opening the portal uncovers more of it. It shifts a little as you walk past, the far end less, and only its two fires move.

**Rejected.** Single loose threads off the edge: they are thinner than a pixel at the game's distance and came out as dashes. Survive's violet fire, the starting point: it read as a burning ring, not as something being pulled. Even folds round an arch read as a pleated shell. A cloth mesh: it would need bones or a simulation for every width. A camp drawn in the shader: flat triangles that told nobody where these goblins come from.
