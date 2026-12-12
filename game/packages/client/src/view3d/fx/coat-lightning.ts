/** Discharges split outwards from scattered points on the glass. */
import type { CoatLook } from './coat-kit';

export const COAT_LIGHTNING: CoatLook = {
  id: 4,
  fn: 'coatLightning',
  glsl: /* glsl */ `
// Fixed knots for the lifetime of a discharge. Interpolating between
// knots lets the bright tip follow the same channel as its afterglow.
float boltKink(float x, float seed) {
  vec2 i = vec2(floor(x), seed);
  return mix(h21(i), h21(i + vec2(1.0, 0.0)), fract(x)) - 0.5;
}
vec4 coatLightning(float k, float u, float y, float dC, float dFoot, float dEdge, float s) {
  float core = 0.0, glow = 0.0, echo = 0.0;
  vec2 ray = coatParallax();
  // Neighbouring cells overlap so forks cross segment boundaries.
  const float span = 5.4;
  for (int j = -1; j <= 1; j++) {
    float cell = floor(u / span) + float(j);
    vec2 clock = h22(vec2(cell, s + 13.7));
    float cycle = uTime * (0.98 + clock.x * 0.48) + clock.y;
    vec2 key = vec2(cell + s, floor(cycle));
    vec2 rnd = h22(key + 23.1);
    float age = (fract(cycle) - 0.10 * rnd.x) / (0.78 + 0.11 * rnd.y);
    if (age <= 0.0 || age >= 1.0) continue;
    vec2 start = vec2(cell * span, 0.62) + h22(key) * vec2(span, 3.15);
    vec2 delta = vec2(u, y) - start;
    if (length(delta) > 4.8) continue;
    float flash = smoothstep(0.0, 0.055, age) * exp(-age * 6.0);
    glow += flash * exp(-length(delta) * 3.8) * 2.2;
    for (int i = 0; i < 4; i++) {
      if (i == 3 && rnd.x < 0.58) break;
      float seed = h21(key + float(i) * 4.7 + 5.3) * 73.0;
      vec2 h = h22(vec2(seed, 1.7));
      float angle = rnd.y * 6.2832 + float(i) * 1.98 + h.x * 0.93;
      vec2 dir = vec2(cos(angle), sin(angle));
      float reach = 1.45 + 2.4 * h.y;
      float f = dot(delta, dir) / reach;
      if (f < 0.0 || f > 1.0) continue;
      float tip = age * (1.9 + h.x);
      float fade = smoothstep(-0.055, 0.04, tip - f) * exp(-max(0.0, age - f * 0.38) * 2.55);
      fade *= (1.0 - smoothstep(0.66, 1.0, f)) * (1.0 - smoothstep(0.72, 1.0, age));
      float lift = sin(f * 3.14159) * 0.25;
      vec2 across = vec2(-dir.y, dir.x);
      float path = (boltKink(f * 6.0, seed) * 0.72 + boltKink(f * 15.0, seed + 2.7) * 0.28) * smoothstep(0.0, 0.17, f);
      float offset = dot(delta + ray * lift, across) - path;
      float branch = offset - (f - 0.34) * sign(h.y - 0.5) * 2.3;
      float fork = exp(-abs(branch) * 31.0) * smoothstep(0.32, 0.36, f) * (1.0 - smoothstep(0.39, 0.69, f));
      float head = exp(-abs(tip - f) * 14.0);
      core += (exp(-abs(offset) * 24.0) + fork * 0.74) * fade * (1.0 + head);
      glow += exp(-abs(offset) * 5.8) * fade * (0.69 + head);
      echo += exp(-abs(offset + lift * 1.6) * 6.5) * fade;
    }
  }
  float a = min(1.0, 0.31 + 0.35 * glow + core);
  vec3 col = vec3(0.045, 0.014, 0.15) * a;
  col += k * (vec3(0.48, 0.26, 1.0) * (glow + echo * 0.44) + vec3(2.4, 2.35, 2.9) * core);
  return vec4(col, a);
}
`,
};
