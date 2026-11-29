# VFX tooling for the 3D effects

Status: active, step 1 (knobs in 3D, the Water spray as pilot) · Last touched: 2026-11-29
Record: [the plan](../explorations/2026-11-29-vfx-tooling-plan.md) · Guide: [vfx-workflow.md](../vfx-workflow.md) · The effects themselves: [spell effects in 3D](spell-effects-3d.md) (paused at `water-6` while this is built)

## Where it stands

The user paused the effect work for tooling (2026-11-29): a Studio where they tune effects themselves, tools that let agents tune and measure effects, an evaluation framework, and shorter rounds. The plan's four questions were answered on the recommendations: tune locally first (the published Studio later), draft rounds skip the full checks, clips and commits until the user keeps an effect, blind pairwise judging by a fresh panel calibrated on the user's past verdicts (Codex only suggests), and the plan committed on this branch with step 1 started.

## Next

1. [x] **Knobs in 3D** (2026-11-29): `view3d/fx/knobs3d.ts` binds knobs (the shared registry, `art/fx-knobs.ts`, and its json) to shader uniforms; ids start with `3d.`; `?knobs=id:v` (Tune › URL options › Effect knobs), `window.__knobs` and `__setKnobs` in `cast3d.html`, `--knobs` / `;knobs=` on `fx-sheet`. The Water spray has 14: the sheet's width, bulge, ripple, fall, core, pressure line, streaks, foam, glints, edge and middle opacity, holes, and the foam bits' and beads' densities. Checked: the defaults draw the frames up to the release pixel for pixel as before; a knob set and set back gives the same frame; three variants in one `fx-sheet` run take about 1.5 s each after the first page load.
   - Found on the way, for step 3 (metrics need repeatable frames): after the release (t = 1.6 s and 2 s) two renders of the same code differ by a few thousand pixels, and a page's first frozen frame differs from a redraw of the same moment.
2. [x] **The Studio** (2026-11-29): `cast3d.html?studio=1` (`lab/cast3d/studio.ts`; how to open it and what's on it: [vfx-workflow.md](../vfx-workflow.md#2-build-it-in-the-vfx-lab)). Time on the sim's clock (the bodies too), layers from the effects' names (the sprays' parts named for it: `spray.water.puffs`...), the knob panel reused from the pixel lab, A/B side by side or flipped, context that reloads, grayscale and squint, floors, and Send to Claude (`/__fx/note` in `vite.config.ts` writes `game/shots/studio/`). Checked by a scripted drive (pause and seek, solo, knobs, A/B, the check views, a note sent and written, play again). Not yet: a silhouette mask and an overdraw view (with step 3's metrics), the published version (step 6).
   - Open for the user's first try: does the panel have what you reach for, and what's missing?
3. [ ] **Metrics and the evidence pack:** `fx metrics`, `fx pack`, `fx sweep`, `fx diff`.
4. [ ] **The evaluation framework:** judge prompt and schema, the calibration set from past verdicts (227 clips on the two review pages), anchors; first run on `water-4` to `water-6`.
5. [x] **Draft and promote** written into `docs/vfx-workflow.md` (Draft and promote), `game/CLAUDE.md` and the effects thread (2026-11-29, moved ahead at the user's OK). Still to do: Water resumes on the new tools.
6. [ ] Later: the Studio as an artifact with db presets.

## How to work here

- Draft rounds: see [vfx-workflow.md](../vfx-workflow.md#draft-and-promote). Tooling code (this thread's own work) isn't a draft: it gets the normal checks before it's committed.
- Machine budget: at most two heavy agents (servers, Chrome) at once.
