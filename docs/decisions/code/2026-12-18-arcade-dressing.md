---
status: accepted
date: 2026-12-18
topic: Content pipeline
---
# An arcade's front is dressed by rule, from the buildings' own arcade geometry

**Context.** Magne asked for everyday dressing in the court (nothing festive). The Astra repaints (project files `court-dressing-2026-12-18/astra-*-pair.jpg`) put lemon trees in tubs and benches along the wings' arcade fronts, pots by the doors, a notice board by the library door and benches with lavender toward the square's corners. Placing them by hand in one scene would not carry to the next arcaded square, and dressing ran before buildings were compiled, so it knew nothing about them (it could even put a planter inside a building).

**Decision.**
- `compile.py` compiles the buildings before the dress rules. Each building's geometry (`buildings` in the compiled kit) now lists its ground-floor arcades (`arcades`: outer face `a` to `b` in u, outward normal `n`, pier middles and bays along it), worked out with the same `arcade_bays` that mirrors `arcade.ts`.
- Dressing keeps out of every building's ground footprint (all volumes but those standing higher), as it already did for set pieces.
- A new rule, `along: arcade` (kit.json style `court-everyday`, which extends `courtyard-formal`), stands a piece `out` m in front of every `every`-th pier, leaving the corner piers clear (the arcade's entrances). It takes turns between `put` (a lemon tree in a stone tub) and `seat` (a bench, scaled by `seat_scale`, its back to the arcade). The bay nearest a door marker (`door-*`, or `<place>--door-*` once composed) stays clear, and its two piers get `door_put`. The door named in `board` gets its piece (the postings board) at the next pier out. The piers next to the corners hold a group: a seat with an `end_put` (lavender urn) each side. Every piece still passes `ok_at` (ways, flights) and `fits` (flat ground, never leaves a wizard under PASS), and stays a door's way clear.
- The lemon tree is a code-grown `tree` recipe (`plant-citrus` in `kit-render.ts`) in a code-drawn stone planter box (`box`). The kit's square and round pots and `planter-box` read as flat dishes or slabs under a tree at this scale.
- `tintGroup` leaves grown plants alone (meshes marked `foliage` / `foliageProxy`). Cloning a card material for a tint drops its shader hooks, so a tinted planter drew its stem and no crown. That hit every tinted `dress.planter` on the map, not only the new tubs.

**Rejected.**
- Hand-placed pieces in `court.scene.json`: one-off, and lost when the wings move.
- Reading the arcade from the room's walk solids: they give piers but not which side faces the square, nor the bays.
- Tinting foliage by multiplying its material colour: the cards take their colour from the palette texture, so a tint would need its own palette row anyway.

**Consequences.** Any arcaded building in a place dressed with a style that has the rule gets the same treatment, so a new square needs only the style. The court's bench count roughly doubled, and the benches there are 1.3 times their kit size (seat_scale). Planters elsewhere that were tinted now show their plants.
