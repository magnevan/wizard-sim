---
status: accepted
date: 2026-12-31
topic: 3D view
---
# The Fire beam is a drawn jet, with live fluid only at its hit and behind a swing

**Context.** The Fire beam (Arcane + Fire) was a ray-marched volume of gas. The user wanted it to look cooler, picked the furnace jet from three painted directions, and then asked for the fluid ([the design record](../design/2026-12-31-fire-beam-furnace-jet.md)).

**Decision.**
- `view3d/fx/beam-jet.ts` draws the jet in two draws: a strip (white thread, torn sheath) and instanced ribbons of flame. Both and the fluid share one set of bursts, which the CPU works out with the shaders' own hash (`rnd`).
- It feeds the fluid (`BeamParts.air`) in boxes with a quarter of the usual cells (`FluidFlame` size `small`). The grid's size is a uniform, so both sizes share their shaders.
- **At the hit** the fire shoots on past both sides of a body. Where no body but the caster stands at the hit (`endsAtWall` in `arcane.ts`), a wall or a shield stopped it: the jet and the fluid both throw their fire back, and nothing shows on the far side. A hit that jumps more than 3 u goes to a second box, so the old fire burns out where it was.
- **Behind a swing** a third small box, with cells twice as wide, keeps the fire the beam was swung out of. It burns only while the beam's end sweeps faster than `TRAIL`.
- A beam's fire is torn along its flight (`Emit.torn`). How far it has flown is added up frame by frame for each fire: speed times the box's whole time would make the pattern jump with every change of speed, more the longer the box has burned.
- The small boxes come on top of `BOXES` and `TURNS`, but rest after 3 s, where the others go on for 7.
- `FireVolume` stays in `beam-fire.ts` for Fire as the lesser element on another's beam.

**Why.** Fluid all along the beam looked best, but the user asked whether it was worth its cost. Extra time a frame in the effects lab, drawn in software (800 x 450, five runes, one beam): fluid all along 519 ms over the bare jet, only at the hit 173; while swinging 511 and 287. Only the proportions carry over to a graphics card.

On the laptop (Radeon 780M, 1920 x 1080, mains), four wizards with five-rune beams (`bench/four-fire-beams*.json`), the old gas beam against this one, three runs each, mean ms a frame:

| | old | new |
|---|---|---|
| held on a target | 31.2, 30.6, 31.1 | 27.0, 26.6, 27.4 |
| swung | 32.0, 31.8, 31.9 | 28.9, 29.6, 44.1 |

So the jet with its fluid is about 4 ms faster than the gas it replaced when held, and about 2.5 ms when swung, if the last run is left out: there every pass on the graphics card took about 1.7 times as long, cause unknown. The fluid itself takes 3.8 ms held and 6.2 swung (again without that run) for all four, so the small boxes don't need to take turns.

**Rejected.** All fluid round a white thread: the beam lost its speed in a soft cloud. Fluid all along the jet: three times the cost at the hit. Fluid that only puffs up where it strikes: the user missed its momentum.

**Known limits.** Turrets' beams have the jet without the fluid. A swing's trail reaches 11.5 u out.
