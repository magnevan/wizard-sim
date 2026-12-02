# Making particle VFX

How a spell effect gets designed, built and reviewed. Decided 2026-11-21 ([exploration](explorations/2026-11-21-vfx-workflow.md)); the line of work is the [VFX thread](threads/vfx.md).

The short version: **spec first, build with the game's code, check it yourself, one change per round.**

## 1. Write the spec

Before any code, write a short spec for the effect. For a new or reworked effect the user approves it first. For a tweak it is Claude's working note, kept with the effect's record.

| Field | What it answers |
|---|---|
| **Job** | What must a player understand from it, in one line? (Who cast it, where it hits, how dangerous it is.) |
| **Silhouette** | The one shape that identifies it at a glance, at game scale. |
| **Leading element** | In a mix, which element gives the shape and which adds character. The look rule: shape from the form, material from the look element (`art/vfx.ts`). Essences in [elements.md](world/elements.md). |
| **Movement** | Speed and character: snapping, flowing, rolling, settling. What stays put in the world and what follows the caster. |
| **Colour** | Core to edge, and how it cools or fades. Which palette ramps (`art/px.ts`). |
| **Timing** | Anticipation, impact and decay, in ms. For channels: start, sustain, stop. |
| **Layers** | What reads first, second and third (e.g. the arc, then embers, then light on the ground). |
| **Runes** | What changes from 1 to 5 runes: density, size, heat, speed, and the features only the top tiers add. Five should give some awe. |
| **Budget** | Rough particle count at five runes, and what gets cut first in a crowd. |
| **Not** | What it must not be confused with (e.g. a heal must not look like a fire spray). |

When working from a reference image or clip, take it apart into these fields first. What Claude guesses about how a reference was made is a hypothesis to test, not a recipe.

## 2. Build it in the VFX Lab

**The 3D effects have the VFX Studio** (2026-11-29, [VFX tooling](threads/vfx-tooling.md)): `npm run studio` in `game/` starts the lab server (if it isn't up) and opens `http://localhost:5199/cast3d.html?studio=1&spell=water,water,water/force` in the browser. `npm run fx-serve` does the same without opening it, and prints the address. The server runs without live reload, so reload the page after a code change. The cast loops on the left. The panel on the right has:
- **Cast:** pick the spell with rune buttons (a rune chip "fire ×" removes it) and cast buttons (force, tap, area, place, self, weapon, drag), or from the presets. The recipe text shows the result and can be edited. Scene, view, sweep, move, hit shapes and undying are here too. Every change applies live, with no reload.
- **Time:** play or pause (Space), speed down to 0.1×, a frame at a time (← →), a scrubber, jump buttons, loop. The spell is cast once per loop. "Hold" sets how long a held cast's button stays down: as the demo, 0.5 to 5 s, or forever for a channel's steady state (no loop end: the clock runs on, kept as `?hold=forever`). Otherwise the loop is the hold plus 2.5 s.
- **Floor:** the game's grounds (paving, cobble, plaza, road, lawn, dirt, sand, rock, deck) or a flat grey, dark or light, switched live. It's kept as `?floor=`, which works on any `cast3d.html` page and as `--floor` / `;floor=` on `fx-sheet`.
- **Layers:** the named parts this spell has actually drawn ("list all" shows every part there is), each with a box to hide it and S to solo it (kept in `?fxoff=`). A mesh that draws every frame lists even when it shows nothing (`water.puddles`).
- **Knobs:** the 3D knobs as sliders, with Save to `fx-knobs.json`. Only the knobs of what the spell has drawn show (a knob group `3d.<part>` follows the layer `<part>`, e.g. `3d.spray.water.sheet`); an effect without knobs says so, and "list all" under Layers shows every knob. Only the Water spray has knobs so far.
- **A/B:** Pin A, then side by side or flip with X.
- **Check:** grayscale, squint (blurred), and the draw counts.
- **Send to Claude:** a note with the frame, the knobs, the layers and the moment, written to `game/shots/studio/<time>.json` and `.png`. Claude reads the newest when told "read my studio note".

The rest of this section is the pixel game's VFX Lab.

Build with the game's own code, not in a separate copy. The VFX Lab (`/vfx-lab.html` on the dev server, `npm run dev` in `game/`) casts any spell through the real sim and view; its URL options are listed at the top of `game/packages/client/src/lab/vfx-lab/main.ts`. For example:

- `vfx-lab.html?spell=fire,fire,fire&scene=crowd`: loops the cast live.
- `&t=0.5`: freezes 0.5 s after the cast (negative times show the wind-up).
- `&grid=runes&ns=1,3,5`: the same spell at one, three and five runes side by side.
- `&spells=water;fire;cold`: a row per spell; `&times=0.1,0.3,0.6,1`: a film strip of one spell.
- `&hit=1`: the sim's hit shapes dotted over the stage (spray cones, beam lines, missiles, zones, area rings): check an effect against where it hurts. `&sweep=1` swings the aim, `&move=1` walks the caster.
- Conjured weapons: `&spells=sigil,earth,fire/weapon;sigil,arcane,fire/weapon&scene=weapon&focus=1&then=strike`: a row per weapon, each conjured, held, then swung over and over (`then=` takes any hands move: strike, heavy, special, channel, retreat, block; per row as `sigil,earth,fire/weapon>heavy`). t = 0 is the conjure; the button goes down at t = 1/3 s and again every 1.6 s. `&focus=1` crops each panel to a 64 art px box round the caster, scaled up (`&focus=80` for a bigger box).
- `scene=` `empty`, `crowd`, `dark`, `coop` (four wizards; `others=` sets their spells), `ally` or `weapon` (the caster turned three-quarters to the camera, a dummy in reach). Scenes are data in `src/lab/vfx-lab/scenes.ts`; add one when an effect needs another context.

Judge it in more than the empty scene: at least `crowd`, and `coop` for anything that fills the screen.

## 3. Check it before the user sees it

**For a 3D effect** (2026-11-29), measure as well as look, with `fx-sheet` on the warm `npm run fx-serve` server:
- **The evidence pack:** `npm run fx-sheet -- "water,water,water/force" --pack`. It writes `shots/fx/<name>-pack/`: the game-distance view with its measurements, a close view, a motion strip and mp4, and a README. A review, an agent's or the user's, starts from it.
- **Numbers on any job:** `--metrics`. Body coverage, ground marks, value and contrast, the colour the effect adds, the silhouette, motion in the middle, timing and pops, cost. Their meanings are at the top of `scripts/fx-measure.mjs`.
- **Variants:** `--sweep "3d.spray.water.sheet.foam=0:2:3"`, or several jobs with their own `;knobs=` and `--compare`. You get the variants in one sheet and their numbers side by side.

The numbers point at changes; the frames decide. The pixel game's way follows.

Render a contact sheet and difference frames across the effect's life at one, three and five runes, and read them:

    npm run vfx-sheet -- --page vfx-lab.html --query "spell=fire,fire,fire&scene=crowd&bar=0" --from 0 --to 1.2 --frames 12 --cols 4 --out shots/vfx/fire

The viewport grows to the page, so every row of a tall `spells=` lands in the sheet. It runs headless Chrome on the machine's GPU (`--gl gpu`, the default), so the live 3D models (the wizard, its weapons and their infusions) are drawn as in the game; `--gl soft` is SwiftShader, where `live3d.ts` declines and the baked sheets and 2D weapons stand in, which is how the checks run and how CI would. Judge anything on a 3D body with the GPU. It writes `sheet.png` (the frames), `diff.png` (new pixels in colour, vanished ones in magenta: what moved) and `metrics.json`. In the lab, trust the lab's own numbers (`particles`, `fxLive`, `vfxMs`) over the pixel count, which counts the floor too. Frames 0.03 to 0.06 s apart show particles travelling; wider gaps only show churn. Then go through the rubric below and write down the single biggest problem.

## Draft and promote

Agreed with the user on 2026-11-29 ([VFX tooling](threads/vfx-tooling.md)): checks wait until an effect is kept.

- **Draft:** while an effect is being iterated, its rounds change only the effects and the labs (`packages/client/src/view3d/fx/`, `lab/`, knob values). After a code edit, run `npx tsc -p packages/client` (seconds) and look at `fx-sheet` frames. Skip `npm run check`, `check:browser`, mp4 clips and per-round commits. Many rounds can share one commit, or none until the user keeps the effect.
- **Promote,** once the user keeps it: `npm run check` and `npm run check:browser`, the clips for the record, one commit naming the round, and the review page updated. Only promoted work merges to `main` (it deploys).
- **Not a draft:** any change to the sim, the rules, netcode, input or shared client code outside the effects. Those get the full checks every time, as `game/CLAUDE.md` says. So does tooling code (the labs' own machinery, scripts).

## 4. One change per round

Each round makes the one change with the biggest effect, then shows it. When a note comes back, it's clear which change it is about. Variants go side by side, about three at a time, same seed. For a change made with knobs, pin the values before it as A in the lab's Knobs section (Pin as A), make the change (B), and show A and B: side by side, or flipped in place with X when the difference is small.

## 5. Iterating without the user: the judged loop

Settled on the beams (round `combo-5`, 2026-12-02; the user: "the initial 3 versions helped a lot... Overall the process is working"). Use it whenever an effect is iterated with agents before the user sees it. Records of it in practice: `docs/reference/spell-critiques/2026-12-01-codex-beam-*-2.md`.

1. **Brief:** the user's words verbatim, the concept panel they picked (check which panel: Lightning's beam was built from the wrong one twice), the element's card and its already-approved casts as the starting point, a "must never" list, a checklist of about six pass/fail items written from the user's notes, and an accepted effect as the reference.
2. **Spec** (section 1), naming what made the rejected build fail.
3. **Three structurally different candidates first** (different techniques or silhouettes, not settings), behind a switch so one render shows them all. This did the most: even the first candidates were mostly good.
4. **Absolute judge, fresh every call:** terrible / weak / ok / good, pass or fail per checklist item, the single biggest problem; never "better than before?". Pass = ok or good, every item passing, and the agent agrees on its own look.
5. **Refine the winner:** a critic suggests up to three changes (structural ones welcome); keep a change only if the verdict holds or improves. **Stall rule:** the same biggest problem twice, or no gain, means switch to the runner-up or ask an advisor for a different approach (once), never more tuning.
6. **Show the user** each beam's final clip and every judged version with the judge's words and an agree / partly / disagree box, so misalignment shows. **Every version needs a clip**: the user can't judge from strips alone.

**Evidence for motion.** Judges read stills, and they sometimes call fast, convincing motion still (the user, on the beams). So each judgement gets consecutive frames 1/30 s apart (hold, launch, release), measured speed along the effect and width against the reference, and should get motion made visible in a single image: difference frames (planned in the [tooling plan](explorations/2026-11-29-vfx-tooling-plan.md), built only for the pixel lab) and, for anything travelling along a line, a time-slice strip (the pixels along the beam's axis stacked frame by frame, so travelling features draw slanted streaks whose slope is their speed).

**Which model does what** (the user, 2026-12-02: a bigger Claude subscription, but Codex for balance and a differently trained view): Claude for the frequent calls (the critic and the per-round judge); Codex for the few calls where an outside view matters most (the phase-1 judge of the three candidates, the advisor, and the final check before the user sees it). When either is out of quota, the other stands in, noted in the record. Verdicts are only comparable within one judge's call: the two models graded nearly the same Water build "ok" and "weak", and one model's grade swings by a step between calls.

## The rubric

Run it at gameplay scale, never only zoomed in. Most checks come from the user's own notes on past effects (collected 2026-11-21 from the gallery's ratings, the explorations and the issues). They are the mistakes we have already made once.

| Check | The question | From the user's notes |
|---|---|---|
| **Readable** | Can a player tell what the spell does without a caption? | the gallery's question; "particles just read as noise" (#4) |
| **Silhouette** | Is there one clear shape, or a cloud of bits? | |
| **A material, not objects** | Does it read as one flame, sheet or spray, or as separate blobs? | "each flame particle looked too round and distinct"; "very clearly N fire patches"; the fireballs "looked like odd spheres bubbling up" |
| **Alive** | Does the middle move? Nothing should look like a picture laid over the floor. | "the middle of the spray looks static"; the rainbow "looked like a static sprite hanging in the air" |
| **Belongs to the body** | Does a status or death follow the body's own shape, or is it stamped on top? | the combustion flame "looks stamped on, it doesn't fit the body"; "I don't really like the square ice cube" |
| **Grounded** | Does what lands stay where it fell instead of swinging round with the aim? | the frost patch was "dragged around as you turn" |
| **True motion** | Does it move the way its material would? | the flame arc should be "sparks, molten steel flying, glowing… more of a plasma-ish thing than a rope burning"; the steam death "good, except the vibration" |
| **Element** | Does fire look like fire, not orange energy? In a mix, does the form give the shape and the carried element the look, with nothing stuck on? | the look rule replaced "a rock with flames stuck on"; "a better way to imagine lightning and fire than just orange lightning" |
| **Follows the delivery** | Does the shape fit how it arrived (boulder vs quake, shards vs beam), not only its element? | "very cool for a boulder, but I think it wouldn't work for earthquake" |
| **Runes** | Does each extra rune look like an upgrade? Does five give some awe? | "adding Water barely changes it"; "more runes don't look impressive" |
| **Snappy** | Is the timing as quick as the action feels? Is there an impact and a decay, without dragging? | Blink: "this should be super snappy"; arcane v2 "feels a bit too dramatic" |
| **No extra signals** | Is every warning, symbol and flourish needed? Prefer what the body or the projectile already shows. | "No warning needed. The travel time is your warning"; "skip the fire symbol"; "we don't need extra puddle effects" |
| **Pixel style** | Does it belong to the Pixel Battlefield look: one pixel size, crisp, the game's palettes? | (finer pixels held: #12) |
| **Clarity** | In `crowd` and `coop`, can you still see enemies, hazards and allies? | the open question "awe or clutter?" on five-rune fire |
| **Restraint** | Would removing particles make it better? | |

What has worked, to keep: the frost spray after its redesign ("perfect, no notes"), the 65° fan, the floor glyphs ("look great"), the jet falling from the raised barrel ("reads right"), and every enemy attack and bespoke death card (all rated keep).

## Where things live

- The effect code: `game/packages/client/src/art/` (`vfx.ts` and the files it imports).
- Knobs: `art/fx-knobs.ts` declares live-tunable look parameters (the sprays' `spray.water|fire|cold.*`, `nova.all.speed`); the knob panel (`lab/vfx-lab/knob-panel.ts`, in the VFX Lab's Knobs section) has a slider for each, and its Save writes `art/fx-knobs.json` through the dev server. Commit that file to keep the values; defaults in the code draw the look as it was.
- Knobs in 3D (2026-11-29, [VFX tooling](threads/vfx-tooling.md)): `view3d/fx/knobs3d.ts` binds knobs to shader uniforms (`knobUniforms('3d.spray.water.sheet', { uKFoam: [1, {...}] })`), so a change redraws without a recompile; ids start with `3d.`. Draw a variant without touching the code: `npm run fx-sheet -- "<recipe>" --knobs 3d.spray.water.sheet.foam=1.4` (or `;knobs=` per job, `?knobs=id:v` on `cast3d.html`); in the page, `window.__knobs.list()` names them and `__setKnobs({ id: v })` redraws a frozen frame. The Water spray is the first effect with them.
- The emitter: `emit()` in `art/util.ts` (stateless: the same time and seed always give the same particles).
- The old gallery (retired 2026-11-22): `docs/archive/spell-vfx-gallery.md`; its ratings stay in its artifact db.
