---
status: accepted
date: 2026-12-16
topic: 3D view
---
# Calmer roads: fewer holes, one value, sand joints, duller earth

**Context.** The user felt wall, fence and road weren't harmonious and everything looked "too clean". Codex repainted three game stills with little guidance (`/mnt/project-files/paintover/`, L03, L04, A10). On the roads the repaints kept the layout but changed the paint: stones in rose, mauve, tan and olive greys at about one value (ours: one saturated orange brown), thin sandy joints (ours: wide dark joints with bright earth showing beside them), few missing stones and those a dull brown (ours: many bright orange holes), and grass tufts where the paving meets the lawn. The opening's roads are `weathered` paving (the infirmary's material), not one of the five location styles, so both had to change.

**Decision.** `weathered` gets a new palette in `tess_proof.LAY`: peach, buff, tan and soft rose within a narrow value band, a shade darker than the buildings' wall stone so it reads as ground, with warm sand `jointc` and a finer joint (0.04 u). Its own `look` in `tess_layout.LOOK` replaces all ones: little moss (it gave stones a green-teal cast), light dust and stain, `mortar` 0.6 so joints read as fine sand lines, a little `drift`, `bury` 0.45 so turf drifts break the straight edge at the lawn, `weeds` 0.25, light cracks and tilt. `WEAR` leaves fewer holes (`dirt` 0.81 keeps one or two sandy patches a screen, `loose` 0.012, and a new optional key `gone`, default 0.85, scaling how often worn stones along the lawn are left out: 0.55). The five location styles keep their character with fewer bare holes (`gone`, higher `dirt`, lower `loose`) and palettes closer in value with gentle hue variation. In the shader (`kit-stones.ts`), for weathered materials, the bare earth under holes and joints is desaturated to 62% and darkened 10%, and the stone sheet's grain shows mostly in value (35% of its hue kept), so no stone picks up the sheet's cool tints.

A first pass (rose, mauve and olive greys) overshot into cool grey beside the cream walls; the map lead's review moved it to warm peach and buff, judged under the morning light.

**Why.** All of it is data the layout already carries or one line of shader, so no new format. `gone` as a per-material knob keeps the old behaviour for any style that doesn't set it.

**Rejected.** Refilling holes on the client (skipping some at load): two places would decide which stones are missing. Darkening the whole earth tile: the dirt floors and paths use it too, and they aren't what reads wrong.

**Consequences.** The infirmary's paving changes with the roads (same material). Changing these tables re-lays every scene that uses them on its next compile (`opening`, `district`, `infirmary`, `patch-stones`, ...), so the generated layouts must be regenerated when this lands.

**Follow-up (same day).** The start court's `flags` warmed toward cream so they sit with the court's walls. The drill yard's two `woods` levels (bare forest floor with no trees, reading as bright orange beside the dark setts) became `meadow`, the lawn the yard's beds already use; packed earth was the alternative, but the kit's `dirt` tile is as orange as the woods floor, so it would need a new, duller tile first.
