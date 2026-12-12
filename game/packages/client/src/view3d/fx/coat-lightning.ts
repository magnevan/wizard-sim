/**
 * The Lightning coat on Shield's force field (coat-kit.ts): still, jagged bolts across the glass on jittered beats, charged air in it.
 */
import type { CoatLook } from './coat-kit';

export const COAT_LIGHTNING: CoatLook = {
  id: 4,
  fn: 'coatLightning',
  glsl: /* glsl */ `
vec4 coatLightning(float k, float u, float y, float dC, float dFoot, float dEdge, float s) {
  float charge = 0.22 + 0.1 * k;
  vec3 col = vec3(0.055, 0.018, 0.16) * charge; float a = charge;
  // still, jagged bolts across the face, fired on jittered beats, flashing then dying as afterimages
  float W = 3.25, ci = floor(u / W);
  for (int j = -1; j <= 1; j++) {
    float c = ci + float(j), rate = 1.1 + 0.9 * k;
    float tb = uTime * rate + h21(vec2(c, 9.0 + s)), beat = floor(tb), age = fract(tb) / rate;
    if (h21(vec2(c, beat)) > 0.75 + 0.25 * k) continue;
    float u0 = c * W + h21(vec2(c, beat + 1.3)) * W * 0.5, len = 1.25 + 1.95 * h21(vec2(c, beat + 2.7));
    float f = (u - u0) / len;
    if (f < 0.0 || f > 1.0) continue;
    // Discharge from alternating rails and taper before reaching the other side.
    float rail = step(0.5, h21(vec2(c, beat + 4.1)));
    float y0 = rail * (y - dC);
    float y1 = mix(rail, 1.0 - rail, 0.35 + 0.5 * h21(vec2(c, beat + 5.3))) * (y - dC);
    float kn = f * 8.0, i0 = floor(kn), fr = fract(kn);
    float j0 = (h21(vec2(i0, beat + c * 3.1)) - 0.5) * 0.8 * step(0.5, i0);
    float j1 = (h21(vec2(i0 + 1.0, beat + c * 3.1)) - 0.5) * 0.8 * step(i0 + 1.0, 7.5);
    float d = abs(y - mix(y0, y1, f) - mix(j0, j1, fr));
    float life = (1.0 - smoothstep(0.68, 1.0, f)) * exp(-max(age - 0.06, 0.0) * 5.5);
    // A short fork peels away from the same jagged channel.
    float fork = abs(y - mix(y0, y1, f) - mix(j0, j1, fr) - (f - 0.4) * 1.7);
    float branch = exp(-fork / 0.028) * smoothstep(0.39, 0.42, f) * (1.0 - smoothstep(0.42, 0.76, f));
    float core = (exp(-d / 0.034) + branch * 0.63) * life, glow = exp(-d / 0.14) * life, ink = exp(-d / 0.3) * life;
    // a dark violet halo under each bolt, so it reads on the pale stone
    col = col * (1.0 - ink * 0.55) + vec3(0.1, 0.03, 0.22) * ink * 0.55;
    col += vec3(2.2, 2.1, 2.4) * core + vec3(1.0, 0.8, 1.5) * glow;
    a = a * (1.0 - ink * 0.55) + ink * 0.55 + core * 0.8 + glow * 0.35;
  }
  // charged air in the glass: faint violet veins; filaments clinging to the edges
  float vein = (1.0 - smoothstep(0.0, 0.035, cellEdge(vec2(u, y) * 1.5 + s * 5.0))) * (0.04 + 0.08 * k);
  float fil = exp(-dEdge / 0.12) * step(0.6, vnoise(vec2(y * 9.0, floor(uTime * 12.0)))) * k;
  col += vec3(0.6, 0.45, 1.0) * vein + vec3(0.85, 0.8, 1.0) * fil; a += vein * 0.6 + fil * 0.5;
  return vec4(col, a);
}
`,
};
