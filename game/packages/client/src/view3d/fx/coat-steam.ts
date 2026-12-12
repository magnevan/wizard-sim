/**
 * The Steam coat on Shield's force field (coat-kit.ts): vapour boiling up off the glass, condensation beads.
 */
import type { CoatLook } from './coat-kit';

export const COAT_STEAM: CoatLook = {
  id: 7,
  fn: 'coatSteam',
  glsl: /* glsl */ `
vec4 coatSteam(float k, float u, float y, float dC, float dFoot, float dEdge, float s) {
  // vapour boiling up off the face: densest low, rolling over the crest, rising faster as it climbs
  vec2 q = vec2(u * 0.75 + s * 5.0, log(1.0 + y * 0.22) * 3.6 - uTime * 0.74);
  float n = fbm(q + vec2(fbm(q * 1.7) * 0.9, 0.0));
  float dens = smoothstep(0.28, 0.62, n) * (0.35 + 0.75 * max(exp(-y / 1.8), exp(-abs(dC) / 0.5))) * (0.55 + 0.45 * k);
  // grey in its rolls so it reads as a body on pale stone, warm white where it's lit
  vec3 c = mix(vec3(0.21, 0.19, 0.25), vec3(1.05, 1.0, 0.95), smoothstep(0.45, 0.8, n));
  float a = min(0.68, dens * 1.58) * (1.0 - smoothstep(0.05, 0.42, dC));
  vec3 col = c * a + vec3(1.0, 0.7, 0.5) * exp(-dFoot / 0.25) * 0.25 * k;
  // condensation beads on the glass
  vec2 b = vec2(u, y + uTime * 0.055) * 3.4; vec2 bi = floor(b);
  float bead = step(0.75, h21(bi + s)) * (1.0 - smoothstep(0.05, 0.15, length(fract(b) - h22(bi))));
  col = mix(col, vec3(1.0, 0.97, 0.93), bead * 0.6); a = max(a, bead * 0.5);
  return vec4(col, a);
}
`,
};
