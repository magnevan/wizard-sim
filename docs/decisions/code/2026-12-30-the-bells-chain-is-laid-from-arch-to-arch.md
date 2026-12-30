---
status: accepted
date: 2026-12-30
topic: Content pipeline
---
# One set of links at a time, and a chain that is only drawn

**Context.** The supper bell's last fight has four arches whose links wrap, ring and call, in a pool of four. Its land has nine more places with an arch each, and a chain hundreds of u long between them.

**Decision.** `w.bell` holds the links of one place: the nearest to the party (`bell-land.ts` `placeNow`), kept while the troll is about. What a place must remember (a link stripped, a quilt half off, the pot) is in `w.bell.land`. The room is the same size on every land, and the fight's own code doesn't know that it is out on one.

The chain between the arches is scenery: the generator writes its line as markers (`chain-<leg>-<n>`), the client lays links along it near the camera (`view3d/bell-land.ts`), and nothing collides with it.

The Cook's stronghold is read from the fight's room, as [the oath's hollow](2026-12-30-the-oaths-hollow-is-read-from-its-room.md) is.

**Things we ran into.**
- The rock round the stronghold must be at least a step high wherever nobody walks, or a player meets a wall they can't see (`strongUp`).
- The troll is wider than some of the ways that are laid for a wizard. Held by rock for 0.4 s he is as slim as one for 2 s (`bell-troll.ts` `SQUEEZES`).
- A body that is `KIND.enemy` keeps the people near it down and silent, asleep or not. The troll by the washtub is `KIND.ally`.

**Rejected.** All arches in the pool at once: every pass over the links would grow with the land. The chain as kit pieces: hundreds of them, each on its own slope.

**Trade-off.** Two parties at two places far apart share one set of links: the arch by the other one doesn't ring. About one candidate land in ten has room for all of it, against four in ten for the oath, so dealing one takes longer.
