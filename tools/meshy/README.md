# Meshy from a cloud session

Sessions on the user's machine use the hosted `meshy` MCP server ([record](../../docs/decisions/code/2026-12-07-meshy-hosted-mcp.md)). Cloud sessions can't sign in to it, so they call Meshy's v2 API with `meshy.py` ([record](../../docs/decisions/code/2026-12-14-meshy-api-from-cloud-sessions.md)).

**Set-up.** The `wizard-sim` environment holds the user's Meshy key as a network secret for `api.meshy.ai`, and allows `assets.meshy.ai` (downloads) and `docs.meshy.ai` (the API reference). The script never sees the key. Run `python3 tools/meshy/meshy.py balance` to check it works.

**Where downloads go:** give the out-dir as usual (`game/content/generated/meshy/kit-src/<place>/`): the ledger and thumbnail land there and are committed, and the models go to the same place in the shared sources folder outside git (`python tools/kit/sources.py` prints it). Of the models, only what the game loads (slimmed into `meshy/kit/`) is committed. why: [code/2026-12-16-source-meshes-outside-git](../../docs/decisions/code/2026-12-16-source-meshes-outside-git.md)

**Before any credits:** the user approves the picture and its cost ([making a place](../../docs/campaign/making-a-place.md#building-it-on-the-kit), step 4).

- `meshy.py image <picture> <out-dir> --of "<what it is>"`: refuses a building before anything is spent, since [those are made with the building system](../../docs/decisions/design/2026-12-26-buildings-from-the-building-system.md). Meshy 7.1 with Meshy 7 textures, 30 credits, for set pieces and sheets. `--smart` (Smart Topology `meshy-t2.5`, about 15k triangles, 15 credits) for bodies that will be rigged; `--pose a-pose|t-pose` for a biped.
- `meshy.py images <front> <back> [<more>] <out-dir> --of "<what it is>"`: 2 to 4 views of one thing as one Meshy 7.1 model, the front first; 30 credits too, and refuses buildings the same way. It gets the back of a body as drawn. No pose is asked for, so closed fists stay closed.
- `meshy.py rig <image-task | model.glb> <out-dir> [--quadruped] [--height M]`: 5 credits, with walk and run. A Meshy 7.1 model has over a million faces and is refused above 300,000: thin it with `slim.py --tris 20000 --tex 2048` and give the file. Bipeds get `skeleton_template: meshyrig`.
- `meshy.py animate <rig-task> <out-dir> <id,id,...>`: 3 credits per clip, up to 10 in one file. `meshy.py actions` lists the library (four-legged clips have `rig_type: quadruped`).
- `meshy.py motion <rig-task> <out-dir> <seconds> <prompt>`: a move from words, put on a rig, 6 credits. It always asks for the `swift` model: clips from the default, `prime`, may not be shown in the EU, the UK or South Korea, and the game's page is public.
- `meshy.py list [N]`: the newest tasks with their ids, among them the models made on Meshy's agent page (the `meshy-agent-model` skill). Those come in pairs, a bare shape and the textured model; fetch the one marked `textured`.
- `meshy.py get <task>` and `fetch <task> <out-dir>`: read a task, or download its files again while its links last. `fetch --rig` and `--move` take a rig or a move made on the agent page, by its id.

**Buildings are refused before anything is spent.** `meshy.py image` asks with `--of`; `hand-over.mjs` asks before it prints what to run and type on Meshy's agent page. `guard.mjs` is a Claude Code hook (`.claude/settings.json`) that checks every shell, browser and Meshy tool call, for whoever goes round those two: direct calls to the API, a script or message with no "Shows:" in a Chrome tab that was sent to meshy.ai, the hosted Meshy tools without `node tools/meshy/guard.mjs --shows "<what>"` first. It runs only in a session opened in the repo with the folder trusted, such as on the laptop. Cloud project threads don't run the repo's hooks (seen 2026-12-26). Tests: `node --test tools/meshy/guard.test.mjs`.

Each create appends a line to `<out-dir>/ledger.jsonl` before it waits (so a charge is on record even if the task or a download fails), then a second line with the result and the files it saved; waiting gives up after 30 minutes and `fetch` finishes the job. Collect the lines into [`ledger.jsonl`](ledger.jsonl) here, adding `output`, so one file lists every call made from the cloud.

**The 2026-12-14 lines name files as Meshy returned them, not as committed.** On commit, `animation.glb` became `clips.glb`, `rigged_character.glb` was dropped (the walk and run files carry the same rigged mesh; `fetch` gets it back while the links last), and each set piece's `<name>/model.glb` and `<name>/picture.png` became `<name>.glb` and `<name>-picture.png` beside the other pieces; `output` gives where each call's files are now.

**`slim.py <in.glb> <out.glb> [--tris 2000] [--tex 512]`** thins one model for the game: triangles, texture size, nothing else. It runs on `bpy` (set-up in `../sprites-3d/bpy-blender.sh`). Kit pieces go through `tools/kit/fit.py` instead.

**`respace.py <sheet.png> <out.png> --expect N`** spreads a one-row Codex sheet so its objects stand at least 0.6 of the widest object's width apart, which keeps Meshy from fusing them. It's free; run it on every sheet before sending it, and always pass `--expect` with the number of objects drawn: shapes under 0.2% of the picture are dropped as specks, so a small prop could vanish (the script lists what it drops). Needs Pillow, numpy and scipy (`pip install pillow numpy scipy`).

The first batch made with these: [2026-12-14](../../docs/explorations/2026-12-14-meshy-batch.md).
