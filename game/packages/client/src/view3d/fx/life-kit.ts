/**
 * What Life's parts share (life.ts is the host): the knobs of each mesh family (`3d.life.beam.*`, `.ring.*`, `.spring.*`,
 * `.self.*`, `.healed.*`), the mote every part is drawn with, and the extras a Life cast carries in other colours.
 */
import * as THREE from 'three';
import { EL, N_EL } from '@wizard-sim/sim';
import { knobUniforms } from './knobs3d';

/** Each extra element's colour in the meadow (linear, glowing; after docs/systems/spell-look.md's palettes). */
export const EXTRA_COL: Partial<Record<number, [number, number, number]>> = {
  [EL.fire]: [1.9, 0.32, 0.06], [EL.cold]: [0.75, 1.15, 1.6], [EL.arcane]: [1.5, 0.25, 1.3], [EL.earth]: [0.85, 0.55, 0.25],
  [EL.water]: [0.25, 0.75, 1.4], [EL.lightning]: [1.0, 0.8, 1.7], [EL.ice]: [0.7, 1.35, 1.6],
};

const MAX_EXTRAS = 4;

/**
 * A Life cast carrying extras (the spring's meadow, the ring's and palm's riders): uShare of its parts (the extras' runes
 * over all its runes) each take one extra's colour, chosen by its share of the extras' runes (uECum, cumulative). The
 * colours say what the heal also wards against. why: design/2026-12-04-place-extras-arcane-caltrops-spring
 */
export const EXTRAS = /* glsl */ `
uniform vec3 uEC[${MAX_EXTRAS}]; uniform vec4 uECum; uniform float uShare;
vec4 extraOf(float k, float salt) {
  if (rnd(k, salt) >= uShare) return vec4(0.0);
  float q = rnd(k, salt + 1.0);
  return vec4(q < uECum.x ? uEC[0] : q < uECum.y ? uEC[1] : q < uECum.z ? uEC[2] : uEC[3], 1.0);
}`;

/** EXTRAS' uniforms, one set per drawn cast. */
export const extrasUniforms = () => ({ uEC: { value: Array.from({ length: MAX_EXTRAS }, () => new THREE.Vector3()) }, uECum: { value: new THREE.Vector4(1, 1, 1, 1) }, uShare: { value: 0 } });

type ExtrasU = ReturnType<typeof extrasUniforms>;

/** Set EXTRAS' uniforms from a cast's rune counts (`n(e)`: the runes of element id e). */
export function setExtras(P: ExtrasU, n: (e: number) => number): void {
  const list: [number, number][] = [];
  let all = 0, ex = 0;
  for (let e = 1; e <= N_EL; e++) {
    const c = n(e);
    all += c;
    if (e !== EL.life && c > 0 && EXTRA_COL[e]) { list.push([e, c]); ex += c; }
  }
  list.sort((a, b) => b[1] - a[1]);
  const shown = list.slice(0, MAX_EXTRAS), sum = shown.reduce((a, [, c]) => a + c, 0), cum = [1, 1, 1, 1];
  let acc = 0;
  shown.forEach(([e, c], i) => { const col = EXTRA_COL[e]!; P.uEC.value[i].set(col[0], col[1], col[2]); acc += c / sum; cum[i] = i === shown.length - 1 ? 1 : acc; });
  P.uECum.value.set(cum[0], cum[1], cum[2], cum[3]);
  P.uShare.value = all > 0 ? ex / all : 0;
}

export const KB = knobUniforms('3d.life.beam', {
  uKDensity: [1.6, { min: 0.2, max: 3, help: 'motes a second in the river (more with runes)' }],
  uKSpeed: [1, { min: 0.2, max: 3, help: 'how fast the motes travel to the target' }],
  uKSize: [1, { min: 0.3, max: 3, help: 'mote size' }],
  uKWidth: [1, { min: 0.3, max: 3, help: 'how wide the river spreads (wider with runes)' }],
  uKGlow: [1, { min: 0, max: 3, help: 'brightness of the motes and the soft glow under them' }],
  uKSpread: [1, { min: 0, max: 2, help: 'how varied the motes\' sizes are: a few large soft ones among many small sharp ones (0: all alike)' }],
  uKCords: [3, { min: 0, max: 4, step: 1, help: 'thin glowing cords woven loosely through the river (the user on life-2: "missing the chords in the concept image")' }],
  uKCordWidth: [1.6, { min: 0.3, max: 3, help: 'how thick the cords are' }],
  uKCordGlow: [1.6, { min: 0, max: 3, help: 'how bright the cords are' }],
  uKReach: [1, { min: 0.3, max: 2.5, help: 'how far the cords swing out from the core (life-3: "the chords move outside of it")' }],
  uKCoreWidth: [2.2, { min: 0.2, max: 3, help: 'the core beam\'s width (a thin warm line down the middle, flaring from the staff)' }],
  uKCoreGlow: [1.8, { min: 0, max: 3, help: 'the core beam\'s brightness' }],
  uKLeaves: [0.7, { min: 0, max: 3, help: 'leaves of light drifting in the outer band among the cords' }],
  uKLeafSize: [0.7, { min: 0.3, max: 3, help: 'leaf size' }],
});

export const KR = knobUniforms('3d.life.ring', {
  uKDensity: [1.8, { min: 0, max: 4, help: 'leaves and motes riding the wave (was 1; life-2: "too faint")' }],
  uKHeight: [1, { min: 0.3, max: 3, help: 'how tall the wave of air is' }],
  uKGlow: [1.8, { min: 0, max: 4, help: 'the wave\'s brightness (was 1; life-2: "too faint")' }],
  uKGround: [1, { min: 0, max: 3, help: 'a brief green glow on the ground under the front' }],
  uKLife: [1, { min: 0.3, max: 3, help: 'how long the wave and its leaves last' }],
});

export const KS = knobUniforms('3d.life.spring', {
  uKDensity: [1, { min: 0.2, max: 3, help: 'blades of grass per square unit' }],
  uKHeight: [1, { min: 0.3, max: 3, help: 'how tall the grass grows' }],
  uKFlowers: [1, { min: 0, max: 4, help: 'share of flowers among the grass' }],
  uKSway: [1, { min: 0, max: 3, help: 'how much the grass sways' }],
  uKGlow: [1, { min: 0, max: 3, help: 'the meadow\'s glow and its rising motes' }],
});

export const KF = knobUniforms('3d.life.self', {
  uKPetals: [0.7, { min: 0.3, max: 3, help: 'how many petals (×12)' }],
  uKSize: [1, { min: 0.3, max: 3, help: 'petal size' }],
  uKSpeed: [1, { min: 0.3, max: 3, help: 'how fast they spiral up' }],
  uKHold: [0.35, { min: 0.05, max: 1.5, step: 0.05, help: 'seconds the open blossom stays before it is gone (was 1; life-2: "cut the sustained animation at the end down")' }],
  uKGlow: [1, { min: 0, max: 3, help: 'brightness' }],
});

export const KH = knobUniforms('3d.life.healed', {
  uKMotes: [1, { min: 0, max: 3, help: 'motes rising off a healed body' }],
  uKGlow: [1, { min: 0, max: 3, help: 'the soft glow on a healed body' }],
  uKLife: [1, { min: 0.3, max: 3, help: 'how long it shows after the last heal (×0.9 s)' }],
});

/** A soft glowing mote: a gold-white core in a green halo that reaches zero at the quad's edge (added light). */
export const MOTE = /* glsl */ `
vec3 moteCol(vec2 uv, float warm) {
  float r2 = dot(uv, uv), core = exp(-r2 * 14.0), halo = max(0.0, (exp(-r2 * 3.0) - 0.0498) / 0.9502);
  return mix(vec3(0.25, 0.95, 0.14), vec3(1.6, 1.55, 0.85), core * (0.3 + 0.35 * warm)) * (halo * 0.95 + core * 0.6);
}
// as moteCol, with a little cover so the green tints the bright sand rather than only lightening it
vec4 mote(vec2 uv, float warm, float k) {
  float r2 = dot(uv, uv), halo = max(0.0, (exp(-r2 * 3.0) - 0.0498) / 0.9502);
  return vec4(moteCol(uv, warm) * k, halo * 0.35 * k);
}`;
