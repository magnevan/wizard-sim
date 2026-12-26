---
status: accepted
date: 2026-12-26
topic: 3D view
---
# Every point light in the game comes from one pool

**Context.** Magne hit "crazy lag spikes" from the ramp after the shield fight, past the burning Water well, to the guards' yard. three.js compiles a lit material's program for the number of lights that show. The shield fight's cart (`view3d/flame.ts`) carried a point light of its own, which showed from the moment the cart came. Everything the loading screen had compiled was then for one light too few: the whole map was compiled a second time, piece by piece, as it came into view. Holding newcomers back ([newcomers](2026-12-23-newcomers-wait-for-shaders.md)) doesn't help, because the map itself is never held back. The lessons' lanterns, the ice, the drum and the orderly had lights of their own too; `LATE_LIGHT` ([floors compiled once](2026-12-25-floors-compiled-once.md)) stood in for one of them a scene, and only while the floors compiled.

**Decision.**
- The spells' pool of eight lights (`view3d/fx/lights.ts`) is the only place that makes point lights for things in play. The world's own things ask it for light each frame with `glow(...)`: same place, colour, strength, reach and falloff as before. They are drawn after the spells, so theirs shows a frame later.
- `LATE_LIGHT`, its stand-in and `LATE_FLOORS` are gone: no light joins late, so the drum room's floors compile early too.
- `test/one-light-pool.test.ts` fails if any other file of the client makes a light. The exceptions are the sun and sky, and the lights wizards carry at night, which change only with a scene's hour, behind the loading screen.

**Measured** on the laptop (Radeon 780M, 1920x1200, a fresh browser), walking from the ramp to the guards' yard:

| | Before, first and last | After, the two between |
|---|---|---|
| Waiting for shaders | 130 s, 120 s | 6.0 s, 3.8 s |
| Longest freeze | 19.8 s, 15.5 s | 2.5 s, 2.5 s |
| Frames over 250 ms | 74, 88 | 39, 46 |

Through a dev server it was as bad as in a build. What is left is mostly another problem: a freeze of about a second every second or two while the ring of fire burns round the well ([#817](https://github.com/magnevan/wizard-sim/issues/817)).

**Rejected.**
- Keeping the cart's light in the scene for good, dark until needed: it works, but every lit pixel and every program carries it, and the next light someone adds brings the freezes back.
- Compiling everything for both counts at the load: twice the shaders, in a load that is already too long.

**Consequences.** Things in the world compete with spells for eight lights, and the dimmest lose. The cart (up to 19) and the lanterns' burst (160) are among the strongest; a lone lantern in a big fight can go dark.

**Record.** [Load-time thread](../../threads/load-time.md).
