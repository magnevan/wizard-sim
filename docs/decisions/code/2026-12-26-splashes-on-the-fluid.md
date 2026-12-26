---
status: accepted
date: 2026-12-26
topic: 3D view
---
# What goes off away from its caster gets its own box of air, two for each caster and element

**Context.** The fluid drew only what starts at a wizard's hands or feet ([record](2026-12-26-fluid-by-default.md)). A rock breaking, a geyser, a Stone burst and the element in an Arcane blast kept the old painted wave, and stood out beside the new sprays.

**Decision.**
- `FluidCasts.takes` accepts those waves too. Each burns in a box that stays where it went off, so the caster's own spray keeps its box. A caster has two such boxes for each element: a second splash elsewhere leaves the first its smoke, and a third takes over the older one. When both have only just gone off, the third is painted as before, so none goes missing.
- A Stone burst, and the Healing tremor, are a line of small rings in their own effects. The fluid draws the line as one burst out of a crack (`Blast.line`): it runs along the line as fast as the spines do and throws its flames up and a little to both sides, with ragged ends.
- A rock carrying Fire, Frost, Water or Steam breaks in such a box too (`missile-hit.ts`), as wide as its outer ring and centred with it. Its own look keeps the flight, the chunks, sparks, drops and embers, the light and the floor. The Steam ball also keeps its white-hot end; the Fireball doesn't, because its gas turns to a brown disc in the middle of the new flames.
- Water on yourself splashes in such a box, from the moment its bubble lands.
- The Steam cloud stays a marched fog (`zone-fog.ts`), with rolls and creases in its shading to match the fluid's steam. It lasts for seconds, and a box would cost the same every frame of it.
- The Healing tremor keeps a quarter of its leaves: with all of them the light couldn't be seen.

**Rejected.** A Stone burst as a very narrow fan: the fire was pushed along and piled up as a ball at the far end, wider than what it hits. A box for each small ring of the line: five or more boxes for one cast.

**Known limits.** The Steam ball no longer leaves its damp spot: it was drawn inside its painted blast, and came out as grain beside the new steam. A box costs the same to move whatever its size, for as long as its smoke hangs. A glyph's small rings stay painted, since a set of orbiting glyphs can set off several a second.
