# Meshy from a cloud session

Sessions on the user's machine use the hosted `meshy` MCP server ([record](../../docs/decisions/code/2026-12-07-meshy-hosted-mcp.md)). Cloud sessions can't sign in to it, so they call Meshy's v2 API with `meshy.py` ([record](../../docs/decisions/code/2026-12-14-meshy-api-from-cloud-sessions.md)).

**Set-up.** The `wizard-sim` environment holds the user's Meshy key as a network secret for `api.meshy.ai`, and allows `assets.meshy.ai` (downloads) and `docs.meshy.ai` (the API reference). The script never sees the key. Run `python3 tools/meshy/meshy.py balance` to check it works.

**Before any credits:** the user approves the picture and its cost ([making a place](../../docs/campaign/making-a-place.md#building-it-on-the-kit), step 4).

- `meshy.py image <picture> <out-dir>`: Meshy 7.1 with Meshy 7 textures, 30 credits, for set pieces and sheets. `--smart` (Smart Topology `meshy-t2.5`, about 15k triangles, 15 credits) for bodies that will be rigged; `--pose a-pose|t-pose` for a biped.
- `meshy.py rig <image-task> <out-dir> [--quadruped] [--height M]`: 5 credits, with walk and run. Bipeds get `skeleton_template: meshyrig`.
- `meshy.py animate <rig-task> <out-dir> <id,id,...>`: 3 credits per clip, up to 10 in one file. `meshy.py actions` lists the library (four-legged clips have `rig_type: quadruped`).
- `meshy.py get <task>` and `fetch <task> <out-dir>`: read a task, or download its files again while its links last.

Each create waits for the task and appends a line to `<out-dir>/ledger.jsonl`. Collect the lines into [`ledger.jsonl`](ledger.jsonl) here, adding `output`, so one file lists every call made from the cloud.

**`respace.py <sheet.png> <out.png> --expect N`** spreads a one-row Codex sheet so its objects stand at least 0.6 of the widest object's width apart, which keeps Meshy from fusing them. It's free; run it on every sheet before sending it.

The first batch made with these: [2026-12-14](../../docs/explorations/2026-12-14-meshy-batch.md).
