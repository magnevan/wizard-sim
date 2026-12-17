---
status: accepted
date: 2026-12-17
topic: Content pipeline
---
# Trodden earth only at a road's margins

**Context.** A weathered road (`tess_layout.py` WEAR['weathered']) breaks up in two ways. It frays along a lawn edge, and it has patches of trodden earth laid by 3.5 u noise anywhere on the floor. Some patches landed mid-road. At J-00 (sim 69,24), where the junction rule (code/2026-12-17-road-junction-fillets) had paved over a lawn island, one sat in the junction's centre and read as a dirt bowl. A junction's centre is the most walked, best kept paving.

**Decision.** WEAR['weathered'] takes `dirt_in` 2.5 u. Trodden earth is full within 2.5 u of the floor's edge (any edge: lawn, kerb, wall), fades out over `DIRT_FADE` 1 u further in, and is gone beyond that. The fray along the lawn and the few loose holes are unchanged. On the opening, weathered holes go from 2064 to 1597 of 25356 stones, and from 774 to 649 on the infirmary. Tested in `test_trodden_earth.py` on the laid opening.

**Why.** It is a rule on the material, so every weathered road on every map keeps a whole middle and worn margins, with nothing placed by hand. A path under 5 u wide is all margin and keeps all of its wear. The five stone styles (ruin, coast and the rest), the court's fraying cobble and the killing ground's worn lanes (`ground.wear`) don't use this parameter and are unchanged.

**Rejected.** Keying the patches to junctions alone: a dirt bowl mid-road reads just as wrong on a straight stretch.
