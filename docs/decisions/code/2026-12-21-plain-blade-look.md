---
date: 2026-12-21
status: accepted
topic: 3D view
---
# The plain blade is drawn as light over the flame sword's prop

**Choice.** The plain blade (Sigil alone) keeps the sword's prop, so its rig, grips and swing clips, and `plainBlade` in `fx/weapons.ts` draws a gold blade with a white core over the steel, with a small rune turning at its guard. Sigil gets its own branch in the weapons' material (`fx/weapon-surface.ts`), which its conjuring, swing and hits use too. The light sits a little toward the camera so the steel under it can't show through.

**Why.** It swings with the sword's motion (`weaponKey`; its damage, reach and rhythm are its own, `blowKey`), so a second prop would be the same model to keep in step. Until now it was the dark flame sword with Arcane's pink sparks, so nothing told a partner which one you held.

**Gold, with an amber edge.** White or pale gold vanishes on the pale stone. The rune is the same gold, so the blade is one thing; Sigil's violet stays with the glyphs on the floor. It is turned to the camera, since square to the blade it read as a basket hilt.

**Rejected.** A modelled blade: Sigil conjures it out of nothing, and it should look drawn.
