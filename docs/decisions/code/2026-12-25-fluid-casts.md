---
status: superseded
superseded-by: [code/2026-12-26-fluid-by-default]
date: 2026-12-25
topic: 3D view
---
# The fluid spells are a second drawing of Fire, Frost, Steam, Water and Life, off until they are timed

**Context.** The user liked the fluid flamethrower, nova and burst of prototype 05 and chose to build them into the game behind a switch, timed with four wizards casting before they replace today's fire. They then called the fluid Fire, Frost and Steam "clear upgrades" and asked to bring more of them in together; Life, made golden, was approved a day later, and Water, drawn as drops, "probably beats today's".

**Decision.**
- `?fluidfx=1` (Tune › URL options › Fluid spells) draws the wizards' Fire, Frost, Steam, Water and Life sprays and novas, and all but Life's bursts, with the solver (`view3d/fx/fluid.ts`). Off, nothing is made.
- `view3d/fx/fluid-casts.ts` gives each element a wizard has in the air its own box of air, because one box carries one kind of stuff: with a box to each seat, a Frost spray would wipe out the Fire nova before it. A box whose air is still goes back to a pool, and out of memory after 20 seconds (some 60 MB each). The last one stays, and its shaders with it.
- It follows the effects it stands in for instead of the sim's events: `FireSpray`, `FireWaves`, `ColdNovas`, `SteamFx`, `WaterFx` and `LifeFx` keep their light and what they leave on the floor, and leave out only their flames, smoke, powder, steam and flying water. Frost keeps its ring of ice teeth and its flakes, Life's nova its leaves. So rollback, held casts and the rehearsal behind the loading screen work as they did.
- The solver has one home, in the game. The prototype's page imports it, with the elements the game doesn't draw yet.
- The grade draws the effects twice (its mask). The fluid's ray march is kept and reused the second time.

**Why.** The solver is look only, so a frame that skips or repeats costs a glitch in the look, never a desync.

**Rejected.** One box shared by the party: wizards stand further apart than it is wide, and a bigger one means coarser fire for everybody.

**Known limits.** A big nova needs coarser air, so setting one off clears what that wizard's last spray of the same element left hanging. The air knows bodies but not walls, and its floor is flat at the caster's height. Turrets, goblins, geysers, stone bursts, the lotus, Life's beam and palm, and the fogs and fires on the floor keep today's look.
