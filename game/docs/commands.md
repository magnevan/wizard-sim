# Commands and scripts

Part of the [game README](../README.md). Every npm script and one-off script, run from `game/`.

```sh
cd game
npm install
npm run dev            # http://localhost:5187: the dev landing page (scenarios, lab links); http://localhost:5187/#practice or any ?query is the game in 3D (index.html). Hold LMB to walk, QWER ASDFG elements, RMB to Force cast, Esc to clear (empty queue: the menu); ?runes=1 gives runes in the court
npm run dev:lan        # the same, reachable from other machines on the network (for a second player)
npm run gm -- look      # the live game master (skill: game-master): the trip being played on the dev server as text; also wait, fight, foes, players, knobs [words] (the Tune panel's numbers), do <move> --why "...", say "..."
npm run gm -- make f.json --why "..."  # at the fights to rate: the next fight for whoever plays, friends too; try f.json [n] [skills] [--rules <trial>] [--players 2] has scripted wizards fight it first; ratings: what they have said of fights
npm run check          # typecheck all packages + every test (sim determinism, rules sync, purity)
node scripts/test-times.mjs <report.json>  # writes test-times.json, by which GitHub's machines share the test files; a report: npx vitest run
                       # --reporter=json --outputFile=shots/tmp/tests.json. Again when the three `tests` jobs drift minutes apart
node scripts/carry-over.mjs [room ...]  # does what one match leaves behind in the page change the next, or one beside it? Run it after
                       # adding anything the sim keeps outside a world's state; a minute and a half for every room
npm run check:browser  # build, then run the golden replay in headless Chrome; its hash must match node's
npm run check:net      # build, then two headless pages host, join and play a co-op match, then over a
                       # simulated slow link, then one reloads and rejoins (BroadcastChannel); on the real GPU (--gpu), so it needs one
npm run check:net:headless  # the same check with the 3D view never drawn (?norender=1): no GPU, software GL, about a minute after
                       # the build; every PR runs it (.github/workflows/net-check.yml)
npm run check:net:smooth   # build, then how far wizards jump on screen in a two-page match, quick, slowed or frozen (scripts/net-smooth.mjs;
                       # every PR runs three of its cases); --gpu really draws, to measure a machine with two windows open
npm run check:menu     # build, then the Esc menu in headless Chrome: Esc opens / pauses / clears / closes, hosting and
                       # switching the scenario from the keyboard; screenshots in shots/ (--out dir)
npm run check:report   # build, then the report box in headless Chrome (in the infirmary): it pauses, typing stays in it (from the first key, while it loads), Enter closes it and sends what it
                       # showed while play goes on (slow, refused, tried again) and the match log in it replays, the GitHub button opens the issue
npm run check:fights   # build, then the fights to rate in headless Chrome: alone (the book in the hall, its rules, questions, rating, watching back, a report that fails and goes on the
                       # next visit), then two pages in one match; -- --draw takes the pictures with the art (scripts/fights-check.mjs)
npm run fight-ratings -- [reports]  # the ratings of made fights beside their builders' guesses (tools/challenges/README.md); --save adds them to the record
npm run fight-log -- [ids]         # each made fight's ratings and notes in order, with the changes to the game that touch it in between
npm run report -- <report.json.gz>  # a report from the game (tools/reports-inbox/): prints it, replays its match, says where the replay parts from the player's world
npm run report -- <report> --leg 2 --cut 23:10-24:05=shots/fight.json   # one fight out of a report's match, for the next command; on the commit it was played on. On a generated land both take --lands <folder of its file>
npm run recording -- <match log.json>[=title] ... # fights as a page to watch on a phone, for sharing in place of a video: play, pause, slow motion, any moment (scripts/make-recording.mjs); a log
                       # is { v: 1, legs: [leg], began } or a report. Writes shots/recording/ (--out) and prints its files for the artifact tool. Takes 3 to 4 min a fight without a graphics card.
                       # --land: a button brings in the room it was fought in. --clip <new folder> --topic <what it is about>: also makes it ready for the clips page
npm run clips -- add <that folder>      # puts it on https://magnevan.github.io/wizard-sim/clips/, within minutes and in public. Also list, keep <id>, let-go <id>, remove <id>.
npm run clips -- share "<title>" <id>[.<n>] ...  # prints a link to send: just those fights (the n-th of a clip, or all of it, from any clips), in a dropdown. They also stand under that title at the top of the page
                       # A clip goes after 30 days unless kept, and the oldest go first over 200 MB. Never change the clips branch by hand (scripts/clips.mjs)
npm run run-stats -- <report.json.gz> [later reports]  # the statistics of a run, played again from its reports: spells, runes, damage a rune, enemies, falls, healing (--lands <folder> for a land that's gone, --out <json>)
node scripts/net-score.mjs score <packs> # the netcode scored on recorded matches: what a friend's page showed and took back, replays, waiting; `speed`: a tick, old against new (tools/net-score/README.md)
npm run servers        # the local game servers across all worktrees: port, worktree, clients; kill and start; f: play with a friend (tools/servers/)
npm run check:sound    # build, then in headless Chrome: every sound of the Sound Gallery rendered offline through the game's audio graph (none
                       # silent or clipping, the variations really differ), then the game: sound starts on input, clips load, voices play,
                       # volumes persist, it runs with ?sound=0 and with no Web Audio; levels and screenshots in shots/
npm run audio:bank     # after changing content/audio: cuts and tunes the sample bank with local ffmpeg
npm run sound-gallery  # after changing the audio code or the bank: rebuilds tools/sound-gallery/engine.js and bank.js
npm run check:lobby    # build, then the lobby in headless pages: open a room, join by link, start together, lose the link for 4 s, come late, reload, lose the host
node scripts/lobby-shot.mjs shots/lobby --players 4   # stills of the lobby with its wizards, at any window sizes (options at its top)
node scripts/lobby-art.mjs   # retake the lobby's court and card pictures, after the start court or its light changes
node scripts/net-loss.mjs   # what a lossy line does to match packets on a WebRTC channel, four ways of sending (about 30 s, no build)
npm run check:webrtc   # the same as check:lobby over real WebRTC (needs internet: PeerJS's public signalling server; --signal <host:port> for your own); also finds the room from the start page without its code
npm run check:net3d    # the same as check:net (kept as a name)
node scripts/download-size.mjs   # after a build: what a first visit downloads (--room opening, or --query join=new for the lobby)
npm run shot:3d        # headless shots of the 3D game (scripts/play3d-shot.mjs: ?shot= scenes, any number from one loaded page; Renders, below)
node scripts/haul-shots.mjs <out-dir> <wagons|wreck|bend|lamps|way> <ticks,...>   # the opening's haul road, the bend above the quarry and the way on to the court, played: a still at each tick
npm run film:walks -- --gpu   # the opening's grey walk as walked: a frame every ~22 u along each of the seven walks (scripts/walk-film.mjs; --only S,A; shots/walk-film)
npm run film:walks -- --warm --only S --frames 3-5   # the same through the warm render server: the room stays loaded between runs (Renders, below)
npm run render:serve   # that server by hand (scripts/render-server.mjs; film:walks --warm starts it for you)
npm run clip:fade -- shots/fade.mp4 --from -60,-49 --to -125,-49 --gpu   # two wizards walking a line, to judge what fades out of their way (scripts/fade-clip.mjs)
npm run shot:route -- --room court --spots spots.json   # play-size shots along a place's journey, for the flow critic (after
                       # npm run build; spots from tools/place-plans/journey_spots.py --room; scripts/route-shots.mjs's head)
npm run audit:occlusion -- --soft --draws 10 --at "gate=39,19;p9=189.1,-0.5"   # is a wizard ever hidden behind stone the fader left standing? casts camera -> wizard rays at the room's occluders at each spot; BLOCKED = hidden, exit 1 (after npm run build;
                       # --spots from journey_spots.py, --query fade=0 to see it fire, --room opening|district|court; scripts/occlusion-audit.mjs's head)
node scripts/foliage-shot.mjs out.png --q "floor=cobble"   # (--frames 60 --dt 0.1 films the wind) the foliage lab (foliage.html: plants grown in code, world/foliage.ts) from a dev server on port 5197
npm run shot:lab -- out 32,26 --query "layout=patch-b"   # a lab page (--page kit3d, the default) from the dev server, one shot per x,y (shots/lab)
npm run fx-sheet -- "fire,fire,fire,fire,fire/place" --t 0.1,1.5,4   # a 3D effect frozen at each moment, one labelled sheet per job (shots/fx;
                       # several jobs, --off floor.gas, --clip 3 for an mp4 and its frame sheet, --tiles; scripts/fx-sheet.mjs's head)
npm run fx-hills -- --set novas   # spells on level ground, up and down a hill, across it and over a crest, side by side (needs fx-serve; sets in its head)
npm run fx-serve       # keep its lab server up (port 5199, HMR off), so each fx-sheet run takes seconds
npm run probe -- tools/example.probe.ts   # a quick sim probe with console.log shown (any *.probe.ts; vitest.probe.config.ts)
npm run check:tune     # the Tune panel in headless Chrome, with stills (-- --draw for the game behind it, slower)
npm run probe -- tools/tune-reach.probe.ts   # after changing which spells a config number touches: what the Tune panel's reach notes leave out (SHARD=0/4 to 3/4 side by side: about 80 s)
npm run probe -- tools/oath-walk.probe.ts   # after touching the doors of The oath (sim doors.ts, oath-king.ts): 50 random runs round the ring, then parties of 1, 2 and 4 (about 3 min)
npm run probe -- tools/oath-ways.probe.ts   # after tuning The oath: how long the round takes with one answer to the doors at a time, and for somebody who blinks in, lives inside or stands still; what hurt them (SEEDS, PLAYERS, ONLY=fire,dash; about 3 min)
npm run edit-replace -- edits.json        # exact old -> new edits from a JSON list, all or none (scripts/edit-replace.mjs)
npm run move-decls -- a.ts b.ts X,Y       # move top-level declarations between modules, fixing every import (scripts/move-decls.mjs)
npm run fps:lab -- 10  # a lab page's frame rate on the real GPU, headed Chrome (--page, --query); the page must animate and walk on WASD
npm run preview        # serve the last build (vite preview)
npm run artifact       # build + package artifact/ for a claude.ai link
npm run sync-rules     # after a rules change in tools/spell-atlas/rules-d.js
npm run content:build  # after editing the maps (content/maps, LDtk): compile them into packages/sim/src/rooms.gen.ts and rooms/*.gen.ts
npm run deal:lands -- --count 6   # new lands for "A road nobody has walked" (about 20 s each, needs Python; `--wide 2` for wide lands, 80 s each); the public game gets its own every four hours
npm run deal:lands -- --count 0 --wide 2 --story lamps   # wide lands that tell one story, by its trouble in tools/wilds/land-story.mjs; how a finished story gets into the menu and the random lands: docs/decisions/design/2026-12-29-stories-are-easy-to-find.md
node scripts/land-stops.mjs --list 10 packages/client/public/lands/<id>.json   # what stops a wizard on a dealt land where nothing is drawn, and what looks solid and is walked into, counted by what it was
node scripts/mend-lands.mjs kept-lands/*.json.gz   # lays today's brush on dealt lands that have too many ends one can't see, in their own files, with nothing else moved (about 30 s a wide land, needs Python; lands in packages/client/public/lands too). --check only says which, --force does the good ones too
npm run fetch:lands    # the public game's lands into this copy, so a dev server or a preview has the same ones. A dev server rolls from lands dealt or fetched there for a day, then from the public game's
npm run content:check  # the maps: LDtk schema, references, spawns clear of rock and reachable, rooms.gen.ts up to date
                       # (npm run check runs it too, as a test)
npm run content -- list                        # each room: size, hash, rock walls, entities
npm run content -- grid survive [--entities]   # a room's Terrain layer as text rows ('.' floor, '#' rock)
npm run content -- grid survive --write f.txt  # write edited rows back into the level file ('-' for stdin)
npm run audit          # inert additions in play: every queue of up to 3 runes cast every way, an added element
                       # that changes nothing is listed -> tools/audit-report.json (the Atlas audits check the rules text)
npm run scaling        # rune scaling: every form x cast at 1-5 runes, and every second rune -> tools/scaling-report.json
npm run balance        # the balance harness: measures every common spell and bot wave runs -> tools/balance-report.json (about 100 s).
                       # Commit it, and balance:weapons' report, when a number in RUNES changes: a test fails until then
node tools/fights/board.mjs <groups.json> <out.html> # filmed fights as storyboards on one page (tools/fights/README.md)
node tools/fights/pressures.mjs <films> # what a filmed fight asked of the wizard: each pressure, best and worst moment, ending (tools/fights/README.md)
node tools/pressure/run.mjs report <report.json.gz> # a rated fight as two curves: what its next six seconds would cost you, and cost them (tools/pressure/README.md; build.mjs beside it makes the page)
node tools/wizard/run.mjs --skills player,expert --fights two-stones --n 4 # made fights played by a wizard that thinks ahead, at a level of skill (tools/wizard/README.md)
node tools/pieces/run.mjs --layouts open,door --ways free --n 8 # the same enemies on each layout of the fight library (tools/pieces/README.md)
node tools/pieces/vary.mjs --ask sides --n 200 # a belief about fights, tested in random rooms (the same README)
node tools/pieces/page.mjs # the library of fight pieces as a page (the same README)
node tools/wizard/like.mjs shots/tmp/now                              # does it fight, lose and find fights hard as the player did? (films from run.mjs --film; tools/wizard/README.md)
node tools/wizard/stories.mjs --fights gang/chief --n 4 # the same wizard in the land stories' fights: health lost, falls, length (the same README)
node tools/chase/build.mjs # a page with goblins as dots that chase you by the game's rules; try.mjs beside it measures a rule on a runner (tools/chase/README.md); watch/watch.mjs shows whether anybody can see a gang's plan
node tools/casters/build.mjs # a page of small fights with a caster in each, as it is today and as proposed (tools/casters/README.md)
npm run balance:weapons # every weapon's Strike, Heavy and Sweep spammed vs the same element's spell, 10 s and 30 s -> tools/weapon-dps-report.json
npm run perf:3d        # build, then the 3D page's weight (scripts/perf3d.mjs; --gpu for the real GPU): draw calls, triangles,
                       # frame ms, first-load MB, time to the built scene, dist/ MB, and a shot -> shots/port-3d/weight/
npm run textures:ktx2 [-- name]   # encodes the textures listed in content/generated/textures/ktx2.json to .ktx2 (scripts/textures-ktx2.mjs;
                       # --report: download and GPU bytes per texture). npm run check:textures fails on a missing or stale one
node scripts/load-paths.mjs --room landb10beb84   # after a build: a room's first load and return on each of Chrome's ways to the graphics card (Direct3D, Vulkan, OpenGL), with an empty Chrome profile, and the frame rate after; --dist <folder> times another build, --play 60 walks on for a minute and lists the slow frames, --query farshaders=0 waits for every shader
node scripts/new-programs.mjs   # after a build: the shader programs still built after the loading screen on a walk (#opening, over the bridge by the
                       # battery; --room, --at "x,y x,y" in sim u, --gpu), who wears each, and the frame it cost; fails on a ground program or a cut-away piece's
node scripts/new-programs.mjs --bench court-horde   # the same during a fight (a bench in game/bench/, the whole of it, or --ticks N): fails on any program built in it
node scripts/life-freezes.mjs --dist packages/client/dist   # plays on after the infirmary's Life source is freed and names what each slow frame waited for (--soft without a graphics card)
npm run heat-map -- landb10beb84 --at 4,-76   # the F8 heat map of a spot, on the real GPU: its four views and its numbers -> shots/heat/
npm run floor-light-cost  # what the barrow's light by radiance cascades costs the graphics card, in view and for all of the floor, with many lamps and bodies (scripts/floor-light-cost.mjs; --soft: only that it runs, and is the same)
npm run indoor-light-cost  # what the light indoors costs a whole picture in a fight with a place of its own (scripts/indoor-light-cost.mjs)
npm run frame-cost -- district opening   # what a frame costs at fixed spots of a room on the real GPU (scripts/frame-cost.mjs): nodes
                       # walked and updated, draw calls, triangles, script ms, frame ms, fps -> shots/frame-cost/<room>.json;
                       # --shots saves each spot's picture; npm run check:frame-cost holds the counts to
                       # scripts/frame-cost.budget.json (SwiftShader, as CI runs it), per category too, and the work counters; --write --why "<reason>" raises budgets (logged);
                       # npm run check:frame-cost-crop (--crop [r]): the first spot on the full map vs the map cropped to r u round it; a count
                       # that differs grows with the map, held as an allowed gap in the budget file's `crop`;
                       # --by-category prints each spot's categories; --cost measures each category's ms there (real GPU, ~1 min a spot)
                       # --walks S,A,B --paths p.json: the spots are the walks' points (walk_check.py --paths), not held to budgets;
                       # --skip A-07,... leaves some out, --cost-at S-06,... measures --cost at only those
npm run fade-cost -- --soft --out a.json   # the camera fader's own ms a frame at the opening's pins (scripts/fade-cost.mjs, needs
                       # npm run build) and what it fades there: run before and after a fader change, compare the files
node scripts/snow-cost.mjs 5199   # times the mountain pass's snow on a running dev server: frames, new ground baked, tracks (needs a land: its header)
node scripts/marks-cost.mjs 5199 <land> <x,y | start>   # times spells' marks on the ground on a running dev server: none, the whole view full, a blast on top (needs a land: its header)
node scripts/pixel-cost.mjs parts   # on the real GPU: what each per-pixel part of the world's shaders costs on the generated roads (shadow, noise, leaf shade, multisampling);
                       # `layers` times each kind of thing instead (river, falls, plants, ground ...), also by the water of two big lands; `builds <old dist> <new dist>` times two builds in turn, over four loads of the pages, and takes a still of each (--soft: the stills only)
npm run profile -- court-horde --warm   # play a benchmark (bench/) on the real GPU, profiled: where each frame's ms go
                       # -> shots/profile/<bench>/<label>.json + .html; --cpuprof, --trace, --compare a.json b.json (Profiling, below)
```

One-off scripts with no npm entry (run after `npm run build`; each prints its usage in its first lines):
- **Playtest:** `node scripts/playtest.mjs serve` lets an agent play the built game from its pictures with real mouse and key events, the clock standing still between its moves (the `playtest` skill).
- **Clips:** `node scripts/clip-paths.mjs <file.glb> [clip]` prints where a clip moves the hands, chest and hips in the body's own frame (forward, up, side; the chest's turn; which way the right hand travels), to check that a bought clip does what its prompt said before it goes in.
- **Performance:** `perf-sim` (sim timing in node), `gpu-info` (which GPU a `--gpu` perf run used).
