# The slice's landmark models, in place of their stand-ins (2026-12-15)

**Question** (the map lead): slim the twenty Meshy models made for the slice, keep them as sources, and put nine of them in place of the stand-ins at the battery, the start court and on the walks.

**Answer.** All twenty are kept as trimmed sources in `game/content/generated/meshy/kit-src/opening/`, and nine stand in the slice now:

| Model | Kit piece | Where | Size in game |
|---|---|---|---|
| battery-defence-tower | `setpiece.defence-tower` | the battery's four defences | 4 × 4 u, 4.1 u tall |
| battery-flame-head | drawn by `view3d/battery.ts` | on each defence tower, turning to its driver's aim | 3.9 × 2.6 u |
| battery-well | `setpiece.battery-well` | the well that feeds the defences | 3.5 u round, 3.3 u tall |
| battery-stack | `setpiece.battery-stack` | the battery's stack and the infirmary's | 9 × 9 u, 23 u tall |
| spiked-barricade | `dress.spiked-barricade`, drawn by `view3d/battery.ts` | at the stakes past the wall | 1.7 × 0.8 u |
| bench-machine | `setpiece.bench-machine` | the start court | 4.5 × 1.5 u |
| postings-board | `setpiece.postings-board` | the start court | 4.4 × 1.5 u, 4.2 u tall |
| bridge-tower | `setpiece.bridge-tower` | at the gorge bridge (walk A) | 8 × 8 u, 24 u tall |
| road-beacon | `setpiece.road-beacon` | at the bend of walk B | 3 u round, 7.8 u tall |

The other eleven (cart, cliff-rocks-sheet, garth-sundial, meadow-ruin, mossy-log, standing-stone, statue-founder, stone-bench, training-dummy, wayside-shrine, well-head) are sources only, with no kit piece yet. The models: [models.jpg](../reference/meshy-batch-2026-12-15/models.jpg). In place (the battery, the start court, the bridge tower, the road beacon, the infirmary's stack, the battery's stack over its wall): [in-place.jpg](../reference/meshy-batch-2026-12-15/in-place.jpg).

**How.**
- The models came at 0.26 to 4.5 million triangles (40 to 175 MB), more than GitHub's 100 MB a file. `tools/kit/trim_src.py` welds them and decimates them to 200,000 triangles, keeping UVs and textures, before they are committed. The full originals stay in the project library (`landmarks/models/`).
- `fit.py` then fits each source to its kit piece, and `slim.py` shrinks it for the game.
- The batch's 20 calls (600 credits) are lines in [`tools/meshy/ledger.jsonl`](../../tools/meshy/ledger.jsonl).
- `fit.py` scales evenly, so the widest side binds. Some footprints grew so the models stand at their height: the postings board to 5 × 1.5 u, the bridge tower to 8 × 8 u and the stack to 9 × 9 u.
- The battery's well and the start court's bench machine replace their stand-in terraces (`t-well`, `t-bench`), so those cells are plain yard and court again.

**Open.**
- The defence tower can't grow past 4 × 4 u: a wider tower would lap onto the wall behind it, and compile requires a set piece to stand wholly on one terrace. At that width it is about 2.5 m tall, lower than the 3 m wall. Its flame head still clears the wall top (see the stills), but a taller, narrower tower would read better.
- The bridge tower stands on the grass beside the bridge road, not over it.
