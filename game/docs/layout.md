# Layout

Part of the [game README](../README.md). Where everything lives in `game/`.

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
               rooms.gen.ts lists every room (size, hash); rooms/<id>.gen.ts holds each layout, loaded on entry with loadRoom
               (rooms/load.ts); all generated from content/maps (npm run content:build; never edit by hand)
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
    stories/   what each land story shows the client and the tests: one file per story
    hands.ts, guards.ts   your hands' moves with nothing queued: the weapons, and the eight guards
  net/     @wizard-sim/net: LockstepSession and RollbackSession (what matches run) over a swappable unreliable Transport
           (loopback hub for tests; the client's WebRTC bus, BroadcastChannel and artifact room; Steam later)
  client/  @wizard-sim/client: Vite + three.js. The loop (main3d.ts, the one page: index.html), keyboard and gamepads ->
           PlayerInput (input.ts, gamepad.ts), the 3D view (view3d/: view3d.ts reads the sim and never writes it; stories/ one file per land story, in a list view3d.ts goes through; kit-scene.ts
           the room's kit scene, bodies.ts the characters, posed by art/model-pose.ts from content/assets/models/<slug>.glb
           + .json made by tools/sprites-3d/export.sh and export-made.mjs; spells3d.ts and fx/ the spell effects; hud3d.ts the HUD over it).
           The HUD's 2D parts: hud-core.ts reads the world for painted-hud.ts, self-marks.ts (health, Concentration and the queue at your own wizard), vital-numbers.ts (the same as numbers, beside the keys), device-panel.ts (a driven defence's bar) and prompt-panel.ts; the waves' panels wave-panel.ts, the marks at the screen's edge edge-marks-core.ts; a mode's banner and prompts are its RoomView (room-views.ts), so those files
           don't ask which mode they're in. The Esc menu (menu.ts, menu-nav.ts) and the scenario registry (scenarios.ts);
           the debug panels (tune-panel.ts, tools-panel.ts, stats-panel.ts; loaded on first use through lazy-panels.ts,
           their buttons panel-bar.ts); the Tune panel's descriptions, reach and Now page (tune/, tune-context.ts); the report box (report.ts, what it sends report-send.ts) and the match log (match-log.ts, match-replay.ts); a run's statistics (run-stats.ts) and the page after a land made from them (run-keeper.ts, run-history.ts, after-land.ts, its texts after-land-model.ts, its pictures after-land-art.ts); the ?shot= scenes (shots.ts).
           recording.html (src/recording/) is a page of its own, built apart: match logs played again on a plain field, to share (scripts/make-recording.mjs); public/clips/ lists those on the `clips` branch and keeps them on the phone.
           Dev-only lab pages (not in the build): cast3d.html (the effects lab and its Studio), kit3d.html (the kit
           greybox), editor.html (the map editor), foliage.html.
scripts/   sync-rules, make-artifact, and the headless checks and shots behind the npm scripts above, plus one-off *-shot.mjs
           scripts for single effects (serve.mjs is shared: vite preview, and finding and launching headless Chrome; set
           CHROME=/path/to/chrome if it isn't found)
```
