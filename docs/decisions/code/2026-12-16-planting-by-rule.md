---
status: accepted
date: 2026-12-16
topic: 3D view
---
# Plants along the walks are laid by rule in the district's generator

**Context.** The walks needed trees, shrubs and flowers along them (the paintovers), placed so they never block a walked path, hide the next place, or stand tall on the camera's side. The kit already had two ways to put plants down: `scatter` fills a whole terrace at a spacing (good for woods, blind to roads), and `dress` styles put pieces on sockets, at flights or along kerbs. Neither knows a walk's line or which side faces the camera.

**Decision.** `tools/opening-paper-map/planting.py` holds a recipe per stretch: the walk's line in the sheet's units, the spots kept open, and rules. Each rule sets a side (far, or near meaning the camera's side), an offset, a spacing, a jitter and the pieces to use. It lays ordinary `setpiece` objects only where a plant's whole footprint and 0.3 u round it are the plateau's open meadow, tested as the compiler draws the ground (terrace edges through the cells' mid-edges), not at lattice corners, which let bushes overhang the paving by about 0.15 u. It keeps out of every built place's rectangle in the world file (the district's stand-in ground there is replaced when the opening is composed) and keeps a tree's crown as the game grows it (lab/foliage.ts: about 1.37 times the recipe's radius, 1.29 for a birch; set pieces stand at scale 1) 0.5 u clear of every building's outline, which it gets from compile.py's own `buildings`. A grove spot without room slides along the road, steps back or takes the smallest tree before it is dropped, and trunks stand at least 0.6 times the two crowns apart, so crowns touch without fusing. `tools/kit/test_planting.py` checks all of it on the compiled opening. `greybox.py` calls it after the ground is painted and adds the objects to the district scene, so composing the opening picks them up like any other object. The recipe for every stretch is in [the exploration](../../explorations/2026-12-16-planting-recipe.md); only walk S, from the start to the yard, is built.

**Why.** The district scene is generated (`greybox.py --check` fails on hand edits), so plants placed by hand would be lost. Plants placed from the grid that greybox has just painted can't land on a road or a building's ground, whatever the stretch.

**Rejected.** A new compiler object kind (`plant-along`): it would have to go through the compiler, the editor and compose, for something only the district's generator needs today. Scatter on narrow verge terraces: it would need new terraces cut out of the plateau along every road, and it still can't tell the camera's side.
