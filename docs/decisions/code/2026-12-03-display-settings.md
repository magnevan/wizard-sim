---
status: accepted
date: 2026-12-03
topic: 3D view
---
# Display settings in the Esc menu, each a frame-time cut the player judges by eye

**Context.** After the ground cache ([code/2026-12-03-ground-cache](2026-12-03-ground-cache.md)) the infirmary's start ran at about 18.5 ms a GPU frame at 1080p, short of 60 fps, and what was left was spread over many parts (bushes, buildings, shadows, edge smoothing, a fixed ~4 ms). Each remaining cut changes the look, and which changes matter is the user's call, so they became settings to try in the game rather than a choice made in code.

**Decision.** `view3d/display.ts` adds five rows to the Esc menu's Settings, applied at once:
- **Resolution** 100 / 85 / 70 / 50%: the renderer's pixel ratio, the canvas stretched to fit. The ground cache's density follows the drawing buffer, so it rebakes once at the new size.
- **Edge smoothing** 4x / 2x / off: `FxStage.samples`, the MSAA of the world's HDR target.
- **Shadows** high / medium / low: the sun's map 4096, 2048 or 1024 square over the same ±45 u box (a tighter box would cut shadows off at the far edge of the view).
- **Foliage** 100 / 75 / 50%: `FOLIAGE_DENSITY` in `lab/foliage.ts`. The vertex stage shrinks the dropped cards to nothing (picked by each card's random phase, so a plant keeps an even spread) and grows the kept ones by density^-1/4: a full compensation (density^-1/2) would keep the bushes' fill, which is their cost; none would leave them see-through.
- **Frame rate**: a counter (fps, ms a frame, and the page's own ms) top right, to judge the rest by.

They persist in localStorage and each has a URL option (`?scale=`, `?msaa=`, `?shadows=`, `?foliage=`, `?fps=1`) that wins over it, as the volumes do. The defaults are the full look.

**Why.** Paired A/B on the GPU (1080p, infirmary start; this machine was under load, so ±1 ms): resolution 85% saves ~2.7 ms, 70% ~7.5, 50% ~10; edge smoothing 2x ~1.1, off ~5.4; shadows medium ~2.3, low ~3.9; foliage 75% ~0.9, 50% ~1.7. 2x, medium shadows and 75% foliage together: ~4.6.

**Rejected.** A single quality preset (it hides which cut costs what look); thinning foliage by draw range (the cards are stored lobe by lobe, so whole lobes would vanish).
