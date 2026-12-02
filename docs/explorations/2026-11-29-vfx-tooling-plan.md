# VFX tooling: a studio, agent tools and an evaluation framework

2026-11-29. The user: "I want to pause the direct vfx work, and work on the tooling for it. For example, something like a sandbox where it's easy to adjust parameters and hide and show layers. Also tools that will make it easier for agents to analyze effects... We need something both for me to tune the effects, agents to more easily tune and test and an evaluation framework we can use. We should also figure out ways we can reduce iteration delays... the spell effects are wired into the game for each iteration, and tests are run, which is unnecessary until we've confirmed the effect."

Status: agreed 2026-11-29 (every question answered on the recommendation; the answers at the end). Built in the [VFX tooling thread](../threads/vfx-tooling.md). Line of work: [spell effects in 3D](../threads/spell-effects-3d.md), Water paused at round `water-6`.

Sources read: OpenAI's cookbook [Image evals](https://developers.openai.com/cookbook/examples/multimodal/image_evals); MLLM-as-a-Judge ([Chen et al. 2024](https://arxiv.org/abs/2402.04788): vision judges agree with people on pairs, much less on 1–5 scores); position bias in judges ([2406.07791](https://arxiv.org/html/2406.07791v9)); agents iterating on renders ([VIGA](https://arxiv.org/abs/2601.11109), [3DCodeVerse](https://arxiv.org/pdf/2610.22341), [Render-in-the-Loop](https://arxiv.org/html/2604.20730): a vision model alone is a weak critic of its own output); Niagara's debugger and Unity's VFX Graph and overdraw views; realtimevfx.com critique threads (a blurred effect should keep its form; value contrast, not brightness; sharp outer edges for reach; telegraph, impact, resolve).

## Where the time goes today

One Water round, from the commits on this branch (`water-2` to `water-6`, five rounds in one day):

1. Claude edits the effect's code in the game (`view3d/fx/fire.ts`, `water-sheet.ts`). Its numbers live inside GLSL strings and module constants (`PUFF_WATER`, `RATE`, `SHEET_TRAVEL`), so even "a little stronger" is a code edit.
2. The checks `game/CLAUDE.md` asks for on any client change: `npm run check`, and `check:browser` (a full build).
3. Clips rendered one by one in headless Chrome (three mp4s a round), a round appended to `tools/spell-fx-review/rounds.js`, the page republished, a commit.
4. The user watches, writes a note, and the next round starts from step 1.

Much of the user's feedback is about amounts ("a little weak", "too wide", "fewer, too bright", "a little stronger"). Each such note costs a full round, when it could be a slider move by the person who has the feel for it.

And the critic loop drifts. In `water-5` Codex scored its own suggestions 4 → 5 → 6.5 → 8; three fresh reviewers, who saw only frames and the reference, each gave the result 5/10 ([record](../reference/spell-critiques/2026-11-29-codex-water-spray.md)). Whoever suggests a change can't also be the one who grades it.

## What exists to build on

- `cast3d.html` runs any spell through the real sim, frozen and seekable (`__seek(t)`), with scenes, `&hit=1` (the sim's hit shapes) and `&view=`.
- `npm run fx-serve` and `fx-sheet`: one warm server and one browser, labelled frame sheets in batches, `--clip`.
- `?fxoff=` (`view3d/fx-off.ts`): named parts switched off live, without a recompile.
- The pixel lab's knob panel (`lab/vfx-lab/knob-panel.ts`, `art/fx-knobs.ts`): sliders, Pin as A, flip with X, Save to json. It is the pattern to reuse; the 3D effects don't use it.
- `scripts/make-artifact.mjs`: the client already packages as an artifact.

## Part A: the Studio (for the user)

A page over `cast3d.html` (`fx-studio.html`, dev server), with the game view in the middle:

- **Layers:** a tree of the effect's parts from the `fx-off` names, each with eye (hide) and solo. Every effect names all its parts, not only the ones named so far.
- **Knobs:** a slider per declared parameter, grouped by layer (size, speed, density, colour ramp stops, opacity, noise scale, life). The values become shader uniforms, so a move redraws at once with no recompile. Reset to default, and per-knob "changed" marks.
- **Timeline:** scrub through the cast's life, freeze, step a frame, 0.25× / 0.5× / 1×, loop, and the phases marked (wind-up, cast, sustain, release, aftermath).
- **A/B:** pin the current values as A, keep tuning B, flip with X or show them side by side; presets saved with a name.
- **Context:** runes 1 / 3 / 5, scene (empty, crowd, sparse, coop), the game camera at 26–30 u or close, sweep and move toggles, hit shapes.
- **Check views,** each a toggle: grayscale (value), blur or ¼ size (does the shape still read: the squint test), the effect's silhouette mask, an overdraw heat map, and live counts (particles, draw calls, ms).
- **Send to Claude:** saves the knob values, the layer state, the time and a note to a file Claude reads (`shots/studio/`). With "Save" the values become the effect's defaults (a json beside the effect, like `fx-knobs.json`).

Later, if useful: the Studio built as an artifact, so it opens on any device and its presets and notes go to the artifact db, where agents read them.

## Part B: tools for agents

One command, `npm run fx -- <verb>`, on the warm `fx-serve` server:

- `fx shot | strip | clip`: what `fx-sheet` does now, plus `--knobs a.b=0.4,c.d=2`, so agents change parameters without touching code.
- `fx sweep a.b=0.2:0.8:4`: a labelled grid of one knob's values (two knobs give a 2-D grid), same seed and moment.
- `fx pack <effect>`: the **evidence pack**, the one bundle every review (agent or person) works from: the game-distance frame, a close-up, a motion strip at 1/30 s steps, the difference strip, the silhouette mask, the reference stills, the spec, and `metrics.json`.
- `fx metrics`: numbers measured from paired renders (the effect, and the same frame with the effect off, so the floor and the goblins drop out):
  - **coverage and extent** over time (area, bounding box, reach against the sim's hit shape);
  - **value:** luminance percentiles inside the mask, contrast against the ground around it, the share clipped to white, the same after grayscale;
  - **silhouette:** at ¼ size and blurred, the largest connected part's share, compactness, solidity (one shape or a cloud of bits);
  - **motion:** frame-difference energy, optical flow direction and how coherent it is (a spray should flow outward), whether the middle moves (the rubric's "alive");
  - **envelope:** coverage and peak brightness against time: time to peak, plateau, decay, compared with the spec's timing (snappy, lingering);
  - **flicker:** frame-to-frame brightness jumps after the trend is removed, and pops (area jumps over 20 %);
  - **palette:** the effect's main colours against the element's ramp (ΔE);
  - **cost:** particles, draw calls, frame ms at 5 runes in `coop`.
- `fx diff A B`: two builds (git refs or presets) through the same pack, side by side with their metric deltas.

## Part C: the evaluation framework

Taken from the cookbook and fitted to effects:

1. **The spec is the test case.** Each effect's spec ([vfx-workflow.md](../vfx-workflow.md): job, silhouette, movement, colour, timing, layers, runes, budget, not) plus its reference stills is the input; a few fields become measurable targets (reach, timing, budget).
2. **Gates, checked by code, pass or fail:** within the particle and ms budget; ends when the spec says (nothing lingering past the aftermath); no flicker or pops above the threshold; under a clip limit; stays inside the hit shape, give or take; still visible on both a light and a dark ground. A failed gate is fixed before any judge looks.
3. **Judged checks, from the rubric** (readable, silhouette, a material not objects, alive, true motion, element, runes, snappy, restraint, clarity in `crowd`/`coop`). Each is a short question with written anchors per element ("5: one stream of water under pressure, densest at the hands; 3: reads as water but as a surface; 0–2: gas, ice or objects"). Verdicts come from rules (all gates pass, no check under 3), never an average.
4. **Pairwise and blind.** The judge sees the evidence packs of two builds, A and B unnamed, and answers per check which is better, or "same". Each pair is asked twice with the order swapped; a verdict that flips counts as a tie. A judge never sees the iteration history or the code, and the critic who proposed a change never judges it.
5. **A panel:** two or three fresh judges (a no-context Opus, Codex's visual critic), majority per check. Absolute scores only as a progress line, never to pick between builds.
6. **Calibration against the user.** The review dbs hold the user's keep / tune / redo verdicts and notes on about 50 rounds of effects (16 on The Court in 3D, over 30 on Spell Effects Review), with 227 of their clips still in `tools/port-3d-review/vid/` and `tools/spell-fx-review/vid/`. From them, a set of about 30 labelled pairs ("the user kept B over A"); the panel is run on it and its agreement recorded per check. Checks where it agrees less than about 75 % are shown to the user rather than trusted.
7. **Anchors and a sanity pair** in every run: one known-good effect (the frost spray, "perfect, no notes"), one known-bad (fire round 7, "not a good attempt"), and a deliberately broken copy of the build under test that must lose. If the panel fails these, the run doesn't count.
8. **The loop:** the critic suggests (Codex, as now), the agent changes knobs or code, the panel judges the new build against the last kept one, the gates run. Only a win, with the gates passing, becomes the new baseline. The user sees the end of the loop, in the Studio.

## Part D: shorter rounds

- **Draft and promote.** While an effect is being iterated (a draft), rounds skip `npm run check`, `check:browser`, clips and commits; at most a client typecheck (`tsc -p packages/client`, seconds) after a code edit. When the user keeps it, it's promoted: the full checks, the clips for the record, one commit, the review page. This needs a line in `game/CLAUDE.md` and `docs/vfx-workflow.md`, and the effect still has to leave the game unbroken on `main` (only promoted work merges).
- **Amounts are knobs.** "Stronger", "narrower", "fewer": the user moves the slider in the Studio and saves, or an agent runs `fx sweep`. Code changes are kept for structure (a new layer, a new shape).
- **Review asks come from the Studio.** The user opens the effect live with Claude's preset loaded, instead of mp4s on a page, and answers there. Clips are made only for the record and for the phone.
- **Agents' internal rounds use sheets and metrics,** never mp4s; one warm server and browser per batch (the machine budget: two heavy agents at most).

## What it costs

- Every effect needs its parameters declared and passed as uniforms: about 20 to 60 lines of plumbing per effect, and some care so defaults draw today's look exactly. Done one effect at a time as each is reopened, not as a sweep.
- The judge panel takes minutes and tokens per comparison; it's for decisions between builds, not every tweak.
- The calibration set means pairing old clips with old verdicts once (a Sonnet sweep), and some of the early rounds' clips may be gone.
- Draft rounds can leave the branch broken for a while; that's acceptable on a worktree branch and never on `main`.

## Build order

1. **Knobs in 3D** (the base for both people and agents): a parameter schema, uniforms and json defaults, `--knobs` on `fx-sheet`. Pilot: the Water spray (`fire.ts` water layers, `water-sheet.ts`), the effect that's open.
2. **The Studio:** layers, knobs, timeline, A/B, context, then the check views.
3. **Metrics and the evidence pack:** `fx metrics`, `fx pack`, `fx sweep`, `fx diff`.
4. **The evaluation framework:** the judge prompt and schema, the calibration set from past verdicts, the anchors; run it on the Water spray's rounds `water-4` to `water-6` as its first test.
5. **The process change:** draft and promote written into `docs/vfx-workflow.md` and `game/CLAUDE.md`; Water resumes on the new tools.
6. Optional: the Studio as an artifact with db presets.

## Questions for the user (answered 2026-11-29)

The user picked the recommendation on all four, and asked for the plan committed on this branch and step 1 started.

1. **Where you tune:** on your machine through the dev server (`npm run fx-serve`, then the Studio's page), with the published version later? *Recommended: local first.*
2. **Draft and promote:** skip the full checks, clips and commits until you keep an effect? *Recommended: yes.*
3. **Judging:** blind pairwise judging by a fresh panel, calibrated on your past verdicts, replacing the Codex score loop (Codex stays as the one who suggests)? *Recommended: yes.*
4. **The pilot:** the Water spray as the first effect on knobs and the first eval case? *Recommended: yes.*

## The Studio in use: the user's asks

Requests the user made while tuning in the Studio, each built as asked (moved here from the code's comments on 2026-11-30):
- **Knobs follow the spell** (2026-11-29): "I tried changing from a force cast of water to area cast and I see the same knobs. Are they only wired for some effects?" The knob panel now shows only the groups for what the spell draws (`game/packages/client/src/lab/cast3d/studio.ts`, `knobScope`).
- **An aim point** (2026-11-30): "can we make it so that I can pick a targeting position? Default aim is a bit close". A recipe takes `@x,y`, with an aim menu; the rune and cast buttons keep it.
- **A Mood row** (2026-11-30): "make the studio also allow you to set the time of day, so we can test night scene". Day, dusk or night (`?mood=`), lab only (`game/packages/client/src/lab/cast3d/main.ts`).
