---
status: accepted
date: 2026-12-27
topic: 3D view
---
# The pass's cliffs are walls of whole crags, not one run of rock pressed into each straight

**Decision.** On the mountain pass a cliff face is made of the same four painted crags that stand on its open ground, laid shoulder to shoulder along the line's straights and merged into one mesh a face (`cragWall`, `world/kit-rocks.ts`). The chalk hills do the same with their own ([record](2026-12-27-chalk-in-its-own-rock.md)); the other lands keep `cliff-run`. The target is Astra's repaint of the game's own picture: crisp beds, all tilted one way, with a broken top.

- **Whole, closed stones, because the faces are low and bend every few metres.** A 26 u run was pressed into straights of 5 to 10 u. `cliff-run`'s crags bear that, tilted beds don't. A run of beds made for the purpose was tried first, whole and cut into halves, thirds and sixths with rounded ends. It still crumpled at bends, left its edge pieces hanging over the turf and read as draped cloth. With whole stones a bend is one stone beside another.
- **Big stones first.** The slim one goes only where nothing wider fits. With many slim ones the wall looked braided.
- **The tops go over the turf's line** (`WALL.top`) and the backs lie under it (`WALL.back`), or a dark strip of the floor's side shows along the whole cliff. Behind the line a stone is held down under the turf, so no corner of it comes up through the grass.
- **It runs on past its ends,** over the join with a low step. Heaps of fallen blocks hid that join before, and hung in the air beside the clean rock.
- **What shows between the stones is dark earth,** the colour of the steps' faces (`inLandRock`'s `soil`). It was near black slate, which read as a hole.
- **No shade map** (`cliffViews`) on the pass: it is drawn from one model's outline, and here there is none. The stones' own shadows do that work.
- **If the rocks aren't in,** the earth of the floor's side is all there is of a cliff. The pass no longer fetches `cliff-run` (2.7 MB).
