# The port to 3D (the game on the kit renderer, the pixel version retired)

Status: active; steps 0 to 2 built and merged; effects handed to [spell effects in 3D](spell-effects-3d.md); the swap done 2026-11-25 (the 3D game is `index.html`); the pixel game retired 2026-11-30; next: the help panel, room ambience beds, the sound check's clip miss, goblins in the court, rollback smoothing · Last touched: 2026-12-14
Record: [the plan](../explorations/2026-11-25-port-3d-plan.md) (decisions, height in a 2D sim, steps, the team, risks) · [decision](../decisions/log.md#2026-11-25-the-game-moves-to-the-3d-kit-renderer-the-map-editors-scenes-feed-the-sim-explorations2026-11-25-port-3d-planmd) · [fx spike](../explorations/2026-11-25-fx3d-spike.md) · [The Court in 3D](https://claude.ai/artifact/3dWPYc5ZxZqgrYfpksnegu) (step 0 review, `tools/port-3d-review/`) · [stylised 3D](../explorations/2026-11-23-stylised-3d.md) · [the courtyard on the kit](kit-courtyard.md) · [the map editor](map-editor.md) · [height](height.md)

## Where it stands

`index.html` (`main3d.ts`) runs the real game in 3D in the court (key 8), the infirmary and the practice ground (`#practice`, key 1): the sim's rooms made from the map editor's scenes (`tools/kit/room.py`), the kit batched and loaded per room, the game camera at 30 u (`view3d/camera3d.ts`), the live models (`view3d/bodies.ts`), the cut-out where a building hides a local wizard (`view3d/fade.ts`), the pixel HUD over the view (`view3d/hud3d.ts`), and every spell drawn: Fire, the Arcane beam, the Earth rock and the Cold ring as their tone pieces (`view3d/fx/`), everything else as its sim shape (`fx/standins.ts`). `?runes=1` gives runes in the court. The 3D effects lab is `cast3d.html`. No help panel yet. The pixel game (`classic.html`) and its labs are gone since 2026-11-30 ([decision](../decisions/design/2026-11-30-pixel-game-retired.md)); the sim's other rooms (the Sanctum, Survive, the battery, the yard, the terraces) wait for 3D scenes, and `scenarios.ts` offers each once it has one.

## Next

- [ ] **The help panel in 3D:** the pixel game's F1 panel (what the queued runes do, one row per gesture, live previews) went with it; `main3d.ts` has none, the Esc menu's Controls list stands in.
- [ ] **Room ambience beds** (and music): the pixel game's `audio/atmos.ts` went with it; the 3D page plays none yet ([#38](https://github.com/magnevan/wizard-sim/issues/38)).
- [ ] **The sound check's clip miss:** `npm run check:sound` on the 3D page fails one assertion in the bot fight (`#practice?ally=1`): "2 clips were asked for and missing"; the engine doesn't log which, so a load race and a real miss look the same ([#37](https://github.com/magnevan/wizard-sim/issues/37)).
- [ ] **Checks the pixel game took with it:** the scripted-run shot and the occlusion audit ([#39](https://github.com/magnevan/wizard-sim/issues/39)); route shots are back in 3D (`npm run shot:route`, 2026-12-14); `check:net` needs a GPU, but `check:net:headless` doesn't and every PR runs it ([#40](https://github.com/magnevan/wizard-sim/issues/40), [#124](https://github.com/magnevan/wizard-sim/issues/124)).
- [ ] **Spell effects, how (agreed with the user 2026-11-25):** four tone pieces here (Fire spray and floor, Arcane beam, Earth rock and impact, Cold nova), each concept → build → the user's verdict; then a spell-look guide from them and a critic calibrated on it; then a dedicated effects thread works through every family in batches, one review page per batch. Stand-ins keep the game playable meanwhile; the swap doesn't wait.
  - **Handed off 2026-11-25** to its own thread, [spell effects in 3D](spell-effects-3d.md) (the user: "everything looks a bit wrong still"); the verdicts and lessons are there. Below is the record of what this thread did.
  - [x] The four tone pieces, built and merged; on review as clips (`motion-*` on The Court in 3D). **Rule for the guide: no effect reads as a cluster of sprites; main bodies are meshes shaded in their shaders, particles only for sparks, embers and chips** (the user on the first built fire: "a very obvious cluster of opaque sprites").
    - Arcane beam, crisp (`fx/arcane.ts`, `fx/beam-strip.ts`): closest to its concept; impact a or b is the open question.
    - Cold ring, crisp and toned down (`fx/cold.ts`, the reusable `fx/nova-ring.ts`): may now be too quiet in the court.
    - Earth rock sized by runes (`fx/earth*.ts`, `rock-mesh.ts`, `dust-mesh.ts`): rock, chips and cracks work; the dust is flat, like stains.
    - Fire (`fx/fire-body.ts`, `fire-floor.ts`): one mesh now, but reads as pale cloth, not fire ([record](../explorations/2026-11-25-spell-concepts-fire.md)). Recommended: hand to the effects thread with one job, a painted flame texture moving through the mesh.
  - Then the spell-look guide and every other family: in [spell effects in 3D](spell-effects-3d.md).
- No art for the practice ground: it's a temporary space and keeps placeholder dummies (the user, 2026-11-25). Practice dummies and the straw goblin get made with the yard ([opening thread](opening.md)).
- [ ] Later: a profiling pass on the user's machine; an exploration of asset handling (streaming, levels of detail, keeping assets across sessions) rather than squeezing sizes.
- [ ] Agree scene markers (the `marker` object kind, already in `court.scene.json`) and re-running `room.py` on save with the map editor's session.
- [ ] Frame time left (18.8 ms on the user's machine after batching): the shadow pass on heavy Meshy pieces (shadow-only proxies), `FxStage`'s 4× MSAA HDR target (~3 ms), `buildKit` taking 4.4 s of each load. For the profiling pass.
- [ ] Rollback smoothing for bodies (`Bodies3D` has none; step 3).

## Done

- 2026-11-30 **The pixel game retired** (the user's call; [decision](../decisions/design/2026-11-30-pixel-game-retired.md)): `classic.html` and everything only it reached (`main.ts`, `view.ts`, the pixel `art/`, the help panel), the labs on the pixel renderer (the VFX Lab except the knob panel and scenes `cast3d` uses, the Model Viewer, `bodies3d`, the old `fx3d` fire lab), about 33 pixel scripts, pixi.js, and the Arena, tutorial and Academy rooms. `?selftest` (the golden replay in Chrome, `check:browser`) moved to the 3D page. The sim, maps, tests and hash trails of the Sanctum, Survive, the battery, the yard and the terraces stay; the Arena's portal ring stays as `DEFAULT_PORTALS`.

- 2026-11-25 **The swap:** `play3d.html` became `index.html`, the pixel game moved to `classic.html` (both built; the pixel checks load it through `scripts/serve.mjs` `BASE`). `check:net3d` (`net-e2e.mjs --3d --gpu`) plays a co-op match on the 3D game: host, join, a slow link, a reload and rejoin, the host moving the match to the practice ground, a hitch; on SwiftShader two 3D pages can't hold 60 ticks a second, so it runs on the GPU and loads the greybox court.

- 2026-11-25 step 2 merged: `p3d-cast` (every spell drawn as its sim shape, `?runes=1`, the 3D VFX Lab `cast3d.html`), `p3d-weight` (the kit batched: 2,616 → 438 draw calls, frame 30.7 → 18.8 ms; art loaded per room; no Pixi on the 3D page). Fire draws as stand-ins until rebuilt.

- 2026-11-25 step 0 reviewed ([decision](../decisions/log.md#2026-11-25-the-ports-step-0-reviewed-a-30-u-camera-the-cut-out-the-models-kept-fire-back-to-concept-art-toolsport-3d-review)): camera 30 u, the cut-out kept, the models kept, both fire looks rejected, the walk grid right. Merged `p3d-hud` (the pixel HUD, bars and edge arrows over the view) and `p3d-practice` (`play3d.html#practice`, key 1: a flat kit sandbox with dummies).

- 2026-11-25 step 0, four agents merged into `port-3d`: `p3d-map` (the court's room from its scene, `marker` objects, a court hash trail), `p3d-bodies` (`art/model-pose.ts` shared posing, `view3d/bodies.ts`), `p3d-fx` (`view3d/fx/`, `fx3d.html`, Fire two ways), `p3d-view` (`play3d.html`, `main3d.ts`, `View3D`, the camera, the fade). The user: bodies keep the pixel game's scale (wizard 2.7 u); the hat hiding the wizard's face at 46° is the intended look.
- 2026-11-25 `GameView` / `ViewCamera` (`client/src/game-view.ts`): the seam the loop, input and panels use; `WorldView` implements it
- 2026-11-25 the plan, from three code sweeps; the user's answers, and what a 2D sim does and doesn't rule out (height, knock-offs, bridges)
