---
status: accepted
date: 2026-12-17
topic: Content pipeline
---
# Road junctions are rounded by rule

**Context.** The opening's roads are painted on the greybox grid as straight 4-cell lines (`greybox.py` ROADS). Where two lines meet at a shallow angle they leave a lawn wedge between the legs whose tip is one or two cells wide. The paving fray and wear then eat that sliver, and it reads as a mud island (audit line A-08, sim (69,20)). Inside corners where legs meet are sharp notches.

**Decision.** After the roads are painted, `greybox.py` runs `fillet` (`tools/kit/road_fillet.py`): a morphological closing of the road cells by a disc of radius 3 cells (6 u at greybox scale), painted only over open lawn (`A`). Inside corners get a curved fillet. A lawn tip narrower than about 2r between two legs is paved back until the island is wide enough to hold turf, so it ends in a rounded nose. Tested in `test_road_fillet.py`.

**Why.** The road network keeps growing as lines in the generator, and every new junction is rounded with nothing placed by hand. Shore roads, flight pads and later paints keep their own shapes, because the closing runs only on `R` over `A`.

**Rejected.** Widening or hand-editing the islands in the scene: `district.scene.json` is generated, so the next greybox run would undo it, and the next map would repeat the flaw. A wear-only fix (no fray on thin lawn) would keep a grass sliver that is too thin to read as a planted island.
