---
status: accepted
date: 2026-12-21
topic: Visuals and deaths
---
# Glyph traps are carved element seals, bigger; orbitals are tiny swarming sparks

**Decision.** A Sigil glyph is a seal carved into the floor: thin sunken grooves, one figure per element (Fire a three-armed swirl in a broken ring, Lightning bolts in a hexagon, Cold a crystal in a diamond, Arcane a crooked rune with crescents, the rest in the same language), the element glowing and moving at the bottom of the cuts, a low sparse effect of the element rising out of them, and a faint mirage shimmer so it feels half an illusion. Charges show only as the glow's intensity: a one-charge glyph dims but stays alive. Glyphs are bigger: the trigger radius went from 0.8 to 1.2 u (`STRUCT.glyphRadius`), and a point glyph's seal fills it. Orbitals are tiny heads that zip round you on their own tilted, crossing paths with element trails (embers, crackling sparks, spray, wisps), each element moving its own way, and they lag and swing behind when you run (view only; strikes leave from a head). The orbit turns 0.38 a second in the sim (`STRUCT.orbitSpeed`, was 0.5), from the first pass of PR 388.

**Why.** Magne on the previous glyph: "it feels too much like flat clip art. Doesn't feel like it's really part of the world"; asked for glyphs "carved into the world, so they go deeper in the ground, and the base of the carvings is swirling with the element", then "kill the center part, have it just be carving, maybe add some variation, and ... display charges in some other way that's less on the nose", charges as "just the intensity of the effect? I don't want a one charge glyph to look broken", "it could also look a bit ethereal, like the glyph might be a bit of an illusion", "make the traps bigger, they're oddly small right now. And maybe we should have some effects protruding up as well?". On orbitals: "make the particles tiny, but have them zip around you quickly, and not in a flat plane ... leave a trail behind them ... have momentum that's more separate from the player". Each step was an Astra concept he approved before it was built.

**Rejected.** A thin violet line seal with the element as a picture in the middle (still clip art); a deep crater ("I didn't expect such a huge opening"); hairline cuts with a centre hole; dark spent grooves for charges (looked broken); orbitals framed in violet diamonds with icons (UI, not magic); one big orb per charge on a ring.

**Record.** Concepts and rounds: project files `astra/2026-12-21-sigil-devices/`. Code: `client/src/view3d/fx/sigil.ts` (glyphs), `sigil-orbit.ts` (orbitals). Replaces the glyph and orbital look in [the chalk diagram](2026-12-13-sigil-chalk-diagram.md); its turret and colour rule stand.
