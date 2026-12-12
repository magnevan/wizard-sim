/** Drifting orbital seals surrounded by a field of stars. */
import type { CoatLook } from './coat-kit';

export const COAT_ARCANE: CoatLook = {
  id: 6,
  fn: 'coatArcane',
  glsl: /* glsl */ `
vec4 coatArcane(float k, float u, float y, float dC, float dFoot, float dEdge, float s) {
  // Vary the centre, scale and inclination independently for each seal.
  float t = uTime, x = u + s * 4.0 - t * 0.26;
  float cell = floor(x / 8.0);
  vec2 h = h22(vec2(cell, s));
  vec2 p = vec2(mod(x, 8.0) - 4.0 + (h.x - 0.5) * 1.4,
                y - 2.25 + (h.y - 0.5) * 1.1 + 0.16 * sin(t + cell));
  float scale = 0.78 + 0.57 * h.x;
  p /= scale;
  float r = length(p);
  float angle = atan(p.y, p.x);
  float turn = t * 0.53 + h.y * 6.28;
  float arc = smoothstep(-0.56, 0.46, cos(angle - turn));
  float seal = exp(-abs(r - 0.82) * 32.0) * arc;
  float tilt = h.x * 4.0 + t * 0.16;
  vec2 q = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * p;
  vec2 orbit = vec2(1.48, 0.28 + 0.38 * h.y);
  float ring = exp(-abs(length(q / orbit) - 1.0) * 32.0);
  float star = length(q - orbit * vec2(cos(turn), sin(turn)));
  float spark = exp(-star * 9.0) + exp(-r * 6.0);
  float fade = smoothstep(0.0, 0.87, dEdge);
  vec2 sky = vec2(u + s - t * 0.12, y) * 1.85;
  vec2 pt = fract(sky) - 0.2 - h22(floor(sky)) * 0.6;
  float dust = exp(-length(pt) * 17.0) * (0.5 + 0.5 * sin(t * 2.0 + h21(floor(sky)) * 31.0));
  float a = 0.32 + 0.36 * exp(-r * r);
  vec3 col = vec3(0.13, 0.008, 0.21) * a;
  col += vec3(0.64, 0.04, 0.38) * exp(-abs(r - 0.79) * 3.0) * arc;
  col += vec3(1.0, 0.49, 0.92) * k * fade * (seal + ring * 0.78 + spark * 3.4 + dust * 1.6);
  return vec4(col, a);
}
`,
};
