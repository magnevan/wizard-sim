/** Backlit rolling vapour, sampled from the pane out toward the viewer. */
import type { CoatLook } from './coat-kit';

export const COAT_STEAM: CoatLook = {
  id: 7,
  fn: 'coatSteam',
  glsl: /* glsl */ `
vec4 coatSteam(float k, float u, float y, float dC, float dFoot, float dEdge, float s) {
  vec2 ray = coatParallax();
  float t = uTime;
  vec4 fog = vec4(0.0);
  // Each slice rises and drifts at a different speed. The curl turns over
  // near the crest and casts a cooler shadow beneath its illuminated edge.
  for (int i = 0; i < 5; i++) {
    float z = float(i) * 0.22;
    vec2 p = vec2(u, y) + ray * z * 0.74;
    vec2 q = p * vec2(0.84, 0.92) + vec2(s - t * (0.56 + z * 0.45), -t * (0.94 + z * 0.34));
    q += 0.33 * sin(q.yx * 1.6 + vec2(z + t * 0.66, 1.6 * z - t * 0.51));
    vec2 curl = vec2(vnoise(q * 1.7 + t * 0.28), vnoise(q * 1.7 - z - t * 0.31));
    q += 0.86 * (curl - 0.5);
    float detail = 0.27 * vnoise(q * 3.4 - z) + 0.13 * vnoise(q * 7.0 + z);
    float billow = vnoise(q + z * 0.6) + detail;
    float density = smoothstep(0.48, 0.97, billow - z * 0.11);
    float light = smoothstep(-0.13, 0.26, billow - vnoise(q + z * 0.6 + vec2(0.04, 0.26)) - 0.14);
    vec3 c = mix(vec3(0.36, 0.33, 0.37), vec3(1.12, 1.07, 1.02), light);
    float a = density * (0.17 + 0.24 * k);
    fog = mix(fog, vec4(c, 1.0), a);
  }
  float fringe = 0.12 + 0.27 * vnoise(vec2(u * 1.9 - t, t * 1.25));
  return fog * smoothstep(0.0, 0.4, dEdge) * (1.0 - smoothstep(-0.16, fringe, dC));
}
`,
};
