---
status: accepted
date: 2026-12-30
topic: Sim and determinism
---
# The troll and the Cook are moved by their fight, and not by the enemies' own rules

**Context.** The last fight of "The supper bell" (`bell.ts`) has a troll who hits both sides and a Cook who climbs, hammers and rushes. `enemies.ts` knows one target at a time, on the other side.

**Decision.**
- Both are `passive`, `staged` bodies that `tickTroll` and `tickCook` walk with `wayNear`. Their health is kept in `w.bell.at`, and the body's is filled up again every step, so that a round's floor, a lid's share and a round that starts over need no exceptions in `hit.ts`.
- The gate is a wall of the place's own (`TERRAIN`) with three bodies in it for spells to meet; the largest loss of the three counts, so a wide spell isn't three.
- The shieldbearers keep to the tower until somebody is within 7.5 u of it, through `restAt`. As ordinary enemies they followed one wizard alone round the whole yard, and he never got to the legs.
- `BellSite` holds every place, so the land can put the fight at its own wall.

**Rejected.** Making the troll an ordinary enemy with a changing `target`: goblins would then have to be on the other side from it.

**Consequences.** Knock-back moves the Cook and never the troll. Whatever new hurts a body some other way than `hp` misses both.
