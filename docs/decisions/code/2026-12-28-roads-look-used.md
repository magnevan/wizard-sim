---
status: accepted
date: 2026-12-28
topic: Content pipeline
---
# A road is worn by who travels it, and wheels turn where roads meet

**Why.** The user looked at a bridge on a generated land and saw that nobody seemed to take it: the main road's tracks ran straight past its end. Two causes. A side road's tracks faded out over its last steps, by design, so they wouldn't rub out the road they join. And the weathering walked people only within a village or camp, never from one place to the next.

**Tracks.** `world/road-turns.ts` finds every loose end of a country road (`ground.rut` with `lawn`) that meets another road, and gives the curves wheels take off it both ways. `kit-ground.ts` presses them into the same map as the roads' own tracks, lighter, and thins the grass between the tracks there. Where a bridge ends close to the meeting, the turn starts at its last board. Where roads meet on the bridge itself, their tracks run on to it at full depth. A road that ends alone still peters out.

**Travel.** `tools/wilds/traffic.mjs` makes a net of the land's roads, tracks and glade paths and sends people between its villages and camps, and in from where a road leaves the land. Each takes the shortest way; a longer journey is made by fewer. `settle.mjs` treads each stretch by its share, the busiest most, and cuts the corners people turn at. So the road between two villages is bare, and a dead end keeps grass down its middle.

**Boards.** A country bridge's boards are paler where wheels roll, and carry dry earth at both ends (`kit-planks.ts`). Every bridge has it alike: the client doesn't know the traffic.

**Rejected.** Turning the roads' own lines so that they meet in a curve: it would change where the road can be walked and what stands beside it, for a fault that is only in the drawing.

**Limits.** Dealt lands carry the traffic in their weather file, so one that is already out keeps its old one until it is dealt or settled again; the curves and boards show at once. Stone bridges show no wear.
