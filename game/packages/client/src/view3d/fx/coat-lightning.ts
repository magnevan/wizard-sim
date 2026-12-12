/** A travelling discharge and its reflection on the glass. */
import type { CoatLook } from './coat-kit';

export const COAT_LIGHTNING: CoatLook = {
  id: 4,
  fn: 'coatLightning',
  glsl: /* glsl */ `
vec4 coatLightning(float k, float u, float y, float dC, float dFoot, float dEdge, float s) {
  // Each leader runs along one continuous channel. New paths form only
  // between pulses, when both the head and the trailing forks have faded.
  float time = uTime * 6.8 + s;
  float trail = mod(time - u + 0.6, 9.0) - 0.6;
  float wave = floor((time - u + 0.6) / 9.0);
  float seed = s + wave * 17.1;
  float lift = 0.28 * smoothstep(0.0, 0.6, trail) * (1.0 - smoothstep(2.0, 4.8, trail));
  vec2 q = vec2(u, y) + coatParallax() * lift;
  float spine = 2.18 + 1.26 * sin(q.x * 1.14 + seed);
  // Linear interpolation keeps the corners sharp.
  float jag = 0.0;
  for (int j = 0; j < 3; j++) {
    float freq = exp2(float(j)) * 2.3;
    float x = q.x * freq, i = floor(x);
    vec2 h = vec2(i, seed + freq);
    jag += (mix(h21(h), h21(h + vec2(1.0, 0.0)), fract(x)) - 0.5) * 2.1 / freq;
  }
  float dy = q.y - spine - jag;
  float head = exp(-abs(trail) * 5.0);
  float fade = smoothstep(-0.22, 0.0, trail) * exp(-max(0.0, trail) * 0.42) * (1.0 - smoothstep(5.0, 7.0, trail));
  float f = fract(q.x * 0.76 + seed);
  float side = sign(sin(floor(q.x * 0.76 + seed) * 7.2 + seed));
  float fork = abs(dy + side * (1.35 * f + jag * f));
  float branch = exp(-fork * 20.0) * (1.0 - smoothstep(0.0, 0.8, f));
  float core = (exp(-abs(dy) * 22.0) + branch * 1.18) * fade;
  float halo = (exp(-abs(dy) * 4.2) + 0.22 * exp(-fork * 6.0) * (1.0 - smoothstep(0.1, 0.76, f))) * (fade + head);
  float reflection = exp(-abs(dy + 1.8 * lift) * 5.0) * fade;
  float a = 0.31 + 0.35 * halo + core;
  vec3 col = vec3(0.045, 0.014, 0.15) * a;
  col += k * (vec3(0.39, 0.14, 1.0) * (halo + reflection * 0.53)
            + vec3(2.2, 2.15, 2.8) * core + vec3(0.63, 0.78, 1.0) * head * exp(-abs(dy) * 3.0));
  return vec4(col, min(a, 1.0));
}
`,
};
