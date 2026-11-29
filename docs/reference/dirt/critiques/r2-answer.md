# Ground review — r2

**Overall: 5/10.** The layout is recognisable, but the exposed ground still reads as flat, clean masks; the target has broken, granular transitions and sunlit material depth.

- Fields: **5/10** — beds are too dark and rectangular, with wide unworked borders and weak visible furrows.
- Paths and bare patches: **4/10** — paths are broad, smooth pink-brown ribbons; the target is narrower, grainier and more integrated with the grass.
- Road and verges: **5/10** — the continuous dusty shoulder is largely missing, leaving intermittent bare blobs.
- Beach: **4/10** — the wet shoreline and foam read as a smooth, bright outline rather than textured sand and lace.
- Paving joints: **6/10** — the stones remain readable, but the gaps are too clean and green compared with the target's dusty, earth-filled joints.

## Highest-impact changes

1. **Restore the shoreline transition.** In `groundSand`, tune the wet band against the actual water edge: start with 1–2 u of visible warm brown, break its boundary with low-amplitude noise, and add fine mottling and scattered tiny debris rather than a uniform gradient. In `kit-water.ts`, reduce the solid sandy-edge foam and ring contribution by roughly half; break the remaining 0.1–0.3 u lace with noise, and soften the cyan-to-blue transition. Check the band at the shown camera: the current pale continuous rim obscures it. Keep the existing distance fields; no extra geometry is needed.

2. **Make wear look trampled, not painted.** In `groundLawn`, keep a connected path core but modulate its coverage with fine, restrained broken grass islands and exposed grain; blend the fringe over roughly 0.3–0.6 u. In `buildGround`, reduce the endpoint apron radius from `1.25*w` toward `0.8*w` and its strength, especially around the building. Tune `groundEarthT` lighter and yellower by eye, with small warm value variation: the visible paths currently read flat mauve. Preserve walkable continuity.

3. **Give fields worked rows and less border.** In `buildGround`, reduce the soil footprint's broad exposed margin around crops by roughly 0.3–0.6 u where the recipe permits, while retaining a ragged outline. In `groundEarthT`, lift soil value about 15–25% and shift away from saturated red; reduce coarse clod contrast. In `soilRidges`, bring the crest/furrow colour range closer to about 0.85–1.08 and make the furrow lines legible between rows, with irregular ends. Align both the ridge mesh and soil footprint; avoid shrinking under the crops.

4. **Reconnect road shoulders.** In `buildGround`, inspect the `dHard` verge at half-u resolution and increase its continuous baseline enough to survive `groundLawn`'s `bare` threshold. Aim for a broken but predominantly connected 0.5–1 u ochre shoulder, with occasional wider trampled runs; use a softer mixed grass fringe. Suppress isolated open-lawn patches near it so the road edge carries the wear.

5. **Put earth into joints.** In the paving weathering/joint shader, bias joint material toward warm dusty brown and add low-contrast granular variation, strongest near lawn edges and worn routes. Start with a 20–35% warm-earth mix in joints, fading across 1–2 u; keep dust on stone faces subtle. Do not change stone shapes or layout.

**Regressions / wrong reads:** I cannot verify a regression against BEFORE without its frame. NOW's large smooth apron and scattered tan islands are especially conspicuous; the fields' dark soil frames and parallel crop stripes look manufactured, and the shoreline resembles a cyan-white cutout. The road's dotted shoulder does not yet deliver the intended continuous baseline. Judge changes at the game camera as well as close-up; avoid adding high-frequency pebble noise to compensate.
