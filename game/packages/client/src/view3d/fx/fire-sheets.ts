/**
 * Fire's painted sheets (Codex; prompts and originals beside them in content/generated/fx/, made into game sheets by
 * its prep.py):
 *
 * - `burn`: three flame flipbooks, 8 burn-out frames each (a fireball breaking into crackle, embers, haze): the spray's
 *   flames, after how Magicka 1 builds its own (docs/reference/magicka-fire/how-magicka-1-builds-it.md).
 * - `smokeburn`: a smoke puff thinning out over 4 frames, as one density channel: the spray's, the wave's and the floor's smoke.
 * - `cracks`: a tileable charred bed with glowing cracks, under the floor's flames.
 * - `flow`: a tileable texture of flame tongues streaming upward, scrolled up the Fire coat's crest and a coated pane.
 * - `rise`: upright ground flames (prep.py parts2), the Fire coat's flames (coat-fire.ts).
 *
 * Their loads start as this module loads; the game and the cast lab wait for them (tex-ready.ts) before making the
 * effects, so a frozen shot never catches a flame without its picture. Outside a browser (tests) they stay null.
 */
import * as THREE from 'three';
import { fxTexLoad } from './tex-ready';

const urls = import.meta.glob<string>('../../../../../content/generated/fx/fire-{cracks,flow,burn,smokeburn,rise}.png', { eager: true, query: '?url', import: 'default' });

export interface FireTex { cracks: THREE.Texture | null; flow: THREE.Texture | null; burn: THREE.Texture | null; smokeburn: THREE.Texture | null; rise: THREE.Texture | null }

/** The sheets, once loaded (null if missing). */
export const FIRE_TEX: FireTex = { cracks: null, flow: null, burn: null, smokeburn: null, rise: null };

async function load(name: keyof FireTex, tile = false): Promise<void> {
  const url = Object.entries(urls).find(([p]) => p.endsWith(`/fire-${name}.png`))?.[1];
  if (!url) return;
  try {
    const t = await new THREE.TextureLoader().loadAsync(url);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    if (tile) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    FIRE_TEX[name] = t;
  } catch { /* drawn without it */ }
}

if (typeof document !== 'undefined') fxTexLoad(Promise.all([load('cracks', true), load('flow', true), load('burn'), load('smokeburn'), load('rise')]));   // (awaited all together: tex-ready.ts)

/**
 * GLSL: one cell of a sheet of `cols` × `rows` cells, `q` 0..1 across it (y up), picked by `pick` (0..1) and mirrored
 * when `flip` > 0.5.
 */
export const SHEET_GLSL = /* glsl */ `
// frame t (0..1 over a particle's life) of row \`row\` of a flipbook of \`frames\` x \`rows\` cells, cross-faded between frames
vec4 flipbook(sampler2D s, vec2 q, float row, float t, float frames, float rows) {
  q = clamp(q, 0.004, 0.996);
  float f = clamp(t, 0.0, 0.9999) * (frames - 1.0), f0 = floor(f), k = f - f0, f1 = min(f0 + 1.0, frames - 1.0);
  float v = 1.0 - (row + 1.0 - q.y) / rows;
  return mix(texture(s, vec2((f0 + q.x) / frames, v)), texture(s, vec2((f1 + q.x) / frames, v)), k);
}
vec3 sheetCell(sampler2D s, vec2 q, float pick, float flip, float cols, float rows) {
  float f = floor(pick * cols * rows), fx = mod(f, cols), fy = floor(f / cols);
  if (flip > 0.5) q.x = 1.0 - q.x;
  q = clamp(q, 0.004, 0.996);
  return texture(s, vec2((fx + q.x) / cols, 1.0 - (fy + 1.0 - q.y) / rows)).rgb;
}
`;
