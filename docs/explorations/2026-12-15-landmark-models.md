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

A second round placed ten of the other eleven as dressing (the lead's list):

| Model | Kit piece | Where |
|---|---|---|
| meadow-ruin | `setpiece.meadow-ruin` | the meadow under the battery's wall, beside walk B |
| wayside-shrine | `dress.wayside-shrine` | above the road down to the infirmary |
| standing-stone | `dress.standing-stone` | on the shore by walk B |
| mossy-log | `dress.mossy-log` | beside walk B's lawn run, clear of the planned ambush |
| cart, well-head, stone-bench, training-dummy | `dress.*` | the yard's upper paving and by its armoury, clear of the drill's markers |
| garth-sundial | `dress.garth-sundial` | the cloister garth |
| statue-founder | `dress.statue-founder` | the start court's north side, between the postings board and the bench machine, over the wizards' starts |

The meadow pieces stand 13 to 19 u off the walks, on meadow with room round them. The garth's southern rows (26 to 30 in `start.scene.json`) lie under the cloister's south range, so the sundial stands at row 24, in the open part. The cliff-rocks-sheet is still a source only: it needs splitting (`split_sheet.py`) before its rocks can be placed. The models: [models.jpg](../reference/meshy-batch-2026-12-15/models.jpg). In place (the battery, the start court, the bridge tower, the road beacon, the infirmary's stack, the battery's stack over its wall): [in-place.jpg](../reference/meshy-batch-2026-12-15/in-place.jpg); the dressing and the taller tower: [dressing.jpg](../reference/meshy-batch-2026-12-15/dressing.jpg).

**How.**
- The models came at 0.26 to 4.5 million triangles (40 to 175 MB), more than GitHub's 100 MB a file. `tools/kit/trim_src.py` welds them and decimates them to 200,000 triangles, keeping UVs and textures, before they are committed. The full originals stay in the project library (`landmarks/models/`).
- `fit.py` then fits each source to its kit piece, and `slim.py` shrinks it for the game.
- The batch's 20 calls (600 credits) are lines in [`tools/meshy/ledger.jsonl`](../../tools/meshy/ledger.jsonl).
- `fit.py` scales evenly, so the widest side binds. Some footprints grew so the models stand at their height: the postings board to 5 × 1.5 u, the bridge tower to 8 × 8 u and the stack to 9 × 9 u.
- The defence tower can't be wider than 4 × 4 u: wider, it would lap onto the wall behind it, and a set piece must stand wholly on one terrace. Fitted evenly, it was only about 2.5 m tall, under the 3 m wall. It is now 3.2 u across and stretched up to 3.6 m (`"stretch": true` in kit.json: `fit.py` fills the height on its own), so it stands over the wall.
- The ground wears bare round the foot of anything up to about 3 u across on the lawn, so the standing stone and the fallen log were left with grass growing right up to them, and looked dropped. A kit piece can now ask for that worn patch whatever its size (`"scuff": true`). Both pieces have it, and the log is a little bigger (5 × 1.5 u, 0.9 m), as it read as twigs at the game camera.
- The battery's well and the start court's bench machine replace their stand-in terraces (`t-well`, `t-bench`), so those cells are plain yard and court again.

**Open.**
- The bridge tower stands on the grass beside the bridge road, not over it.
