---
status: accepted
date: 2026-12-22
topic: Content pipeline
---
# A carved band is one more thing a retaining wall can wear, a panel to each bay

**Context.** [#255](https://github.com/magnevan/wizard-sim/issues/255) wants a relief band on the long wall above the ramp. That wall has pilasters, a string course and a cornice from the building code already, so the panels' places are there.

**Decision.** A scene asks for a band with a `frieze` object (`design`, `at`). `compile.py` `wall_friezes` checks the wall is tall enough and names the section; `kit-masonry.ts` `friezeBays` reads the bays the wall was really built with, and `building/frieze.ts` puts a framed panel in each, from the string course up to the cornice. The frame stands out less than a pilaster and is tucked behind it and behind the cornice, so no edge of it is seen open. A bay too narrow for a carving (under 2.2 m) stays plain. The panels follow each other left to right as seen from the foot, and start over on a longer wall.

A wall with a band has no blind arches (which would cut through it) and no vines. A wall can't have both a band and a [carved portal](2026-12-22-sun-portal.md), since both are drawn in the wall's one picture.

All eight spells are painted in one 2048 × 1024 sheet with one painted height map, as [building ornament is](2026-12-07-building-ornament-is-painted.md), so a band adds one material and one draw. The ramp hides the later panels bit by bit; they are built anyway, since each is only a couple of dozen triangles.

**Rejected.** One long picture across the whole wall: it would only fit this wall, and the pilasters would cut it.
