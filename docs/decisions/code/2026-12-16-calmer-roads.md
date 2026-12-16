---
status: accepted
date: 2026-12-16
topic: 3D view
---
# Calmer roads: fewer holes, one value, sand joints, duller earth

**Context.** The user felt wall, fence and road weren't harmonious and everything looked "too clean". Codex repainted three game stills with little guidance (`/mnt/project-files/paintover/`, L03, L04, A10). On the roads the repaints kept the layout but changed the paint: stones in rose, mauve, tan and olive greys at about one value (ours: one saturated orange brown), thin sandy joints (ours: wide dark joints with bright earth showing beside them), few missing stones and those a dull brown (ours: many bright orange holes), and grass tufts where the paving meets the lawn. The opening's roads are `weathered` paving (the infirmary's material), not one of the five location styles, so both had to change.

**Decision.** `weathered` gets a new palette in `tess_proof.LAY` (rose, mauve, tan and olive greys within a narrow value band, sand `jointc`), its own `look` in `tess_layout.LOOK` instead of all ones (less moss, dust and stain, `mortar` 0.45 so the joints read as sand, a little `drift`, `weeds` 0.2 so tufts grow near the lawn, light cracks and tilt), and fewer holes in `WEAR` (`dirt` 0.86, `loose` 0.012, and a new optional key `gone`, default 0.85, scaling how often worn stones along the lawn are left out: 0.45). The five location styles keep their character with fewer bare holes (`gone`, higher `dirt`, lower `loose`) and their palettes drawn closer in value with gentle hue variation. In the shader (`kit-stones.ts`) the bare earth under holes and joints of every weathered material is desaturated to 62% and darkened 10%, so a hole reads as soft brown ground, not a bright orange patch.

**Why.** All of it is data the layout already carries or one line of shader, so no new format. `gone` as a per-material knob keeps the old behaviour for any style that doesn't set it.

**Rejected.** Refilling holes on the client (skipping some at load): two places would decide which stones are missing. Darkening the whole earth tile: the dirt floors and paths use it too, and they aren't what reads wrong.

**Consequences.** The infirmary's paving changes with the roads (same material). Changing these tables re-lays every scene that uses them on its next compile (`opening`, `district`, `infirmary`, `patch-stones`, ...), so the generated layouts must be regenerated when this lands.
