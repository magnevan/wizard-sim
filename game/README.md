# game/

The real game, after the design phase. The stack is in `docs/decisions/` (2026-11-04: Engine stack): **our own deterministic TypeScript sim, Electron for Steam later**, drawn in 3D with three.js since the port of 2026-11-25 (the PixiJS pixel game it replaced was deleted on 2026-11-30; git history has it). Online play runs rollback netcode (`RollbackSession`, a 2-tick input delay) over WebRTC; the decision began as "lockstep first" and moved to rollback on 2026-11-04 (`docs/decisions/`: "Netcode is rollback"). The research behind the stack is in `docs/explorations/2026-11-04-engine-options.md`. The game is public at https://magnevan.github.io/wizard-sim/.

## Run

```sh
cd game
npm install
npm run dev            # http://localhost:5187: the dev landing page (scenarios, lab links); http://localhost:5187/#practice or any ?query is the game in 3D (index.html). Hold LMB to walk, QWER ASDFG elements, RMB to Force cast, Esc to clear (empty queue: the menu); ?runes=1 gives runes in the court
npm run dev:lan        # the same, reachable from other machines on the network (for a second player)
npm run check          # typecheck all packages + every test (sim determinism, rules sync, purity)
npm run check:browser  # build, then run the golden replay in headless Chrome; its hash must match node's
npm run check:net      # build, then two headless pages host, join and play a co-op match, then over a
                       # simulated slow link, then one reloads and rejoins (BroadcastChannel); on the real GPU (--gpu), so it needs one
npm run check:net:headless  # the same check with the 3D view never drawn (?norender=1): no GPU, software GL, about a minute after
                       # the build; every PR runs it (.github/workflows/net-check.yml)
npm run check:menu     # build, then the Esc menu in headless Chrome: Esc opens / pauses / clears / closes, hosting and
                       # switching the scenario from the keyboard; screenshots in shots/ (--out dir)
npm run check:report   # build, then the F8 report box in headless Chrome (in the infirmary): it pauses, typing stays in it (from the first key, while it loads), Enter opens the issue
npm run servers        # the local game servers across all worktrees: port, worktree, clients; kill and start (tools/servers/)
npm run check:sound    # build, then in headless Chrome: every sound of the Sound Gallery rendered offline through the game's audio graph (none
                       # silent or clipping, the variations really differ), then the game: sound starts on input, clips load, voices play,
                       # volumes persist, it runs with ?sound=0 and with no Web Audio; levels and screenshots in shots/
npm run audio:bank     # after changing content/audio: cuts and tunes the sample bank with local ffmpeg
npm run sound-gallery  # after changing the audio code or the bank: rebuilds tools/sound-gallery/engine.js and bank.js
npm run check:webrtc   # the same as check:net over real WebRTC (needs internet: PeerJS's public signalling server)
npm run check:net3d    # the same as check:net (kept as a name)
npm run shot:3d        # headless shots of the 3D game (scripts/play3d-shot.mjs: ?shot= scenes)
npm run film:walks -- --gpu   # the opening's grey walk as walked: a frame every ~22 u along each of the seven walks (scripts/walk-film.mjs; --only S,A; shots/walk-film)
npm run film:walks -- --warm --only S --frames 3-5   # the same through the warm render server: the room stays loaded between runs (Renders, below)
npm run render:serve   # that server by hand (scripts/render-server.mjs; film:walks --warm starts it for you)
npm run clip:fade -- shots/fade.mp4 --from -60,-49 --to -125,-49 --gpu   # two wizards walking a line, to judge what fades out of their way (scripts/fade-clip.mjs)
npm run shot:route -- --room court --spots spots.json   # play-size shots along a place's journey, for the flow critic (after
                       # npm run build; spots from tools/place-plans/journey_spots.py --room; scripts/route-shots.mjs's head)
node scripts/foliage-shot.mjs out.png --q "floor=cobble"   # (--frames 60 --dt 0.1 films the wind) the foliage lab (foliage.html: plants grown in code, lab/foliage.ts) from a dev server on port 5197
npm run shot:lab -- out 32,26 --query "layout=patch-b"   # a lab page (--page kit3d, the default) from the dev server, one shot per x,y (shots/lab)
npm run fx-sheet -- "fire,fire,fire,fire,fire/place" --t 0.1,1.5,4   # a 3D effect frozen at each moment, one labelled sheet per job (shots/fx;
                       # several jobs, --off floor.gas, --clip 3 for an mp4 and its frame sheet, --tiles; scripts/fx-sheet.mjs's head)
npm run fx-serve       # keep its lab server up (port 5199, HMR off), so each fx-sheet run takes seconds
npm run probe -- tools/example.probe.ts   # a quick sim probe with console.log shown (any *.probe.ts; vitest.probe.config.ts)
npm run edit-replace -- edits.json        # exact old -> new edits from a JSON list, all or none (scripts/edit-replace.mjs)
npm run move-decls -- a.ts b.ts X,Y       # move top-level declarations between modules, fixing every import (scripts/move-decls.mjs)
npm run fps:lab -- 10  # a lab page's frame rate on the real GPU, headed Chrome (--page, --query); the page must animate and walk on WASD
npm run preview        # serve the last build (vite preview)
npm run artifact       # build + package artifact/ for a claude.ai link
npm run sync-rules     # after a rules change in tools/spell-atlas/rules-d.js
npm run content:build  # after editing the maps (content/maps, LDtk): compile them into packages/sim/src/rooms.gen.ts
npm run content:check  # the maps: LDtk schema, references, spawns clear of rock and reachable, rooms.gen.ts up to date
                       # (npm run check runs it too, as a test)
npm run content -- list                        # each room: size, hash, rock walls, entities
npm run content -- grid survive [--entities]   # a room's Terrain layer as text rows ('.' floor, '#' rock)
npm run content -- grid survive --write f.txt  # write edited rows back into the level file ('-' for stdin)
npm run audit          # inert additions in play: every queue of up to 3 runes cast every way, an added element
                       # that changes nothing is listed -> tools/audit-report.json (the Atlas audits check the rules text)
npm run scaling        # rune scaling: every form x cast at 1-5 runes, and every second rune -> tools/scaling-report.json
npm run balance        # the balance harness: measures every common spell and bot wave runs -> tools/balance-report.json
npm run balance:weapons # every weapon's Strike, Heavy and Sweep spammed vs the same element's spell, 10 s and 30 s -> tools/weapon-dps-report.json
npm run perf:3d        # build, then the 3D page's weight (scripts/perf3d.mjs; --gpu for the real GPU): draw calls, triangles,
                       # frame ms, first-load MB, time to the built scene, dist/ MB, and a shot -> shots/port-3d/weight/
npm run frame-cost -- district opening   # what a frame costs at fixed spots of a room on the real GPU (scripts/frame-cost.mjs): nodes
                       # walked and updated, draw calls, triangles, script ms, frame ms, fps -> shots/frame-cost/<room>.json;
                       # --shots saves each spot's picture; npm run check:frame-cost holds the counts to
                       # scripts/frame-cost.budget.json (SwiftShader, as CI runs it), per category too; --write sets new budgets;
                       # --by-category prints each spot's categories; --cost measures each category's ms there (real GPU, ~1 min a spot)
                       # --walks S,A,B --paths p.json: the spots are the walks' points (walk_check.py --paths), not held to budgets;
                       # --skip A-07,... leaves some out, --cost-at S-06,... measures --cost at only those
npm run fade-cost -- --soft --out a.json   # the camera fader's own ms a frame at the opening's pins (scripts/fade-cost.mjs, needs
                       # npm run build) and what it fades there: run before and after a fader change, compare the files
npm run profile -- court-horde --warm   # play a benchmark (bench/) on the real GPU, profiled: where each frame's ms go
                       # -> shots/profile/<bench>/<label>.json + .html; --cpuprof, --trace, --compare a.json b.json (Profiling, below)
```

One-off scripts with no npm entry (run after `npm run build`; each prints its usage in its first lines):
- **Clips:** `node scripts/clip-paths.mjs <file.glb> [clip]` prints where a clip moves the hands, chest and hips in the body's own frame (forward, up, side; the chest's turn; which way the right hand travels), to check that a bought clip does what its prompt said before it goes in.
- **Performance:** `perf-sim` (sim timing in node), `gpu-info` (which GPU a `--gpu` perf run used).

### Plant bench

From `game/`, run `npm run bench:plants -- --cluster bank --modes cards,nearest --shots still,close --time`.
The script starts or reuses Vite. JPEGs, labelled comparisons and timing.json go under `shots/bench/` or `--out <dir>`.
Add `pan,pull,wind,sun,night,walk` to the shot list for 30 fps frames and MP4s (requires ffmpeg).
Use `--size 1920x1200 --shade full` for the defaults. Windows uses hardware by default. Elsewhere pass `--gpu` for hardware.
SwiftShader is useful for pictures only. Timing differences are A minus B in ms, with GPU null when unavailable.

With `npm run dev`, open `/plants.html?cluster=all&split=1&modeB=nearest`. M cycles modes, S cycles shading.
Choose `bank`, `tree`, `shrubs` or `deep` to isolate a cluster, or `a03`: every grown plant in view at the opening's walk point A-03, at the game's camera height, under the opening's light.
Add `?light=game` to put that light (golden sun, clouds, leaf and contact shade, soft shadow) on the other clusters; without it they have the lab's plain light, which costs far less than the game's. Set `?focus=bank&view=8` (any cluster) to close in on one cluster in the group.
Use `?motion=sun&t=2` to freeze a clip, `?walk=1` for the wizard or `?overdraw=1` for additive card coverage.
In the console, `await window.plantBench.measure({modes:['cards','nearest']})` measures whole frames without the split.
Sprite and hybrid currently display cards.

### Renders: stills from a cloud session

A cloud container draws with SwiftShader, Chrome's CPU renderer, so a still of the opening costs seconds a draw, and a cold run first starts a dev server and Chrome and loads the room (about 2 min for `opening`). `scripts/walk-film.mjs` is the tool builders film with; how to keep it quick (measured on 2026-12-17: ten stills of walk S took 583 s before, 229 s warm; one changed still about 23 s warm):

- **Keep it warm:** `--warm` sends the job to this worktree's render server (`scripts/render-server.mjs`) and starts it in the background if none answers. Its first run loads the room as usual; later runs skip the load. An edit to code or content reloads its page by itself (the dev server's reload), and a job waits for that load. It serves one worktree (its port comes from the worktree's path, or `RENDER_PORT`), holds one of the two render slots, and exits after 30 idle minutes (log: `shots/render-server.log`; `curl -X POST 127.0.0.1:<port>/stop` stops it).
- **Wait by blocking:** the call returns when the frames are written. Run it in the foreground with a timeout up to 10 min; a longer batch runs in the background and you end the turn (you are told when it exits). Never `sleep` and check a log.
- **Film only what changed:** `--only S,A` (walks), `--frames 3,7-9` (frames of each walk by number), `--at x,y,deg;x,y,deg` (any sim points). A full re-film is for milestones.
- **Draft size, opt-in:** `--draft` films 960x540, captioned DRAFT, about 2.5 times as fast (ten stills of S: 92 s warm). For placement and layout loops only: judging the look (texture, light, colour, edges) and anything sent to the lead or the user stays at the full-HD default.
- **Scene subset, opt-in:** `--near [margin]` builds only the kit pieces within margin u (default 40) of the frames' points (`?kitnear=`). It loads in about 105 s instead of 130 but draws about as fast; what stands outside the box is missing, shadows too. For a quick check of one spot on a cold run, not for look checks.
- **Paths:** walk_check.py's paths are kept (by the district room file, the sheet and `--every`), so only a changed room pays its 24 s again.
- **Settle:** each still is one draw (`--settle 1`): the ground cache bakes the whole view and the wall fades land whole in that draw. Stills of one spot still differ a little run to run, because the cloud shadows and the wind move with the clock. why: code/2026-12-17-one-draw-stills
- On the laptop, `--gpu` films on its GPU, far faster; `--warm --gpu` works the same there.

### Profiling: finding what drops frames

Three tools, one set of marks. Code marks its parts with `prof.begin('name')` / `prof.end()` (`packages/client/src/profiler.ts`; they nest, and cost nothing while the profiler is off), GPU passes with `prof.gpuBegin` / `gpuEnd` (WebGL2 timer queries), and per-frame numbers with `prof.count`. Marked now: the frame loop (`menu`, `sim` › `input` / `step` / `view` / `panels`, `draw`), each phase of `View3D.draw` (camera, bodies, spells, fader, grass pushers, kit, ground bake, render, hud, sound), each spell effect's update in `Spells3D.frame`, and the render passes (`world`, which includes the shadow map, `effects`, `haze`, `output`) on the CPU and the GPU. Counters: bodies, enemies, events, draw calls, triangles, shader programs, geometries, textures, heap. To see a part of its own, mark it.

- **F7, the Profile panel** (or `?prof=1`, Tune › URL options › Open Profile): live, while you play. The last 300 frames stacked by part against the 16.7 ms line with the GPU passes as a line, each part's self time, and the worst frames with a guess at why: the part that grew, shader programs compiled (a first-use hitch), the heap falling (a garbage collection), several sim steps in one frame (catching up), or many unrelated parts slow at once (the machine stalled: not this code). Its **Census** tab says what is in the frame by category (`packages/client/src/census.ts`): scene nodes walked and matrices recomputed (the whole map's), objects in view, draw calls and triangles (one frame's, the shadow pass included), once a second. A new builder tags its root group with `tag(group, category)`; frame-cost `--check` fails when over 2% of the walked nodes have no category. Its **Spots** tab pins the split, the census and the costs measured where you stand, and compares pins side by side against a baseline (kept in the browser across reloads, so pin, switch branch, reload and pin again; Export JSON saves them).
- **Benchmarks** (`bench/*.json`, `packages/client/src/bench.ts`): a stretch of play to run again and again. *Scripted* ones name a room, setup ops and per-tick ops (`place`, `spawn`, `keep` a number of enemies topped up, `hold`, `god`, `wave`) and the spells each seat casts over and over (`casts`, demo.ts's notation); they survive sim changes. *Recorded* ones come from the panel's **Record** button: the world's snapshot and every tick's inputs, with a keyframe wherever a cheat changed the world between steps. They download as `bench-<room>-<time>.json`; put the ones worth keeping in `bench/`. A recording stops loading when the sim's state changes shape, and says from which tick it plays differently when a rule changed since. Shipped: `court-idle` (the scene alone), `court-horde` (four wizards cycling spells at 20 goblins), `practice-brawl`.
- **`npm run profile -- <bench> [...]`** (`scripts/profile.mjs`) plays them in headless Chrome on the real GPU at 1920 x 1080, one tick a frame with the view on the sim's clock (every run draws the same frames) and the GPU waited on at each frame's end (`gpu wait`), so a frame's time is whole. It prints the summary and writes `shots/profile/<bench>/<label>.json` and a report, `<label>.html`: the run's frames stacked by part, enemies and draw calls under them, thumbnails, the parts table, the GPU passes, the worst frames. `--warm` plays it once untimed first (shaders compiled; leave it off to see first-use hitches). `--cpuprof` adds a sampling profile and prints the heaviest functions mapped to their source files: the sim's own functions show there (the sim stays free of the profiler's marks). `--trace` writes a Chrome trace with the marks on its Timings track. `--query "scale=0.5"` tries display options. The label defaults to the commit; run a bench before and after a change, then `npm run profile -- --compare a.json b.json` lists each part's change. It builds its own unminified client into `shots/profile/build` (`--nobuild` reuses it).

Reading the numbers: when the GPU falls behind, the driver makes the CPU wait inside whichever call comes next (usually `draw/render/world/colour pass`), so a large CPU time there can be GPU time. The world pass is split into `matrices` (three's per-frame matrix update over the whole scene), `shadow map` and `colour pass` (walking, culling and issuing the draws), each with its own GPU timer where it has one. The GPU passes' own times (timer queries) are the GPU's real share. With `--nosync` frames queue as in play and `gpu wait` disappears.

**Performance:** `npm run perf:3d` measures the 3D page's weight (draw calls, triangles, frame ms, load size); in headless Chrome the mean and p95 frame times are mostly SwiftShader stalls, so pass `--gpu` for real numbers. In the sim the usual costs are enemy steering and wall collision (`scripts/perf-sim.mjs`). `?perf=1` records per-frame timings on `wizardSim.perf`. The HUD is still drawn in 2D canvases (`hud-core.ts`); the canvas traps the pixel game's spell-effects pass found are in `docs/explorations/2026-11-14-performance-spell-effects.md`.

**URL options** (`?room=practice&ally=1`, ...): every one is declared, with its help, in `packages/client/src/dev-options.ts`, and the Tune panel (F2) shows them all under **URL options** as controls that rewrite the address, so the panel and the URL set the same thing. A new option goes in that list (a test fails on code that reads the URL any other way, and on a script that loads the game with a key the list doesn't have). Artifact links carry no query string, so the `#anchor` picks the room as well: `#court`, `#infirmary`, `#practice`, and `#ally` for a dev ally. In the game the number keys switch rooms in place (1 the practice ground, 8 the courtyard: `packages/client/src/scenarios.ts`). Characters are drawn from their 3D models (`art/model-pose.ts`, `view3d/bodies.ts`; models: `tools/sprites-3d/export.sh`).

**Sound** (`packages/client/src/audio/`; `docs/explorations/2026-11-06-sound.md`): built the way spells are, each element a layer and each cast shape a structure (`recipes.ts`), with the variations in `variation.ts`. It's prepared in idle time after boot and starts on your first input, as browsers ask (making an AudioContext blocks the page for hundreds of ms, so it must not happen on that input); headless runs stay silent. `director.ts` turns sim events and state into sounds and holds the rollback rules: one-shots from shown steps only, late remote events after the replay, sustained sounds following the state. To add a sound, add a recipe, and a clip in `content/audio/bank.json` if it needs a recording; `content/audio/README.md` lists every source and licence. Rate them on the Sound Gallery (`tools/sound-gallery/`). A new room gets the hall reverb until it's listed in `ROOM_ENV`.

**The Esc menu** (`packages/client/src/menu.ts`; `docs/explorations/2026-11-06-esc-menu.md`): Esc with runes queued clears them; with an empty queue it opens the menu (Start / Options on a gamepad). Resume, Scenarios, Multiplayer (the same lobby as the Co-op panel), Controls, Settings. Offline it pauses the sim; online the match keeps running. The number keys work in it too (offline), and while it's open a gamepad's D-pad moves the menu. The scenarios are one registry, `packages/client/src/scenarios.ts` (id, name, one line, room, key): a new room is one entry there, and it shows greyed until the sim has the room. Online, only the host switches the scenario and everyone follows (`NetPlay.switchRoom`). Gamepads join seats 1–3 with any button.

**Online co-op:** the Co-op panel (bottom left) hosts or joins a match. On the hosted page and the dev server it runs over WebRTC (Create room, share the four-letter code); `?net=bc` plays between tabs on one machine; on claude.ai it uses the artifact's room. The lobby checks the build and the tuning hash; the match runs `RollbackSession` (2-tick input delay, 1 s rollback window). Remote aim is guessed in world space: a cursor resting on the floor stays there while its wizard walks, and a steady sweep carries on. A remote spell that arrives late is drawn from its first frame and catches up over 0.15 s instead of popping in mid-flight. A player who goes quiet for 2.5 s, or closes the tab, is dropped: the others agree on the last tick anyone holds from them and carry on, their wizard standing still. Anyone can then take the empty seat with **Rejoin** (a reload, or re-entering the room code), starting from a gzipped snapshot. The tools panel (F3) has a **Network test** section: added lag, jitter and loss on this page's traffic, the input delay, and switches that turn both guesses back off for comparing (rewinds per second and wrong guesses are shown live). Code: `packages/client/src/net/`, `packages/net/src/rollback.ts`.

**Debug panels:** three DOM panels, each with a button in the top-right row and a key (their shared shell is `packages/client/src/debug-panel.ts`). They load on first use, as do the F7 Profile panel, the F8 report box, Inspect (Alt), the bench and the `?shot=` scenes (`shots.ts`): `lazy-panels.ts` holds a stand-in for each that the loop talks to, so the entry chunk carries only what play needs. Tune and Tools share the right edge (opening one closes the other); Stats opens on the left, so its numbers stay in view while you tune.
- **Tune** (F2, `?tune=1`): every number in the sim is a slider; changes apply next tick and persist in the browser; Export / Import share a tuning as JSON. The registry is `packages/sim/src/tuning.ts`; the panel is `tune-panel.ts`. Its **URL options** section lists every URL option (`dev-options.ts`): live ones apply at once, the rest (marked ↻) on a reload, and Copy link copies the address with them.
- **Tools** (F3, `?tools=1`): infinite runes, god mode, clear / refill / heal, time scale, pause and step, spawn an enemy, start wave N, skip the lull, Survive's new run and power-ups, and the Network test. While it's open: N spawns the chosen enemy at the cursor, P pauses, `.` steps one tick. `tools-panel.ts`; `wizardSim.tools` is its stand-in (`lazy-panels.ts` `ToolsSlot`: the loop's reads and `toggle()`, not the panel itself).
- **Stats** (F4, `?stats=1`): fps, tick, state hash, scale, renderer, room, the view's counters, the network line, the last load's time by stage (`load …` rows, `load-timing.ts`; also printed to the console and by `npm run check:loading -- --gpu`), a `sound` row naming the clips asked for and missing (only when there are some; the engine also warns of each in the console, once) and the tuned / dev-edited / paused flags; then the meters (DPS, damage per rune by spell, runes per minute, time-to-kill per enemy, wave clear times). `stats-panel.ts`. It replaces the old debug line in the top-left corner.
- **Deferred effects** (`?deferfx=0` turns it off): the loading screen compiles the world's shaders only; the effects' compile in the background after play begins (`FxStage.lazyWarm`, `view3d/fx/stage.ts`), and `npm run check:loading` waits for it and reports the frames it cost.
- **Shader audit** (`npm run audit:shaders -- --gpu --room court`): lists the programs a loaded room compiled, grouped by the material that uses each (scene, type, name), with variant counts and fragment source size; `--out file.json` keeps every program's cache key. `scripts/shader-audit.mjs`.

**Report box:** F8 (or Esc › Resume › Report an issue) opens `report.ts`: one line, Enter, and a pre-filled GitHub issue opens with where you are and the build's commit (`__BUILD_COMMIT__`, from `gitCommit()` in `vite.config.ts`); the frame goes to the clipboard. See `docs/tasks.md`.

**Help panel:** F1 (or the "?" button, D-pad up) opens `help-panel.ts`: what your queued runes will do, one row per gesture, with one live 3D preview (`help-preview3d.ts`, drawn by the game's renderer into a box of the canvas). Its rows come from `help-model.ts` (pure, tested). URL options: `?help=1`, `?helpq=water,cold` (or `hands:water:tide`), `?helprow=2`, `?helphint=1`, `?helpstats=1`. How to write its text: [Writing game text](../docs/presentation/game-text.md).

## Layout

```
content/   the maps: maps/world.ldtk (LDtk 1.5.3) and one .ldtkl per room. README.md says how to open and edit them in LDtk.
           assets/props/<id>/: the asset registry (meta.json and images; the map build reads it; the pixel game drew them). generated/: raw AI images and models, never edited
           and what each Terrain value and entity means. audio/: sound sources, their licences, and the bank's recipe.
packages/
  content/ @wizard-sim/content (node only): the map build (LDtk -> sim/src/rooms.gen.ts), content:check (with LDtk's pinned
           JSON schema in schema/) and the grid CLI.
  rules/   @wizard-sim/rules: spell grammar D. rules-d.gen.js is generated from the Atlas's rules-d.js (the source of truth
           while rules are reviewed there); index.ts types it. Pure data and string logic, so it is safe in the sim.
  sim/     @wizard-sim/sim: the game. No DOM, no clock, no async, no Math.sin. tsconfig has no DOM lib and a test bans the rest.
    world.ts   all state, in fixed-capacity typed arrays (struct of arrays); buffers() lists them
    terrain.ts a room's static rock and blocking props, with a uniform grid for nearby queries: read-only, derived from the room, not in buffers()
    room.ts    RoomDef, a room's layout (size, terrain rows, rock, starts, dummies, portals, altars) and roomHash;
               rooms.gen.ts holds every room, generated from content/maps (npm run content:build; never edit it by hand)
    step.ts    step(world, inputs): one 60 Hz tick
    mode.ts    a mode's hooks (state, setup, press, director, late, runeMax, regen, pools, onSpawn); modes.ts the six modes
               (sandbox, survive, battery, yard, court, infirmary) and which room runs which; create.ts createWorld. step.ts and
               world.ts call the hooks and never ask which mode they're in: a new mode is a new Mode, not a branch
    spawn.ts   spawnEnemy, the one way every director puts an enemy in the world
    possess.ts possession, a core mechanic: a wizard inside a fixture can't walk or be hurt and casts the way the
               fixture aims (mode.ts Possession: buttons, face, target, spray, splash, ring). The battery's defences are
               the first fixtures (modes.ts); a mode's EnemyRules (holdAt, restAt, target, standoff, shotRange) shape its enemies;
               Mode.leaveTo names the area the party walks on to (the yard's gate: the battery)
    yard.ts    the drill yard: stations along a path, sparring soldiers that wait at their spots, the charged focus
    encounter.ts  encounters as data: a Script of steps (groups once / in a list / in a loop, hold, until, wait, tick,
               after, enter, next, end) that runScript walks, with the room's own hooks; partyIn (a Region) and
               openAtMarkers (Markers by tag). Scripts: the battery's lesson (battery-waves.ts LESSON) and Survive's run
               (survive.ts SURVIVE_RUN: lull, wave, breather, pick, round again). waves.ts, the older director, runs the Tune panel's waves in rooms without a script
    input.ts   PlayerInput: the 9-byte per-player, per-tick record (all that netcode will ever send)
    state.ts   snapshot / restore / hashWorld (FNV-1a over every state byte)
    replay.ts  record and run replays; script.ts is the scripted two-player golden run
    rng.ts     sfc32, state in a Uint32Array; trig.ts  sin / cos / atan2 from exact ops only
    compile.ts rules descriptor -> a mechanical shape (beam, spray, wall, turret...); config.ts all the numbers
    cast.ts    runes, the queue and the cast state machine; effects.ts the shapes in the world (fireSpell, channelTick)
    payload.ts, missiles.ts, stream-lanes.ts, zones.ts, surfaces.ts, blows.ts, body-ticks.ts   what a hit carries,
               missiles in flight (and the Shard stream's lanes), zones, floor surfaces, weapon blows, bodies' upkeep
    hit.ts     what a hit does (damage, healing, statuses, wards, the wand, guards); walls.ts + structures.ts Shield and Sigil
    archetypes.ts, enemies.ts, nav.ts, waves.ts   enemies, their steering and the Tune panel's wave director
    survive.ts the Survive mode: its waves, the altar pick, the run's end; power-ups are per-seat stacks in world.run
    hands.ts, guards.ts   your hands' moves with nothing queued: the weapons, and the eight guards
  net/     @wizard-sim/net: LockstepSession and RollbackSession (what matches run) over a swappable unreliable Transport
           (loopback hub for tests; the client's WebRTC bus, BroadcastChannel and artifact room; Steam later)
  client/  @wizard-sim/client: Vite + three.js. The loop (main3d.ts, the one page: index.html), keyboard and gamepads ->
           PlayerInput (input.ts, gamepad.ts), the 3D view (view3d/: view3d.ts reads the sim and never writes it; kit-scene.ts
           the room's kit scene, bodies.ts the characters, posed by art/model-pose.ts from content/assets/models/<slug>.glb
           + .json made by tools/sprites-3d/export.sh; spells3d.ts and fx/ the spell effects; hud3d.ts the HUD over it).
           The HUD's 2D parts are hud-core.ts; a mode's banner and prompts are its RoomView (room-views.ts), so those files
           don't ask which mode they're in. The Esc menu (menu.ts, menu-nav.ts) and the scenario registry (scenarios.ts);
           the debug panels (tune-panel.ts, tools-panel.ts, stats-panel.ts; loaded on first use through lazy-panels.ts,
           their buttons panel-bar.ts); the report box (report.ts); the ?shot= scenes (shots.ts).
           Dev-only lab pages (not in the build): cast3d.html (the effects lab and its Studio), kit3d.html (the kit
           greybox), editor.html (the map editor), foliage.html.
scripts/   sync-rules, make-artifact, and the headless checks and shots behind the npm scripts above, plus one-off *-shot.mjs
           scripts for single effects (serve.mjs is shared: vite preview, and finding and launching headless Chrome; set
           CHROME=/path/to/chrome if it isn't found)
```

## The rules that keep it deterministic

These matter from day one, because rollback (like lockstep) only works if every peer computes the same bits:

- **The sim sees only `PlayerInput` records and its own state.** No `Date.now`, `performance.now`, timers, promises, DOM or network. The client owns real time and decides how many steps to run.
- **Exact maths only:** `+ - * /`, `Math.sqrt`, `floor`, `round`, `abs`, `min`, `max`, `imul`. Use `trig.ts` instead of `Math.sin`, `cos`, `atan2`, `pow`, `exp` or `**`. Those may differ between V8, SpiderMonkey and JavaScriptCore.
- **Randomness comes from the world's RNG.** Cosmetic randomness (particles, shake) uses its own generator in the client.
- **State lives in typed arrays listed in `buffers()`.** That is what snapshot, restore and the hash walk. A new state array that isn't added there is a desync waiting to happen.
- **Iterate entity pools by slot index.** No `Map`, `Set` or `for…in` for gameplay state, and every `sort` gets a comparator.
- **Events are output, not state.** `world.events` is rebuilt every step for the view (VFX, sound) and the modes' late checks. With rollback, the view keys them by (tick, entity, kind). What an event means is its `kind` plus, where that isn't enough, an `ev` id (`EV` in `world.ts`: a death, a banner, a parry, a rally...); `text` is only a label for the screen, so the view, the sound and the modes never compare it. `note` events (EV.shotWalled, EV.slamDone) are facts for the modes, never drawn.

`test/purity.test.ts` enforces the source rules (the generated spell rules included). The golden replay (`test/golden.json`) catches unintended behaviour changes in the Sanctum; `test/mode-hashes.json` pins a hash every 300 ticks of one scripted run in Survive, the battery, the yard, the courtyard and the practice ground, and a mismatch names the mode and the tick. `check:browser` catches divergence between engines (it also runs in CI, `.github/workflows/browser-check.yml`, not yet gating the deploy). Every PR also runs `npm run check` (typecheck, comment check and these tests) in CI, `.github/workflows/check.yml`. **When a gameplay change moves the golden hash or a mode's trail on purpose, re-record it (`UPDATE_MODE_HASHES=1 npx vitest run packages/sim/test/mode-hashes.test.ts`) and say so.**

## Status

Milestone 1 (deterministic core) is done, and the game has grown past it (online co-op, weapons and guards, Survive). Built in the sim, with tests for each:
- **Runes and the queue:** reserved on queue, spent on cast, refunded on clear or cancel; a queued rune doesn't regenerate, and an element you lack queues as a ghost that regen pays first; regen is one shared budget (R runes/s shared equally among the pools that aren't full, two shares for an empty one: `regenRate` and `runeRate` in `world.ts`); Attune.
- **Cast rhythm:**
  - wind-up grows with the spell's size
  - Earth Force charges
  - channels are free for 2.5 s, then every rune in them costs upkeep
  - recovery, with a short buffer so no press is lost
  - Blink (Shield on Force) is instant
- **Every plain form × cast:**
  - beams, sprays, arcs, the Shard stream, rocks (pierce at full charge), healing shards
  - novas, quakes, discharges (the rings: Shift+LMB released on yourself)
  - the imbued burst, a cone toward the cursor that stretches longer and narrower the further out you aim (held, it shows its shape)
  - patches, delayed blasts, geysers, strikes, springs
  - swings, the healing palm, self casts
- **Payload statuses and interactions:**
  - wet, burning, chill → freeze, stun, expose, knockdown
  - scald and freeze mixes
  - S2 shape mods (push, shatter, chain, burst)
  - Life spells only heal
  - friendly fire is on
- **Surfaces:** water, ice and fire on a floor grid. Lightning surges through water.
- **Shield:**
  - waves, rings, quick arcs and drawn walls
  - rock and spike ice (hit points), barriers (force fields: they stop the other side and let your team through) and coated force fields (Shield + elements: each rune resists its element and bites whoever presses on it; Life heals)
  - Blink, and with elements a parting gift: their ring where you stood
  - the closed ring is Shift+RMB released on yourself, as are Sigil's orbitals and rune motes
  - wards, the mirror ward, stone armour (its coat bites melee attackers), the Mending ward
  - Model A energy drain
- **Sigil** (each binds a Sigil rune):
  - turrets that pay each shot from your pool
  - glyphs and line glyphs, orbitals, rune motes
  - the lens
  - the stored spell (pure Sigil on Force: the next spell is held, then released with no wind-up)
  - the sculpting wand, conjured weapons with reach
  - the Double (pure Sigil on yourself): a copy that follows you and repeats your spells at half power
  - auras: fire, frost, mist, regeneration, bulldoze, haste, glass cannon, spikes (Ice)
- **Enemies:**
  - six archetypes with telegraphs: goblin, brute, shieldbearer, archer, grabber, fire imp
  - steering around rock on flow fields
  - a wave director with portals, lulls and breathers (waves.ts; the Tune panel's waves)
  - downed wizards are out until the wave ends (in Survive, anyone can Rally them mid-wave)
  - every attack drawn in four beats: telegraph, strike, impact, recovery (client only, `art/enemy-attacks.ts`)
  - passive targets (flags in `archetypes.ts`): the straw goblin (the drill yard's), the bramble (rooted, only fire hurts it; spawn it from the F3 Tools panel) and the infirmary's vine knot
- **Joining:** a new player joins through the input record (`BTN.join`). Gamepads join seats 1–3 with a fresh press of any button but Start, which opens the menu (`packages/client/src/gamepad.ts`, polled in `main3d.ts`).

**Weapons and guards** (grammar v2; designed in `docs/explorations/2026-11-05-guards.md`, revised by the user's ratings through round 4 in `docs/explorations/2026-11-05-guards-round-2.md`). With nothing queued, your hands act:
- RMB tap = Strike, RMB hold = the weapon's Heavy, Shift+RMB = its Special (some are held), Space = your guard's Defend (hold to block, tap as a hit lands to parry), Shift+LMB = its Retreat.
- **Weapons** (`packages/sim/src/hands.ts`), Heavy / Special: bare staff (big shove / Sweep), Tide trident (wave slash / Sweep), Healing hands (Healing link / **Mend**, held), Frost spear (impaling dash / javelin), Lightning whip (chain lash / Sweep), **Arcane wand** (Strike a light bolt, Heavy a charged piercing bolt / **Siphon**, held: rooted, runes regenerate fast), Flame sword (fire wave / Sweep), Stone maul (fissure / Sweep), **Ice bow** (quick icicles; a drawn lance that pierces its whole line / **Splinter shot**).
- **Eight guards** (`packages/sim/src/guards.ts`), one per lead element: Mirror buckler, Bulwark, Ember targe, Rime kite, Spark ring, Tide shield, **Prism** (a Capacitor: it stores what its raised block takes, and lowering it fires the **Lance**), Leaf aegis. Each has its Defend, Retreat, passive and resistances while carried.
- **Mixing:** the strongest element leads (Life > Earth > Arcane > Lightning; else the most runes of Water, Fire or Cold). Every other element brings its passive and resistance row (half per rune, all at 2). The Leaf takes only the extras' strengths; the other guards' extras are a coat that bites whoever hits the block. Resistance is hyperbolic (damage taken 1 / (1 + r)). Each guard rune past the first adds 15 % guard HP and Retreat distance. Source: `docs/explorations/2026-11-05-guards-round-2.md` ("Merged" and after).
- Numbers: `ARMS` in `config.ts`.

Campaign rooms so far: in 3D, the courtyard and the infirmary; in the sim only (no 3D view yet, so not in the menu), the drill yard and the battery, the opening's beats 2 to 7, as blockouts. Sound is built (above). The rooms themselves are LDtk maps since 2026-11-06 (`content/README.md`; stage 1 of the map pipeline, `docs/explorations/2026-11-06-map-pipeline-stage-1.md`).

The Tune panel (F2) starts waves in a room that has none of its own; with no Portal entities they open on a default ring (`DEFAULT_PORTALS` in `waves.ts`, the old Arena room's, deleted 2026-11-30).

**Survive** (sim only for now: no 3D view, so not in the menu; `docs/explorations/2026-11-05-survive-mode.md`): a walled arena (gate funnels, cover, pillars: static rock that never breaks), endless waves (wave → 3 s breather → pick → 6 s lull), and between waves three altars with power-ups: each player stands on one for 0.75 s. When everyone is down, the run ends; Space starts a new one (an input, so it works online). Its state is `world.run`, which only a survive world has, so the other rooms' layout and the golden hash are untouched; `runeMax` / `regenOf` give per-seat rune max and regen (the config values outside Survive). Survive starts at 2 runes per element (Sigil 1) and refills every pool when a wave is cleared. Twelve power-ups are built: +1 to three (tap three element keys after stepping on it; `chooseElement`), Deep (element), Wellspring (+15 % R), +1 Shield and +1 Sigil, Bedrock, Pyre, Mirror charm, Clockwork (turrets bind no Sigil rune), Echo (until the next wave is cleared, every spell goes off again 0.4 s later, free), Glass heart, Lingering (what you place lasts 1.5× as long, 1.25× as wide) and Quickstep (a permanent +15 % Haste a stack); numbers in `PERKS`. Echo's pending repeats are state in `world.run` too (`echo*`). Any wizard can Rally a downed ally (stand by them for 3 s). The tools panel's Survive line restarts a run or gives P1 a power-up.

### Milestone 1: deterministic core (the user's pick)

Two wizards on one machine, the Atlas rules driving real casts, the Pixel Battlefield look, and a replay that hashes the same in node and in the browser.

1. ~~The cast pipeline~~, ~~spell shapes, statuses, surfaces~~, ~~structures~~, ~~enemies and waves~~ (steps A–C).
2. ~~**The look** (step D)~~: the Pixel Battlefield actors, floor, lights and HUD and the VFX gallery's effects and deaths are ported (`packages/client/src/art/`). New effects keep being added as features land.
3. ~~**Local co-op** (step E)~~: gamepads join seats 1–3 in the loop (`gamepad.ts`, `main.ts`), and the camera frames everyone (`camera.ts` follows the living wizards in an arena bigger than the view, such as Survive's). Online co-op came on top (above).
4. The rules stay as the generated copy of the Atlas's rules file (`rules-d.js` since 2026-12-13, `rules-c.js` before) (Claude's call: the Atlas is where the user reviews rules, so one source is simpler than a TypeScript port; the typed wrapper covers what the game needs).

(Steps D and E were the pixel game's; the 3D game replaced it on 2026-11-25 and the pixel code was deleted on 2026-11-30.)

Open:
- **Balance** is placeholder everywhere (`packages/sim/src/config.ts`).
- **Checkpoints:** `?at=<checkpoint>` starts a chapter part-way, the same on every peer (a mode's `checkpoints`, mode.ts; the Esc menu lists them under each chapter, and an online host's pick moves everyone there). The battery's (`well-failing`: the free fights with the well nearly out; `repair`: the well just run dry and the fight over) and the yard's (`focus`: at the rack with the lessons done) are in the sim and its tests; the page can't open those rooms until they have a 3D view.
- **The party** (`sim/src/world.ts` Party, PartyState): what a campaign area's world carries from the last one and hands to the next: each element's rune pool, 0 locked, shared by the party. A host's move, the lobby start and the save carry it; `partyOf(world)` reads it out; a campaign area with no pools of its own gives you exactly those. Only campaign modes (`Mode.campaign`: the yard and the battery) have one. The yard's gate hands its party on to the battery (`Mode.leaveTo`). The battery's infusion unlocks Fire at 1 rune.
- **The campaign save** (`client/src/saves.ts`): the furthest checkpoint passed in a campaign chapter, and the party then, in this browser's storage, as you pass it; the Esc menu's Continue goes back there. A save names a checkpoint, never a snapshot, so it survives new builds. The menu groups scenarios as Campaign (the infirmary, the courtyard) and Sandbox and tests (the practice ground).
