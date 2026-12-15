# Making spell effects

How a spell effect is designed, built and reviewed. The line of work is the [spell effects thread](threads/spell-effects-3d.md); the tooling is in [VFX tooling](threads/vfx-tooling.md). First set up 2026-11-21 ([exploration](explorations/2026-11-21-vfx-workflow.md)); simplified 2026-12-05.

The short version: **start from the user's words, think like an expert VFX artist, build in the game's code, judge in motion at the game camera, and show the user clips.**

## 1. Before building

- **Find the user's words.** Search the repo for the effect's name, its parts and its materials, and quote every hit with its source. The Flame arc's "molten steel flying" sat on three pages while three rounds built flames ([retro](explorations/2026-12-02-flame-arc-retro.md)).
- **References.** When the effect is about feel, ask the user for a picture or clip they like, and look at how other games do similar spells. Learn from them; never copy them.
- **Concepts** (Codex, free: `tools/concept-gen/`): a storyboard (start, run, end, aftermath at the game camera) and a parts sheet. A still image settles colour and material, not motion. For each concept the user picks, write one line on what it does in motion, and check the user reads it the same way. "What works in motion is very different than what works in a still image."
- **Start from what's kept.** Use the element's card ([spell look](systems/spell-look.md)) and its kept casts. Reusing a kept effect often beats building a new one: the Mud ball stalled for six rounds until its splash became the Water nova's. For a combination, check the carrier's whole structure against its approved look first; a missing part is a bug in the hook.
- **The sim decides size, shape and timing.** A look that needs a different hit shape is a design question for the user.
- **The plan.** Think like an expert real-time VFX artist and write how you'd make it: what sells the material, the layers in the order they read, the motion and timing, what changes from 1 to 5 runes, and what it must not be confused with. A few lines. For a new effect, show the plan to the user with the concepts.

## 2. Build it in the effects lab

Build with the game's own code. `cast3d.html` casts any spell through the real sim and the 3D view. Its **Studio** opens with `npm run studio` in `game/` (`npm run fx-serve` starts the server without opening the page; there's no live reload, so reload after a code change). Its panel has:
- **Cast:** runes, cast buttons and presets, scene, view, hit shapes, undying; every change applies live.
- **Time:** play and pause (Space), slow motion, frame steps (← →), a scrubber, Hold (up to forever, for a channel's steady state).
- **Floor:** the game's grounds or a flat tone (`?floor=`).
- **Layers:** each named part the spell drew, to hide or solo (`?fxoff=`).
- **Knobs:** sliders for `3d.` knobs, with Save to `fx-knobs.json`; A/B with Pin A, then side by side or flip with X.
- **Send to Claude:** writes the frame, knobs and moment to `game/shots/studio/`. "Read my studio note" means the newest one.

Look at it with a crowd, and with co-op allies for anything that fills the screen.

## 3. Check it

`fx-sheet` renders frames from the warm `fx-serve` server (how to use it: `game/packages/client/src/view3d/fx/CLAUDE.md`). From PowerShell, run `node scripts/fx-sheet.mjs …`, because `npm run fx-sheet --` drops the flags.
- `--pack`: the game view, a close view, a motion strip and an mp4, all in one folder. A review starts from it.
- `--metrics`: coverage, ground marks, contrast, the colour the effect adds, the silhouette, motion, timing. What each means is at the top of `scripts/fx-measure.mjs`.
- `--sweep` and `--knobs`: variants without code edits; `--compare` puts their numbers side by side.

The numbers point at changes; the frames decide. Read the effect across its life at the game camera (view 14), at low and high runes.

## Draft and promote

Agreed with the user on 2026-11-29 ([VFX tooling](threads/vfx-tooling.md)): checks wait until an effect is kept.

- **Draft:** while an effect is iterated, its rounds change only the effects and the labs (`packages/client/src/view3d/fx/`, `lab/`, knob values). After a code edit run `npx tsc -p packages/client` and look at `fx-sheet` frames. Skip `npm run check`, `check:browser`, mp4 clips and per-round commits.
- **Promote,** once the user keeps it: `npm run check` and `npm run check:browser`, the clips for the record, one commit naming the round, the review page and the Checklist tab updated. Only promoted work merges to `main` (it deploys).
- **Not a draft:** any change to the sim, the rules, netcode, input, shared client code outside the effects, or tooling. Those get the full checks every time (`game/CLAUDE.md`).

## 4. Showing the user

- **Share frames while you work.** Send one or two frames to the chat at each step (yours and subagents'), with a line on what changed and what still looks wrong. These let the user catch a wrong direction early; they aren't asks for a verdict.
- **A round on the [review page](../tools/spell-fx-review/README.md)** comes with the end of a draft: a clip for every version shown (the user can't judge from stills), and the judge's words with an agree box when the loop made them.
- **Review it before the user does** (the user, 2026-12-14: "Can you review it before sending it to me?"). Render every effect in the round with and without the stand-ins (`fx-sheet ... --off standins`) and diff the frames: whatever vanishes is the stand-in kit, which is a placeholder, not a draft. Then look at the sheets yourself. A round built on the kit goes back to the builder, not to the user. A weapon's moves play in one run with a sequence recipe: `"sigil,water/weapon%3B/strike%3B/heavy%3B/special"` (`--q undying=1`; one 170-tick cycle per move, t from the conjure).
- **One change per round,** so a note is clearly about one thing. Show variants side by side (about three), or as A/B for small differences.
- **Kept means hands off.** Once the user keeps an effect, its default look stays. A later idea goes behind a knob that's off, with before and after clips. Check which version a note is about before acting on it.

## 5. Iterating without the user: the judged loop

Use it when agents iterate an effect before the user sees it (settled on the beams, round `combo-5`, 2026-12-02: "the initial 3 versions helped a lot"). For a small change, or one tuned live with the user, skip it. The prompts are in [`tools/vfx-loop/`](../tools/vfx-loop/README.md).

1. **Brief** the builder: the user's words, what to start from, what was rejected. Keep it short. Say what the user saw and what the effect does in play, not how to build it: the builder is a frontier model (the user, 2026-12-14: "I feel like you're being way too prescriptive with Astra. It's a frontier model, it doesn't need you to do this"). Only the hard constraints go in as rules: rollback-safe, no sim changes, the ports, what to deliver.
2. **Three structurally different candidates** (different techniques or silhouettes, not settings), behind a mode knob. This step did the most.
3. **A fresh, absolute judge:** terrible / weak / ok / good, whether it matches what the user described, three to five checks from the user's quotes, and the single biggest problem. Never ask "better than before?".
4. **Refine the winner** with the critic. Keep a change only if the verdict holds or improves. **Stall rule:** the same biggest problem twice means switch to the runner-up or ask the advisor once; never more tuning. If it stalls again, reuse a kept effect or ask the user.
5. **Before showing it, look yourself** against the user's words, and say plainly which versions you wouldn't show. A judge passing a build doesn't mean the user will.

Judges misread motion from stills, calling fast, convincing motion still. So give them strips of consecutive frames 1/30 s apart and a clip. Time slices and difference frames are planned ([VFX tooling](threads/vfx-tooling.md), step 7).

## What we've learned

Each lesson came from a build the user turned down.

- **Enough happening.** One shape doing one thing reads dead. Effects need fast secondary motion (sparks, licks, things flung off), and a still middle reads as a picture laid on the floor.
- **A material, not objects.** Fire, frost and water read as one flame, sheet or spray: no clusters of opaque sprites, no smooth solid meshes ("an orange cloth").
- **Impacts answer what was hit,** shaped by the direction of travel and the surface. Half the effect is on the bodies hit.
- **Physical over drawn.** A surface reacting sells it by bending, refraction and real glints. Rings or decals drawn on it read flat (the Shield pane, 2026-12-05).
- **No borrowed flat lines.** Never draw a reach line, trail, outline or ring with the stand-in kit's strokes (`standins.ts` `palOf`): it reads as a hard coloured line with a dark rim, rejected again and again, worst on Water ([record](decisions/code/2026-12-14-water-kit-palette.md)). Say so in every brief.
- **Shape from the delivery, look from the element.** In a combination the second element dominates ([decision](decisions/design/2026-12-01-second-element-dominates.md)); nothing is stuck on.
- **Runes.** Each extra rune looks like an upgrade, and five give some awe.
- **Snappy, no extra signals.** Quick impact and decay; no warning or symbol the body or projectile doesn't already show.
- **Readable in a fight.** At the game camera, in a crowd and in co-op, enemies, hazards and allies stay visible.

## Where things live

- Effects: `game/packages/client/src/view3d/fx/` (`view3d/spells3d.ts` routes each spell to its effect); stand-ins in `fx/standins.ts`.
- Knobs: `art/fx-knobs.ts` (the registry) and `fx-knobs.json` (saved values); `view3d/fx/knobs3d.ts` binds `3d.` knobs to shader uniforms, so a change redraws without a recompile. In the page: `?knobs=id:v`, `window.__knobs.list()`, `__setKnobs({ id: v })`.
- Element cards: [spell look](systems/spell-look.md). Loop records: `docs/reference/spell-critiques/`.
