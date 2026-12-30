/**
 * The trunks of the old wood's trees (setpiece.tree-old, -old-split, -tall), which go up past the camera.
 */
import * as THREE from 'three';
import { cloudedAs } from './kit-ground';
import { programKey } from './program-key';

/** u from the camera to what it looks at (view3d.ts sets it each frame), for the trunks that go up past it. */
export const TRUNK_U = { tkFar: { value: 1e-3 } };
/** Share of that way at which an old tree's trunk is gone, and at which it is whole. */
const TRUNK_NEAR = [0.68, 0.84];
/** u from its middle: a trunk to here, a root from there. */
const TRUNK_WIDE = [2.8, 4.8];
const THIN = `  float tkIn = smoothstep(${TRUNK_NEAR[0].toFixed(2)}, ${TRUNK_NEAR[1].toFixed(2)}, vTrunk / tkFar);
  if (!gl_FrontFacing || tkIn < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 0.998 + 0.001) discard;   // (never its hollow inside)`;
/**
 * An old tree's trunk goes up past the camera: standing nearer to it than what the camera looks at, it would be a post across the picture. So
 * it thins out toward the camera, and its roots and foot stay.
 */
export function tallTrunk(m: THREE.Material): THREE.Material {
  const prev = m.onBeforeCompile, key = programKey(m);
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    Object.assign(sh.uniforms, TRUNK_U);
    // (how far off by the trunk's middle at its height, not by its bark: its sides and grooves lie farther off than its front, and would stay as lines. A root counts by itself)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\ninvariant gl_Position;\nvarying float vTrunk;').replace('#include <project_vertex>', `#include <project_vertex>
  vec4 tkMid = vec4(position.xz * smoothstep(${TRUNK_WIDE[0].toFixed(1)}, ${TRUNK_WIDE[1].toFixed(1)}, length(position.xz)) * (1.0 - smoothstep(1.5, 4.0, position.y)), position.y, 1.0).xzyw;
  #ifdef USE_BATCHING
  tkMid = batchingMatrix * tkMid;
  #endif
  vTrunk = -(modelViewMatrix * tkMid).z;`);
    // (its bark is dark and furrowed: a simpler soft shadow and no leaf shade, which cost it a tenth of the frame or more among old trees)
    sh.fragmentShader = `#define CL_NO_LEAF\n#define CL_NARROW\n${sh.fragmentShader}`.replace('#include <common>', '#include <common>\nuniform float tkFar;\nvarying float vTrunk;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${THIN}`);
  };
  m.customProgramCacheKey = () => `${key()}|trunk`; m.userData.trunk = true;
  m.side = THREE.FrontSide;   // (its back is never drawn: the test above only stands for the shadow's side)
  return m;
}

const pairs = new WeakMap<THREE.Material, { depth: THREE.Material; lit: THREE.Material }>();
/**
 * A trunk's material as two, for the batches (kit-batch.ts): `depth` draws only where the trunk stands, thinned out, and `lit` then works out
 * the light once for each pixel that shows. In one draw the light was worked out for every trunk behind another and for all that is thinned away.
 * why: code/2026-12-27-old-trunks-depth-first
 */
export function trunkPair(m: THREE.Material): { depth: THREE.Material; lit: THREE.Material } {
  const have = pairs.get(m);
  if (have) return have;
  const key = programKey(m);
  const as = (name: string, fragment: (glsl: string) => string): THREE.Material => {
    const c = m.clone(); cloudedAs(m, c);
    c.onBeforeCompile = (sh, r) => { m.onBeforeCompile.call(m, sh, r); sh.fragmentShader = fragment(sh.fragmentShader); };
    c.customProgramCacheKey = () => `${key()}|${name}`;
    return c;
  };
  const depth = as('depth', () => `uniform float tkFar;\nvarying float vTrunk;\nvoid main() {\n${THIN}\n  gl_FragColor = vec4(1.0);\n}`);
  depth.colorWrite = false;
  const lit = as('lit', (glsl) => glsl.replace(THIN, ''));
  lit.depthFunc = THREE.EqualDepth; lit.depthWrite = false;
  const pair = { depth, lit };
  pairs.set(m, pair);   // (one pair for every scene that uses the trunk)
  return pair;
}
