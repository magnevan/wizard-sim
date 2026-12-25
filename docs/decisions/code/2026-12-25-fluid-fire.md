---
status: accepted
date: 2026-12-25
topic: 3D view
---
# The fluid fire is a second drawing of Fire, off until it is timed

**Context.** The user liked the fluid flamethrower, nova and burst of prototype 05 and chose to build them into the game behind a switch, timed with four wizards casting before they replace today's fire.

**Decision.**
- `?fluidfire=1` (Tune › URL options › Fluid fire) draws the wizards' Fire spray, nova and burst with the solver (`view3d/fx/fluid.ts`). `view3d/fx/fluid-fire.ts` gives each seat its own box of air, made the first time that seat casts Fire and in the scene only while something burns in it. Off, nothing is made.
- It follows the effects it stands in for instead of the sim's events: `FireSpray` and `FireWaves` keep their light, floor glow, ash and scorch, and leave out only their flames and smoke. So rollback, held casts and the rehearsal behind the loading screen work as they did.
- The solver has one home, in the game. The prototype's page imports it, with the elements the game doesn't draw yet.
- The grade draws the effects twice (its mask). The fluid's ray march is kept and reused the second time.

**Why.** The solver is look only, so a frame that skips or repeats costs a glitch in the fire, never a desync.

**Rejected.** One box shared by the party: wizards stand further apart than it is wide, and a bigger one means coarser fire for everybody.

**Known limits.** A big nova needs coarser air, so setting one off clears what that wizard’s last spray left hanging. The air knows bodies but not walls, and its floor is flat at the caster's height. Turrets, goblins, geysers and the lotus keep today's flames.
