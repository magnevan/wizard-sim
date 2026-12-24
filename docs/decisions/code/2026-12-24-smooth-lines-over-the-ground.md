---
status: accepted
date: 2026-12-24
topic: 3D view
---
# Projectiles and glass are drawn on a smoothed line over the ground

**Context.** The sim is flat; the view lifts everything by the scene's floor height, read on a 0.25 u grid. Every projectile look added its flight height to the floor right under it, so on a stair it stepped down 0.25 u at each tread, and it dived into any ditch it crossed. A wizard's glass did the same along its length, with its crest broken at each step and its foot stretched down the face of a ledge. The seam's glow was one quad across a 5.2 u band, read only at the band's edges, so on a stair it ran through the steps.

**Decision.**
- **Projectiles** (`view3d/fx/air-path.ts`): the ground is read once along a flight's straight line, dips up to 10 u wide and rises up to 4 u wide that come back to where they were are bridged (a wider court or terrace is followed, or the shot would be drawn over the heads, or under the floor, of people it can hit), a drop is followed at no more than 0.6 u down a u, and the result is smoothed over 1.5 u to each side. Every look asks the one `AirPaths` that `Spells3D` holds: by record where it keeps one (`under`), by sim slot where it doesn't (`slot`). A shard that turns gets a new leg each time its heading changes, carried on from the unsmoothed line of the one before, so it neither jumps nor falls faster for being redrawn. A slot keeps the last two seconds of a missile's legs, so a rollback goes back to the leg of its tick; a new missile in the slot is known by where it is, and later on by the tick it runs out (a pierce or a parry changes that tick, and the owner, in mid-flight).
- **Glass** (`force-field.ts` `slopeAt`): the foot is the ground's weighted mean 1 u to each side along the wall and its joined neighbours, sunk by the steps' roughness so no tread shows a gap. It is cut at a ledge over 1.5 u, as the place's long glass already was. The place's glass itself is unchanged.
- **The seam** is laid in 0.25 u cells where the ground isn't level, one quad a stretch where it is.
- A standing wall's feet and seam are read once and kept (`lies`).

**Why.** Smoothing over a whole number of treads with raised-cosine weights cancels a stair exactly, so what's left is its slope. Along the line of flight, not all round the point, so a shot beside a terrace doesn't rise with it.

**Rejected.**
- Easing the height over time in each look: it lags behind on a long stair, and a rewind or a frozen frame would draw it differently.
- A smoothed copy of the height grid: shots and walls beside a ledge would be lifted by ground they never cross.

**Consequences.** A new projectile look takes its height from `AirPaths`, never from `heightAt`. Glass raised on a stair reads about 200 points of ground once, a few milliseconds in a software-drawn test page.

**Record.** [How it looks](../design/2026-12-24-shots-and-shields-follow-the-slope.md).
