---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# The people who lead the way are ally bodies the sim walks along marked routes

**Context.** A playtest of the opening found no cue for where to go. The [plan](../../explorations/2026-12-22-opening-made-clear.md) is a person you follow: the young guard from the start court to the guards' yard, then the orderly down to the infirmary.

**Decision.**
- `sim/src/guide.ts` holds the rule and its numbers (`LEAD`); `withGuide(mode)` adds it to a mode whose room has a lead route. Its state is `w.guide`, pooled with the world, so it rolls back.
- A leader is an ally body (`ARCH.guide`) whose post is a point a little way along the route. It runs ahead of the **hindmost** wizard who is playing, waits and waves, and comes back after `LEAD.dawdle` s of nobody gaining. Whoever runs ahead gets an arrow, drawn by that player's client only.
- A wizard with no input for `LEAD.away` s isn't waited for.
- Routes are the `leads` block of `opening.world.json`, which the composer writes as `guide-<n>` and `lead-nurse-<n>` markers.
- A blade nudges a leader, with a flinch and a line; nothing takes their health.

**Why.** Where they stand is what both players see and what the lines wait on, so it can't be each client's own. An ally body already walks the room's nav, is pushed, and is drawn.

**Rejected.** Drawn scenery moved by the client, as the townsfolk are: two players would see him in different places. Running ahead of the front wizard: the slower friend loses the only cue they have. An arrow or a path on the ground for everyone: a person you follow also says why you're going.

The path the ground does show is worn earth, not a marker: [the walk to the yard](2026-12-22-walk-to-the-yard.md).

**Consequences.** A leader takes a body slot. A checkpoint past the court starts without the guard, and past the yard without the orderly. If something holds a leader for `LEAD.stuck` s, they are moved 1.5 u up their route.
