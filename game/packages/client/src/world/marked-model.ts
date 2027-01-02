/**
 * Plants that are models, and trees' wood, marked by spells as the painted plants are (marks-glsl.ts): singed, white with frost, fresh with
 * Life, and thrown over by a blow. Worked out in the land's own space, so it holds however the copies are drawn (view3d/kit-batch.ts).
 */
import * as THREE from 'three';
import { MARKED_GLSL, MARKS, MARKS_GLSL, MARKS_U } from './marks-glsl';
import { programKey } from './program-key';

/** The kit's plants that are models. */
export const PLANT_MODELS = ['down-flowers', 'down-flowers-blue', 'fern', 'cabbage-bed', 'lavender-bed', 'sage-bed', 'tansy-bed', 'apple-tree'];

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
    float mmUp = clamp(mmP.y - textureLod(mkLow, mmP.xz / ${MARKS.side.toFixed(1)}, 0.0).r, 0.0, 4.0); vec3 mmB = blowAt(mmP.xz) * min(1.0, mmUp);
    mvPosition.xyz += (viewMatrix * vec4(mmB.x * 0.7, -mmUp * max(0.5 * mmB.z, 0.5 * smoothstep(0.4, 0.85, vMmM.r)), mmB.y * 0.7, 0.0)).xyz; gl_Position = projectionMatrix * mvPosition;
  }`}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vMmM;\n${MARKED_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = marked(diffuseColor.rgb, vMmM);`)
      .replace('#include <opaque_fragment>', 'outgoingLight = markedLit(outgoingLight, vMmM);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => `${key()}|marks${stands ? 1 : 0}`; m.userData.marks = true;
  return m;
}
