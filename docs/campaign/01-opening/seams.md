# The opening's seams

Every point where one place of the [district](district.md) hands over to the next: where it is, how high, and what it joins. A place built on one side of a seam must meet these numbers, so the place on the other side can be built separately and still join.

Positions are in game units, x east and y south, with the armillary at (0, 0), read from `tools/opening-paper-map/make.py`. Heights are in metres against the courtyard's gates. The courtyard's and the infirmary's seams are as built; every other height is a proposal for the grey walk to test.

| # | Seam | At (u) | Height | One side | Other side |
|---|---|---|---|---|---|
| 1 | The graduation court's walk | (10, −98) | 0 m | The start court | The north road |
| 2 | The yard's gate | (−62, −116) | 0 m | The drill yard | The lane to the north road |
| 3 | The courtyard's north gate | (0, −80) | 0 m | The courtyard | The north road |
| 4 | The back gate | (0, −150) | 0 m, rising to +4 m on the field | The north road | The ward line |
| 5 | The courtyard's main gate | (109, −47) | 0 m | The courtyard | The road to the infirmary, and the dry basin |
| 6 | The gorge path's gate | (57, −80) | 0 m | The courtyard | The path to the dry basin |
| 7 | The courtyard's west gate | (−95, −47) | 0 m | The courtyard | The harbor road |
| 8 | The infirmary's north gate | (260, −20) | −8.5 m | The road down from the main gate | The infirmary |
| 9 | The infirmary's east gate | (363, 55) | −8.5 m | The infirmary | The road up to the battery |
| 10 | The battery's south gate | (297, −178) | +6 m | The road up from the infirmary | The battery |
| 11 | The battery's west gate | (255, −196) | +6 m | The battery | The gorge bridge to the ward line |
| 12 | The stair top | (−148, −4) | 0 m | The harbor road | The stair down to the quay |
| 13 | The quay's north end | (−171, −1) | −12 m | The quay | The foot of the haul road, shut by snowy rocks |
| 14 | The haul road's top | (−216, −86) | 0 m | The quarry's bend | The west road to the west gate |

## Crossings inside a walk

These are not hand-overs between places, but a place built beside them has to meet them.

| Crossing | At (u) | Height | Note |
|---|---|---|---|
| The infirmary road's bridge over the gorge | (221, −59) | 0 m | New in the fourth drawing; walk A. The road stays level over the bridge and drops to the shore after it |
| The gorge bridge between the ward line and the battery | (201, −192) to (244, −192) | +4 m to +6 m | Walk C; the river is about 15 m below. The deck is level at +4 m; stairs at its east end climb to the battery's lawn, and [the banks are a rocky ravine](../../decisions/design/2026-12-23-ravine.md) |
| The Water well by [the dry basin](../../decisions/design/2026-12-23-the-dry-basin.md) | (206, −118) | 0 m | Where walk D ends and walk E begins |
| The stair's foot on the quay | (−148, 37) | −12 m | Walk E turns north here to the icehouse |

A seam's position and height change only on this page, and the places on both sides are checked in the same change.
