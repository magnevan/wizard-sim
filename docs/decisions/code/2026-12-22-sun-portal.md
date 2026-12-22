---
status: accepted
date: 2026-12-22
topic: Content pipeline
---
# Carved portals are built by the wall code to fit their bay, with all their carving in one picture

**Context.** [#256](https://github.com/magnevan/wizard-sim/issues/256) wants a grand carved door in the retaining wall at the ramps' foot. That wall already gets a plain painted door by rule ([walls dressed by rule](2026-12-18-walls-dressed-by-rule.md)).

**Decision.** A scene asks for one with a `portal` object (`design`, `at`). `compile.py` `wall_portals` checks it stands on a wall tall enough, over walked ground, and names the wall section; `kit-masonry.ts` puts it in that run's nearest bay between buttresses, scaled down whole if the bay is narrow or the wall low, and the plain door there gives way. `building/portal.ts` builds its stone (slab, pilasters, great arch, imposts, door moulding) from plain faces in the wall's own dressed stone, and the opening itself is the building code's.

The carving is painted, as [building ornament is](2026-12-07-building-ornament-is-painted.md): the leaf, the medallion, the laurel panels and the field over the door share one 1024 px picture with one painted height map, so a portal adds one material and one draw. Each painted face ends under or behind a moulding, so the painting's stone never meets the wall's along an open edge. The picture's teal is greener than it should look, because the golden grade pulls it to blue.

**Rejected.** The slab in upright strips: each face takes its own block tone, so the field over the door showed stripes. A made model: it wouldn't fit another bay, and its stone wouldn't match the wall's.
