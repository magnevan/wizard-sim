/**
 * The Water coat on Shield's force field (coat-kit.ts): a thin sheet of water running down the glass, beads and foam.
 */
import type { CoatLook } from './coat-kit';

export const COAT_WATER: CoatLook = {
  id: 3,
  fn: 'coatWater',
  glsl: /* glsl */ `
vec4 coatWater(float k, float u, float y, float dC, float dFoot, float dEdge, float s) {
  float fall = uTime * 1.5;
  // The ridges of the moving sheet gather reflected light into curved lines.
  vec2 wave = vec2(u * 1.4 + s, y * 1.85 + fall);
  wave += 0.34 * sin(wave.yx * 1.65 + uTime * 0.48);
  float ridge = abs(vnoise(wave) - 0.51);
  float caustic = exp(-ridge * 30.0) * (0.08 + 0.78 * smoothstep(0.25, 0.77, vnoise(wave + 4.0)));
  // a thin sheet running down the glass, streaks stretched along the fall, the middle faster
  float st = vnoise(vec2(u * 6.0 + s * 13.0, y * 0.35 + fall));
  float st2 = vnoise(vec2(u * 14.0 + s * 3.0, y * 0.5 + fall * 1.5));
  float streak = smoothstep(0.72, 0.95, st) * 0.7 + smoothstep(0.8, 0.97, st2) * 0.5;
  float thick = 0.6 + 0.4 * fbm(vec2(u * 0.7 + s, y * 0.3 + fall * 0.3));
  float film = (0.26 + 0.18 * k) * thick;
  vec3 col = mix(vec3(0.02, 0.16, 0.26), vec3(0.08, 0.36, 0.46), smoothstep(0.5, 1.0, thick)) * film;
  float a = film;
  col += vec3(0.12, 0.64, 0.78) * caustic * k;
  // rivulets: thicker water, aqua, hiding what's behind rather than adding light (water never glows)
  float sa = streak * 0.3 * (0.6 + 0.4 * k);
  col = col * (1.0 - sa) + vec3(0.32, 0.62, 0.72) * sa; a = a * (1.0 - sa) + sa;
  // beads sliding down
  vec2 q = vec2(u * 3.0, y * 2.2 + uTime * 0.9); vec2 qi = floor(q);
  float bead = step(0.7 - 0.2 * k, h21(qi + 5.0)) * (1.0 - smoothstep(0.06, 0.11, length((fract(q) - h22(qi)) * vec2(1.0, 0.7))));
  col = mix(col, vec3(0.85, 0.97, 1.0), bead * 0.8); a = max(a, bead * 0.75);
  // foam pouring off the crest and splashing at the foot
  float foam = exp(-abs(dC) / 0.12) * smoothstep(0.4, 0.75, vnoise(vec2(u * 6.0, uTime * 3.0 + y * 2.0)));
  foam += exp(-dFoot / 0.2) * smoothstep(0.45, 0.8, vnoise(vec2(u * 5.0 + uTime * 0.5, uTime * 4.0)));
  foam *= (0.5 + 0.5 * k);
  col = mix(col, vec3(0.95, 0.99, 1.0), min(1.0, foam)); a = max(a, min(1.0, foam) * 0.85);
  return vec4(col, a);
}
`,
};
