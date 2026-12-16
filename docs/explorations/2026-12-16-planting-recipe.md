# Planting by recipe along the opening's walks (2026-12-16)

The paintovers (`/mnt/project-files/paintover/`) show the opening as a garden: trees in blossom and grass tufts where the walks meet the lawn, and climbers on the stone. Ours had open lawn with a few scattered groves. This page is the recipe for each stretch of the route: what grows there, how dense it is, and what has to stay clear. `tools/opening-paper-map/planting.py` lays a stretch by rule, and every stretch in the table marked built is: walk S, the north road, the bridge and ramp, the start court approach, the yard rim and the battery wall.

## Rules that hold everywhere

- **The camera looks north**, so the south side of a walk is the camera's side. Plants there stay low: flower drifts, lavender, and shrubs up to 1 m. Trees and tall shrubs go on the far (north) side, or well south of the walk, more than a screen away. A tree on the camera side would hide the wizards.
- **Walked ground stays clear.** Nothing is planted on a road, a flight, a building's ground, a yard or a grove. The rule only plants on the plateau's open meadow, and a plant's whole footprint, and 0.3 u round it, has to fit on it. Nothing goes in a built place's rectangle (the place plants its own ground), and a tree's crown stays clear of every building's walls.
- **Some spots stay open**: road crossings, and the end of a stretch that shows the next place (the yard's gate, the bridge tower, the battery's stack). A walker should see where the walk is going.
- **Density.** Trees go about every 9 u (one or two per screen width). Shrubs fill between the trees. Flower drifts go every 5 to 6 u in two bands, the verge and the meadow behind it. No long grass: painted into the ground it reads as a pale ghost (`kit.json` style `wall-foot`).
- **Kit pieces only.** Trees: `tree-cherry`, `tree-bloom`, `tree-birch`, `tree-wisteria` (grown), and `tree-oak`, `tree-pine`, `tree-blossom` (models, large: woods, not avenues). Shrubs: `bush-yellow`, `bush-lilac`, `bush-pink`, `bush-white`, `bush-gold`, `topiary`. Drifts: `lavender`, `meadow-flowers`. Climbers: `vine.ivy` and `vine.violet` through the `wall-foot` dress style. Beds: `flowerbed`, `flowerbed-long`.

## The stretches

| Stretch | What grows | Density | Keep clear |
|---|---|---|---|
| Start court approach (the garth inside the cloister's west gate, on walk S) — **built** | Formal, all in their own planters (nothing bare on the flags): a pair of `topiary` just inside the gate, centred on its opening, and a pair of `flowerbed` troughs facing the walk at the garth's east end; no trees in the court | Four pieces, mirrored about the gate's axis (world y −99) | The walk across the garth, the sundial, the gatehouse passage north to the cloister walk |
| North road (the start north past the halls) — **built** | Beds of white shrubs, lavender and meadow flowers along the hall's and the lodge's fronts, with a gap every 8 to 10 u. No tree fits between the halls and the road, so pairs of trees (`tree-cherry`, `tree-bloom`, `tree-birch`) stand up on the ward field's edge behind the hall, their crowns over its roof line | A pair every 19 u along the ward field's edge | The crossing with walk S; the back gate's flight and its landing; the hall's porch steps |
| District road, start to the drill yard (walk S) — **built** | North: groves of two or three small flowering trees (`tree-cherry`, `tree-bloom`, `tree-birch`) with shrubs at their feet; beds at the halls' feet. South (camera side): border drifts of lavender and white shrubs, feathered with meadow flowers | A grove tried every 8.5 u, its first tree 7.5 u out from the road's line, slid up to 8 u along it, set back up to 8 u or swapped for the smallest tree when there's no room; drifts 6 to 10 u long with 7 to 11 u of meadow between | The north road's crossing; the last 9 u before the yard's gate |
| Yard rim (round the drill yard) — **built** | Clusters of lilac, white shrubs and lavender on the meadow along the rim's paving; groves outside the rim on the north only, behind the ranges, their crowns over the yard's own ground; drifts on the south meadow | A rim cluster every 8 u at most; groves tried every 16 u; six drifts | The yard's gate from walk S, the rack by the armoury |
| Bridge and ramp (walk A at the gorge) — **built** | One `tree-wisteria` at each bridge head, north of the road; groves on the lawn north of the road past the tower; flower clusters (meadow flowers, lavender, white and pink shrubs) where the lawns meet the gorge's and the shore's cliff tops, and a few clumps on the lawn north of L04; vines on the bridge's faces and the cliffs as before (`wall-foot`) | Groves tried every 17 u; a cliff-top cluster every 7 u at most | The bridge deck and both ramps; the bridge tower (8 u round it); the lookout over the ramp |
| Battery wall (walk B's lawn run and the wall's foot) — **built** | `tree-birch` and `tree-oak` in the groves (`g-coast`, as before); a broken band of lavender, flower drifts and white shrubs about 3.4 u off the wall's foot (the ivy is the wall's own `wall-foot` dressing); small flower tufts (`meadow-flowers` only, no shrubs) scattered on the lawn, which the L03 repaint keeps open; nothing on the killing ground | Foot band in runs of 3 to 5 u with 6 u gaps; up to 8 tufts of 2 drifts, 10 u apart (16 drifts as laid) | The road to the south gate |

## Missing from the kit (listed, not built)

- **A hedge**: a clipped run of box or yew for the start court and the yard rim. There is no hedge piece, and a row of `topiary` cones isn't one.
- **A tree of avenue size between the grown and the model trees**: `tree-cherry` (5 m) is small, while `tree-oak` (9 m, 7 u across) is too big for a verge.
- **A low flowering border plant** (lady's mantle or catmint) to soften a road edge more thickly than a drift.

## Built

The start's and the yard's planting is laid into their own scenes (`sheet`: the place's id) by `python tools/opening-paper-map/planting.py`, run after `greybox.py`; the district's comes from `greybox.py` as before. A place's trees keep their crowns over the place's own ground. A formal garden's pieces (`formal`: set where the recipe puts them, mirrored across `mirror_at`) are only pieces in their own planter (`CONTAINED`: `topiary`, `flowerbed`, `flowerbed-long`), so they stand on the garth's flags by design; each is tested by its own turned box, and the whole set is laid or `planting.py` stops with the piece and why it does not fit.

Walk S, the north road, and the bridge and ramp. The two later stretches reuse the same rules, plus two more: **rims**, clusters of two to four low plants on the meadow just in from a cliff top, at most one every 7 u (a cluster where fewer than two fit is dropped whole), and **clumps**, the same clusters scattered over a lawn away from any edge. The hall-side beds on the north road break for a gap of lawn every 8 to 10 u. Every low plant is tested at the size it draws (a drift's flowers spill to about 2.2 u), so none reaches paving or hangs over a cliff top, and a tree's crown keeps clear of solid set pieces (the bridge tower) and of railed edges (balustrades, walls) as well as of buildings.

### Walk S, the start to the drill yard

`planting.py` holds the stretch: the road's line, the spots kept open (the north road's crossings, the yard's gate, the lodge's door) and three kinds of rule:

- **Groves (north).** Trees in twos and threes of mixed size (cherry, bloom and birch), with shrubs at their feet. Each group slides along the road until it finds room. The groups stand close to the road's edge, so their shade falls across the paving.
- **Borders (south, the camera's side).** Drifts of 3 to 6 touching plants, lavender and white shrubs mixed, hugging the road's edge for 6 to 10 u. The drifts are feathered behind and at their ends with meadow flowers, with 7 to 11 u of open meadow between them. There are no lone shrubs out in the lawn.
- **Beds (the halls' feet).** A narrow bed of low shrubs and flowers on the halls' own ground beside the road, clear of their walls and the lodge's door, in place of the bare dirt edge.

`greybox.py` adds what it lays to the district scene, so the opening picks it up when it is composed. The halls stand right at the road between x −36 and −12, so that part gets beds instead of trees. The start court's place covers the walk's east end, and a tree there would reach into the cloister or the lecture hall, so the groves stand west of the halls, three of them before the yard's gate.
