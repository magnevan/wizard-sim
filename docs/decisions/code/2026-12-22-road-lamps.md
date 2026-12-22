---
status: accepted
date: 2026-12-22
topic: 3D view
---
# The road's lamps go dark by their glass, one material a lamp

**Context.** The opening is golden hour, where lamps throw no baked light; what reads as lit is each lantern's glass, shared by every lamp and drawn in one batch.

**Later the same day** the moment moved into the sim and three lamps were added: [the road opens as one of the hurt says where next](2026-12-22-the-road-opens-with-a-word.md).

**Decision.** The four road lamps have a glass material each (`world/kit-lights.ts` `ROAD_GLASS`), and `view3d/road-out.ts` sets its glow from the world's `wellFree` and tick. The sim holds no freeing time, so the one-by-one start is timed from when this client first sees the well free; a world first seen free is lit at once.

**Rejected.** A freeing tick in the sim: state for a cosmetic. A glow sprite or light per lamp: draw calls and lights over budget.

**Consequences.** Up to four more draw calls while the lamps are in view. In the dusk, night and morning moods their baked pools of light stay on while the glass is dark.
