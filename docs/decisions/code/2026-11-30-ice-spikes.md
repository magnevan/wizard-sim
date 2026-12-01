---
status: accepted
date: 2026-11-30
topic: 3D view
---
# Ice's ring, burst, Caltrops and Impale share one set of lit, refracting ice shards

**Context.** Ice's Area, burst, Place and Self casts drew as stand-ins. The user picked from the `ice-1` concept sheets (Caltrops 1; my picks for the ring 2, the burst 4 and Impale 4) and reviewed rounds `ice-6` to `ice-10` on the Spell Effects Review page.

**Decision.** `game/packages/client/src/view3d/fx/ice-spikes.ts` (`IceSpikesFx`) draws all four as one kind of spike, laid out per cast from its seed:
- the spikes are instanced meshes in the world scene (lit, shadow-casting), slim faceted shards (`shardGeometry`) of clear ice (`iceMaterial` look 1: a deep teal body you see the floor through, a frosted foot, fracture planes, a rim), drawn a second time into the stage's distortion pass so the floor bends through them;
- the ring's spikes stand in rows with bare floor between, tallest by the caster and about 0.75 u at the edge; the burst's are a dense wedge growing toward its far end; Caltrops follows the sim's caltrops zones (any source) and melts from the zone's end; Impale is a crown splayed out round the caster;
- the floor where spikes stood is smashed paving (a warped Voronoi of big pieces, some shaded as tipped) plus 3D chunks of paving tipped up round each spike (`chunkGeometry`), fading with the frost;
- rime is flung along each spike as it stops (a data texture of the spikes per cast).
Every choice is a `3d.ice.spikes` knob with the earlier look one value away (`look`, `marks`, `rime`).

**Why.** The user's verdicts, in order: the first build's ring was a dense field that read like Caltrops, so the rows stand apart (`ice-6`); the spikes were "very chunky and the surface looks a bit more like blue stakes than ice", the ground marks didn't match where spikes came up and should be "more distorted", and rime flying off as they stopped would add emphasis (`ice-7`); the per-spike pits that replaced the radial cracks "triggers trypophobia... we just want the ground to be more smashed up", so the floor became broken pieces with no dots (`ice-8`); the ring's outer spikes were "too small, doesn't seem like they would cause damage" (`ice-9`); Caltrops and Impale "look good" (`ice-10`).

**Rejected.** Chunky opaque blue stakes (read as stakes, not ice); a pale see-through body (read as white straw on the sand from game distance); area-wide radial cracks (didn't follow the spikes); a decal per spike with a pit, a crack star and a halo (a repeated dark-dot pattern: a trypophobia trigger, and it looked hand-drawn); an upright Impale crown inside the caster (the body hid it).

**Consequences.** Refraction runs the stage's distortion pass only while shards stand. A new Ice cast that pierces from the floor should add a `Kind` and a layout here rather than a new module. Not built: a crunch where a walker is stabbed by Caltrops, Impale's toss, and the frozen block when the caster was wet.

**Record.** [Spell effects in 3D](../../threads/spell-effects-3d.md) (rounds `ice-6` to `ice-10`); the review page's db holds the answers (`tools/spell-fx-review/README.md`).
