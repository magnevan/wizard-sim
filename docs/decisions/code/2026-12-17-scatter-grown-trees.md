---
status: accepted
date: 2026-12-17
topic: Content pipeline
---
# Scattered grown trees keep the planting recipe's room

**Context.** The coast road groves (`g-coast`, a `scatter` in `greybox.py`) still used the old modelled oak and pine. Every other planting on the opening uses the grown tree family (birch, cherry, bloom), so these groves looked out of place. A scatter lays its pieces on a jittered grid, 3.5 u apart. That suited the small modelled trees, but grown crowns reach 4.5 u and would fuse into one blob.

**Decision.** `g-coast` now scatters birch, cherry, bloom and yellow bushes. In `compile.py`, a scatter keeps a grown tree only when its trunk stands at least 0.6 of the two crowns away from every other tree of that scatter: the planting recipe's rule, so crowns touch but never fuse. A spot too tight for the chosen tree takes the smallest tree in the list instead, and a spot too tight for that stays empty (`tree_reach`, `test_scatter_crowns.py`).

**Why.** The rule sits in the scatter, so any later woods or grove laid as a scatter with grown trees is spaced the same way, with nothing placed by hand. Modelled pieces and bushes keep the plain grid.

**Rejected.** Turning the groves into a `planting.py` stretch. The groves are discs round the coast road, not a line along it, and the stretch rules are built along a walk's line.

**Consequences.** The groves go from 68 trees (36 birch, 17 oak, 15 pine) to 30 grown trees and 16 bushes. Other scatters (the court's woods, the infirmary's cove tufts) don't use grown trees, so they are unchanged.
