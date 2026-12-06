/**
 * The Fire coat on Shield's force field (coat-kit.ts): tongues of painted flame licking up the glass and burning along its crest.
 */
import { FIRE_TEX } from './fire-sheets';
import type { CoatLook } from './coat-kit';

export const COAT_FIRE: CoatLook = {
  id: 1,
  fn: 'coatFire',
  uniforms: { uFlow: { value: FIRE_TEX.flow }, uHasFlow: { value: FIRE_TEX.flow ? 1 : 0 } },
  glsl: /* glsl */ `
uniform sampler2D uFlow;   // Fire's painted flow of tongues (fire-sheets.ts)
uniform float uHasFlow;
vec4 coatFire(float k, float u, float y, float dC, float dFoot, float dEdge, float s) {
  // the Burning sheath's recipe (fire-body.ts): the painted flow of tongues panning up the glass, bent by noise, eroded
  // by a threshold that rises with height so it breaks into tongues; toon heat bands in HDR; a deep red outline
  float t = uTime;
  float n1 = fbm(vec2(u * 1.1 + s * 9.0, y * 0.8 - t * 2.4)), n2 = fbm(vec2(u * 2.6 + 11.0, y * 1.9 - t * 4.2));
  float n = n1 * 0.62 + n2 * 0.38;
  vec2 fuv = vec2(u * 0.42 + (n1 - 0.5) * 0.25, y * 0.3 - t * 1.25 + (n2 - 0.5) * 0.12);
  vec3 tex = uHasFlow > 0.5 ? texture2D(uFlow, fuv).rgb : vec3(n);
  float tl = max(tex.r, max(tex.g, tex.b)), val = n * 0.45 + tl * 0.55 + 0.2;
  float front = 1.0 + 2.0 * k;
  float er = 0.12 + 0.95 * smoothstep(0.0, front, y);
  // the crest burns too: tongues streaming up off it into the haze
  float erC = mix(2.0, 0.2 + 0.85 * smoothstep(-0.7, 0.45, dC) / (0.6 + 0.4 * k), smoothstep(-1.1, -0.6, dC));
  er = min(er, erC);
  float a = smoothstep(er - 0.03, er + 0.03, val);
  float line = smoothstep(er - 0.1, er - 0.04, val) - a;   // the outline, just outside the flame
  float h = 0.08 + 0.75 * clamp(er, 0.0, 1.0) + (0.5 - n) * 0.9;
  vec3 white = vec3(2.6, 2.3, 1.6), yellow = vec3(2.0, 1.05, 0.12), orange = vec3(1.25, 0.3, 0.03), red = vec3(0.6, 0.07, 0.015);
  float e = 0.02;
  vec3 c = mix(white, yellow, smoothstep(0.16 - e, 0.16 + e, h));
  c = mix(c, orange, smoothstep(0.45 - e, 0.45 + e, h));
  c = mix(c, red, smoothstep(0.72 - e, 0.72 + e, h));
  vec3 painted = tex * vec3(2.4, 1.2, 0.55) * mix(vec3(1.0), vec3(0.8, 0.42, 0.3), smoothstep(0.45, 1.0, h));
  c = mix(c, painted, 0.55 * uHasFlow);
  float cover = mix(0.35, 0.85, smoothstep(0.12, 0.55, tl));
  vec4 o = vec4(c * cover, cover) * a + vec4(0.32, 0.04, 0.01, 0.75) * line * 0.9;
  // soot rising above the tongues
  float soot = (1.0 - a) * smoothstep(0.55, 0.8, fbm(vec2(u * 1.4 + s, y * 0.8 - t * 1.3))) * smoothstep(front * 0.5, front, y) * (1.0 - smoothstep(-0.2, 0.4, dC)) * 0.3 * k;
  return vec4(o.rgb * (1.0 - soot), min(1.0, o.a + soot));
}
`,
};
