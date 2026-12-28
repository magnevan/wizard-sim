---
status: accepted
date: 2026-12-28
topic: Content pipeline
---
# A road is worn by who travels it, and wheels turn where roads meet

**Why.** The user looked at a bridge on a generated land and saw that nobody seemed to take it: the main road's tracks ran straight past its end. Two causes. A side road's tracks faded out over its last steps, by design, so they wouldn't rub out the road they join. And the weathering walked people only within a village or camp, never from one place to the next.

**Tracks.** `world/road-turns.ts` finds every loose end of a country road (`ground.rut` with `lawn`) that meets another road, and gives the curves wheels take off it both ways. `kit-ground.ts` presses them into the same map as the roads' own tracks, lighter, and thins the grass between the tracks there. Where a bridge ends close to the meeting, the turn starts at its last board. Where roads meet on the bridge itself, their tracks run on to it at full depth. Where a road is laid in two lines that go on from each other over a gap or round a corner, the same kind of curve closes it. A road that ends alone still peters out. Near a curve the map's way to the middle of the road is never below 1, and the depth alone draws the track: the map's cells are 0.5 u, and two neighbours from either side of 1 drew thin tracks that nobody made.

**Travel.** `tools/wilds/traffic.mjs` makes a net of the land's roads, tracks and glade paths and sends people between its villages and camps, and a few from every way's end, whether the road leaves the land there or only leads to a glade. Each takes the shortest way; a longer journey is made by fewer. `settle.mjs` treads each stretch by its share, the busiest most, and cuts the corners people turn at. So the road between two villages is bare, and a dead end keeps grass down its middle.

**Rejected.** Turning the roads' own lines so that they meet in a curve: it would change where the road can be walked and what stands beside it, for a fault that is only in the drawing.

**Limits.** Dealt lands carry the traffic in their weather file, so one that is already out keeps its old one until it is dealt or settled again; the curves show at once. Every plank bridge is worn alike (`kit-planks.ts`), since the client doesn't know the traffic, and stone bridges show no wear.
