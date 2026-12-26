---
status: accepted
supersedes: [code/2026-12-25-fluid-casts]
date: 2026-12-26
topic: 3D view
---
# Every spray is drawn by the fluid, and its boxes share their working grids

**Context.** The user made the fluid look the game's own ([record](../design/2026-12-26-fluid-spells-are-the-look.md)), so the painted sprays and the switch between the two went. Behind the switch only wizards had it, the first cast stuttered while its shaders loaded, and each box of air held some 60 MB.

**Decision.**
- `view3d/fx/fluid-casts.ts` draws every spray there is: wizards', turrets', goblin casters', the battery's lotus and the help panel's preview. It also draws the wizards' novas and bursts. `FireSpray` keeps only a spray's light, its glow or shade on the floor and its loose ash, flakes and beads; Life's has only the shade, made at its first cast so that nobody who never heals pays for it.
- Each element a caster has in the air gets its own box, because one box carries one kind of stuff: with a box to each caster, a Frost spray would wipe out the Fire nova before it. There are at most two boxes for every seat. A wizard's cast may take the box of a turret or a goblin, never the other way round.
- The grids that only matter inside one step (pressure, curl, the carry's two passes) are shared by all boxes, since boxes step one after the other. A box owns its wind and its heat, about 20 MB; the shared set is about 42 MB, once.
- One box is made with the effects and never thrown away. Its shaders stand in the scene while the loading screen compiles, then leave it. Kept, because three.js forgets a shader with the last material that uses it.
- The rehearsal behind the loading screen steps each kind only a few times: enough to warm it, where the whole of it took minutes in a software renderer.
- Mist from several casters is thinned only where they stand close together, and never below about half, so a goblin's frost can always be seen coming.
- A turret or the lotus blows from well over a goblin's head, so its jet falls as it goes, and the lotus's fire is drawn wider than a hand's: level and narrow, it passed over the group it burned. A turret's or goblin's mist is thicker, and its frost bluer, or one rune of it is lost on pale stone.
- The effects lab draws only the moments asked for, so it moves the air on every third step on the way there (`Spells3D.watchAir`).
- It follows the effects it stands in for, not the sim's events, so rollback, held casts and the rehearsal work as they did. It is look only: a frame that skips or repeats costs a glitch in the look, never a desync.

**Rejected.** One box shared by the party: they stand further apart than it is wide, and a bigger one means coarser fire for everybody. Keeping the painted sprays as a setting for weak machines: two looks to keep up, and the fluid ran no slower with four Fire casters on the user's laptop (35 to 43 ms a frame against 48 to 49, every pass waited on).

**Known limits.** A big nova needs coarser air, so setting one off clears what that caster's last spray of the same element left hanging. The air knows bodies but not walls, and its floor is flat at the caster's height. Geysers, stone bursts, patches' splashes, the lotus's close arc, Life's beam, and the fogs and fires on the floor still use the painted wave drawing (`fire-wave.ts`, `cold.ts`, `steam.ts`, `water.ts`, `life.ts`).
