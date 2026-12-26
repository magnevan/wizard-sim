---
status: accepted
date: 2026-12-26
topic: 3D view
---
# The fluid Water is drops that the air steers, not the air's own density

**Context.** Fire, frost, steam and life draw what the air carries as a volume (`view3d/fx/fluid.ts`). Water drawn that way failed three times with the user: "too slow and not like a stream", then an edge "too sharp", then "too much in a blob near the edges". A density on an 8 cm grid can only fade at its edge, as fog does; a real jet tears into strands and drops.

**Decision.** `view3d/fx/fluid-water.ts` keeps the solver's wind and drops the rest. Drops with a place and speed of their own, in a small pair of textures, fly by their weight; the wind only leans on them, bodies throw them back, the floor flattens or bounces them. A jet's drop is thrown on the arc that lands it at the spell's reach, and lives until it lands: drops that ran out of time in the air read as vanishing. It is drawn thinner and longer the further it has flown. They leave the hand thick here and thin there across the fan, by a noise that keeps changing, so what leaves together flies on as a strand. They are drawn stretched along their flight into a small picture of thickness, and that picture is cut at a level: where they lie close it is one sheet, further out strands, then single drops. White is for what is thrown up, torn or falling, and for some of the strands: froth, which the user asked for more of.

**Why.** The edge comes from where the drops are, so it tears by itself, bends with a turning caster and splashes off a body without a rule for each. It also costs less than the volume: no density to carry and no ray march (in a software renderer, 137 ms a frame against 210 for the fluid fire and 111 for today's water; not timed on a graphics card).

**Rejected.** A sharper cut or more noise on the density: that is what the first three versions were. Bending today's water sheet by the wind: it keeps a flat fan's outline and can't part round a body. A full particle fluid (SPH, FLIP): no compute shaders in WebGL2, and water in flight hardly pushes on itself.

**Known limits.** The drops know bodies, a flat floor and the wall that cuts a jet short (taken as square to the aim), but no other walls: a nova's drops fly through one. The drops don't know which cast they came from, so while one wizard's Water spray and nova overlap, the nova's fly past its edge, and letting the spray go then slows its last drops early. A place is kept from the box's low corner, since half floats are too coarse for the map's own coordinates; the fluid's sparks do the same now.
