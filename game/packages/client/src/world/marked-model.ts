/**
 * Plants that are models, and trees' wood, marked by spells as the painted plants are (marks-glsl.ts): singed, white with frost, fresh with
 * Life, and thrown over by a blow. Worked out in the land's own space, so it holds however the copies are drawn (view3d/kit-batch.ts).
 */
import * as THREE from 'three';
import { MARKED_GLSL, MARKS, MARKS_GLSL, MARKS_U } from './marks-glsl';
import { programKey } from './program-key';

/** The kit's plants that are models, and whether they stand as they burn: those with wood in them (marksTake). */
export const PLANT_MODELS: Record<string, boolean> = { 'down-flowers': false, 'down-flowers-blue': false, fern: false, 'lavender-bed': false, 'sage-bed': false, 'tansy-bed': false, 'cabbage-bed': true, 'apple-tree': true };

/** Let a material take the marks, after any shader change it already makes. `stands`: wood, which neither shrinks in the fire nor bends. */
export function marksTake<T extends THREE.Material>(m: T, stands = false): T {
  const prev = m.onBeforeCompile, key = programKey(m);
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    Object.assign(sh.uniforms, MARKS_U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${MARKS_GLSL}\nvarying vec4 vMmM;`).replace('#include <project_vertex>', `#include <project_vertex>
  vec4 mmP = vec4(transformed, 1.0);
  #ifdef USE_BATCHING
  mmP = batchingMatrix * mmP;
  #endif
  #ifdef USE_INSTANCING
  mmP = instanceMatrix * mmP;
  #endif
  mmP = modelMatrix * mmP; vMmM = marksAt(mmP.xyz);
  ${stands ? '' : `if (mkAt.w > 0.5) {
    float mmLow = textureLod(mkLow, mmP.xz / ${MARKS.side.toFixed(1)}, 0.0).r, mmUp = mmLow < -900.0 ? 0.0 : clamp(mmP.y - mmLow, 0.0, 4.0);   // (no height is kept for a square the layer isn't drawn on)
     vec3 mmB = blowAt(mmP.xz) * min(1.0, mmUp);
    mvPosition.xyz += (viewMatrix * vec4(mmB.x * 0.7, -mmUp * max(0.5 * mmB.z, 0.5 * smoothstep(0.4, 0.85, vMmM.r)), mmB.y * 0.7, 0.0)).xyz; gl_Position = projectionMatrix * mvPosition;
  }`}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vMmM;\n${MARKED_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = marked(diffuseColor.rgb, vMmM) * (1.0 - 0.5 * smoothstep(0.5, 0.8, vMmM.r));   // (a round head or a board catches more light than grass, and would be pale as a stone)`)
      .replace('#include <opaque_fragment>', 'outgoingLight = markedLit(outgoingLight, vMmM);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => `${key()}|marks${stands ? 1 : 0}`; m.userData.marks = true;
  return m;
}
