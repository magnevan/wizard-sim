# Infusion Moment

The review page for the infusion: a ball of an element's light that leaves its source and goes into a wizard when they gain that element (later reused, smaller, for power-ups). Published at https://claude.ai/artifact/XCW1GNdL6dqsjtQKEDrmLa. Exploration: [2026-11-30-infusion-moment](../../docs/explorations/2026-11-30-infusion-moment.md).

## Files

- `index.html`: round 2, in 3D (Three.js 0.170 from jsDelivr): the game's wizard (`game/content/assets/models/wizard.glb`, its own clips: `block` held as the idle pose, `gather`, `self`) and the infirmary's well (`game/content/generated/meshy/kit/infirmary-well.glb`, scaled to the kit's 6 m), the game's camera (FOV 28, pitch 46, `VIEW_H` 30, or 15 for Close), bloom, and shaders for the orb, trail and tether ribbons, pillar, ground sigil, shock ring and glyphs. Four takes (`TAKES`), each a timeline of beats per wizard (`Run`), so two wizards can play it staggered. WebAudio sounds are placeholders made on a click.
- `round1.html`: round 1, the 2D Canvas sketches of five takes, kept as the record (linked from the page).
- `shaderlib.glsl` lists the library functions the shaders call; `shaderlib.js` is generated from it with the `shader-art-coding` skill's bundler: `python .claude/skills/shader-art-coding/scripts/glsl_tools.py bundle tools/infusion-fx/shaderlib.glsl -o <tmp>/out.glsl`, then `node tools/infusion-fx/mklib.mjs <tmp>/out.glsl tools/infusion-fx/shaderlib.js`.
- `pack-models.mjs` writes `models/wizard.json` and `models/well.json` (gitignored): the two `.glb` files as base64 in JSON, because artifacts don't serve `.glb`. The page decodes them for GLTFLoader.

Local check: serve this folder (with `models/` packed), open `index.html?t=1.6&take=pillar` (also `el=`, `view=close`, `light=dusk`, `coop=1`, `idle=clip:time`) and the page freezes that moment and sets its title to `SHOT-READY`. Publishing wraps the page in a skeleton that adds `[hidden]{display:none}`; a local copy needs that too.

Publish: `index.html` with `files` `shaderlib.js`, `round1.html`, `models/wizard.json`, `models/well.json` (run `pack-models.mjs` first). The db capability carries over on a redeploy.

## Feedback (its db)

- `ratings`: round 1 `inf-<take>` (`inf-comet`, `inf-pull`, `inf-tether`, `inf-ascend`, `inf-volley`); round 2 `r2-<take>` (`r2-ascend`, `r2-orbit`, `r2-pillar`, `r2-combo`): {mark: keep/maybe/no, note, at}.
- `answers`: round 1 `q-1-world` {choice: cosmetic/hold/pause}, `q-2-source` {choice: place/person/mix}, `q-3-coop` {choice: each/split/stagger}, `q-4-powerup` {choice: small/other/none}; round 2 `r2-pick` {choice: ascend/orbit/pillar/combo/mix}, `r2-length` {choice: fine/shorter/longer}, `r2-flavour` {choice: more/motes/colour}, `r2-general`; each also {note, at}.
