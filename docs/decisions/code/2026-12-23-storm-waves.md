---
status: accepted
date: 2026-12-23
topic: Sim and determinism
---
# The harbor's hitting wave is one rule in the sim, and the drawing reads it

**Context.** Waves break over the quay's outer landing, and over the low saddle of the lighthouse's rock (added with [the rock](../design/2026-12-23-the-lighthouse-rock.md)). They [soak whoever they reach](../design/2026-12-23-wet-it-throws-you.md), so what a player sees as water on the stone has to be what the rule calls water, on every screen and after a rollback. Magne wants to try how far in and how often while playing.

**Decision.**
- **Two numbers of state** (`IS.wave`, ticks since the last wave set out, and `IS.waves`, how many have). Where the crest is, which edge it has reached and how far its water has run in all follow from them and the tables in `sim/src/storm.ts`.
- **One question for other rules:** `underWave(w, x, y)`. `washAt` gives how many u behind the front a point is, and `waveAt` which wave it is, so that each soaks a body once.
- **An edge is a line of points with a highest floor** (`STORM_EDGES`). Adding one is adding its line: the rule, the swell that rises in front of it, the spray and the water on the floor follow. A point is wet when its way in from the nearest bit of an edge is shorter than the run. Going sideways to the waves counts three times and going against them twice, so the water carries on the way the wave came and doesn't wrap round a landing. Each edge says how many times the reach the water runs there (`runs`) and how many times longer it takes (`takes`): 2.6 and 2.2 on the lighthouse's rock, so that it crosses the old road there.
- **Three knobs in the Tune panel** (F2, "Harbor storm"): seconds between waves, u they run in, and height. The height is only drawn. When waves come faster than the water takes to run in and drain, it runs quicker, so there is always a dry moment.
- **No wave comes over while goblins swim to that landing** (`harborCalm`, which also calms the sea there), so that players can see them climb out.
- **The water on the floor is a flat sheet** made once from the same `inlandAt`, that the shader cuts at the front (`client/src/view3d/storm-wave.ts`). The tall crest stays out at sea and the spray stands on the edge.

**Rejected.** Reading wetness off the drawn sea: its films are made on the graphics card's side and the sim can't see them. A straight front over the whole landing: at the steps' round ends it ran in from the side that faces away from the waves. The arrival time of the nearest bit of the edge alone: where two bits are as near, spots side by side got wet a second apart, and over the rock the front tore into teeth and split tongues. The time is a mean over the edge that favours the near bits, so it changes smoothly. Water that runs far as quickly as it runs near: it shot ahead of its own wave in a spike. Waves as bodies in the sim: they push nothing, and a rollback would have to carry them.

**Consequences.** The waves keep time only while somebody is in the harbor. A knob turned in the middle of a wave moves that wave. The sheet on the floor is mapped to 26 u in, the most the reach knob allows. Its front is drawn ragged on every side, always outward and by up to 0.9 u, so nobody gets wet outside the water they see.
