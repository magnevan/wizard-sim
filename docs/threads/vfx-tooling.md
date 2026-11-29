# VFX tooling for the 3D effects

Status: active, step 1 (knobs in 3D, the Water spray as pilot) · Last touched: 2026-11-29
Record: [the plan](../explorations/2026-11-29-vfx-tooling-plan.md) · Guide: [vfx-workflow.md](../vfx-workflow.md) · The effects themselves: [spell effects in 3D](spell-effects-3d.md) (paused at `water-6` while this is built)

## Where it stands

The user paused the effect work for tooling (2026-11-29): a Studio where they tune effects themselves, tools that let agents tune and measure effects, an evaluation framework, and shorter rounds. The plan's four questions were answered on the recommendations: tune locally first (the published Studio later), draft rounds skip the full checks, clips and commits until the user keeps an effect, blind pairwise judging by a fresh panel calibrated on the user's past verdicts (Codex only suggests), and the plan committed on this branch with step 1 started.

## Next

1. [ ] **Knobs in 3D:** a parameter schema for 3D effects, values passed as uniforms, json defaults beside the effect, `--knobs` on `fx-sheet`. Pilot: the Water spray (`view3d/fx/fire.ts` water layers, `water-sheet.ts`).
2. [ ] **The Studio** (`fx-studio.html`): layers with hide and solo, knobs, timeline, A/B, context, then the check views.
3. [ ] **Metrics and the evidence pack:** `fx metrics`, `fx pack`, `fx sweep`, `fx diff`.
4. [ ] **The evaluation framework:** judge prompt and schema, the calibration set from past verdicts (227 clips on the two review pages), anchors; first run on `water-4` to `water-6`.
5. [ ] **Draft and promote** written into `docs/vfx-workflow.md` and `game/CLAUDE.md`; Water resumes on the new tools.
6. [ ] Later: the Studio as an artifact with db presets.

## How to work here

- Draft rounds (agreed 2026-11-29): no `npm run check`, `check:browser`, clips or commits per round while an effect is iterated; at most `tsc -p packages/client`. The full checks and one commit when the user keeps it. Until step 5 lands, tooling code itself still gets the normal checks before it's committed.
- Machine budget: at most two heavy agents (servers, Chrome) at once.
