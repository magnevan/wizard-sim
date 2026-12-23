---
status: accepted
date: 2026-12-23
topic: Sim and determinism
---
# Your own force field never hides a target; a walled-off brute slams the wall

**Area:** `game/packages/sim/src/effects.ts` (`clearLine`, `clearTo`, `jumpTarget`), `enemies.ts` (`wallInReach`, `slamWave`)

## What

- The line-of-sight check behind sprays, arcs, forks and Lightning's jumps now takes the caster's team, as `clipRay` already did for beams and for how far a spray reaches. Before, the flames were drawn through your own shield but whoever stood behind it was skipped.
- An enemy with no way to its target attacks a wall within reach. A brute did that by slamming the spot its target stood on, however far, so it hit from any range. Out of its own reach it now aims the circle at the wall's nearest point.
- A slam aimed at a force field batters the one segment it lands on, like a goblin's blow (`CASTING.barrierBlow`). Before, a slam broke only rock and ice.

- A swung blade's pass-over hit (`blows.ts` `passedOver`) had the same gap and takes the team too.

## Trade-offs

- A circle centred on a wall still reaches `slamRadius` past it, so standing right behind the wall is not safe. That is the brute's answer to walls, and it is telegraphed.
- It is the nearest wall in reach, as for every enemy that batters, the room's rock included: beside a cliff a slam can be wasted on it, though the circle still breaks a cast wall it covers.
- One segment, not every one in the circle: a five-segment arc would otherwise pay five blows' Concentration for one slam.

Magne's playtest notes, 2026-12-23: "Flame spray doesn't always go through shields", "Brute infinite range when unable to move".
