/** Anti-magic wards etched into the glass. */
import type { CoatLook } from './coat-kit';

export const COAT_ARCANE: CoatLook = {
  id: 6,
  fn: 'coatArcane',
  glsl: /* glsl */ `
float wardStroke(vec2 p, vec2 a, vec2 b) {
  vec2 d = b - a;
  return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0));
}
// Five carved binding marks. Mirror the cuts around a central spine.
float wardMark(vec2 p, float kind) {
  p.x = abs(p.x);
  float d = wardStroke(p, vec2(0.0, -0.78), vec2(0.0, 0.78));
  if (kind < 1.0) {
    d = min(d, wardStroke(p, vec2(0.0, -0.1), vec2(0.48, 0.45)));
    d = min(d, wardStroke(p, vec2(0.48, 0.45), vec2(0.48, 0.76)));
    d = min(d, wardStroke(p, vec2(0.0, -0.28), vec2(0.32, -0.58)));
  } else if (kind < 2.0) {
    d = wardStroke(abs(p), vec2(0.0, 0.63), vec2(0.44, 0.0));
    d = min(d, wardStroke(p, vec2(0.0, -0.29), vec2(0.0, 0.29)));
    d = min(d, wardStroke(p, vec2(0.31, 0.0), vec2(0.65, 0.0)));
  } else if (kind < 3.0) {
    d = min(d, wardStroke(abs(p), vec2(0.0, 0.69), vec2(0.46, 0.27)));
    d = min(d, wardStroke(p, vec2(0.0), vec2(0.34, 0.0)));
  } else if (kind < 4.0) {
    d = wardStroke(p, vec2(0.0, -0.72), vec2(0.43, -0.26));
    d = min(d, wardStroke(p, vec2(0.43, -0.26), vec2(0.43, 0.62)));
    d = min(d, wardStroke(p, vec2(0.0, -0.23), vec2(0.0, 0.76)));
    d = min(d, wardStroke(p, vec2(0.0, 0.25), vec2(0.43, 0.52)));
  } else {
    d = wardStroke(abs(p), vec2(0.0), vec2(0.43, 0.62));
    d = min(d, wardStroke(abs(p), vec2(0.0, 0.62), vec2(0.43, 0.62)));
  }
  return d;
}
vec4 coatArcane(float k, float u, float y, float dC, float dFoot, float dEdge, float s) {
  float x = u + s * 3.0;
  float cell = floor(x / 2.85);
  vec2 h = h22(vec2(cell, s));
  float size = 0.72 + 0.39 * h.x;
  vec2 p = vec2(mod(x, 2.85) - 1.425 + (h.y - 0.5) * 0.48, y - 2.2 + 0.3 * sin(cell * 2.4 + s));
  p /= size;
  float kind = mod(cell * 2.0 + floor(s * 5.0), 5.0);
  float d = wardMark(p, kind);
  float beat = pow(0.5 + 0.5 * cos(uTime * 1.65 + h.y * 6.28), 3.0);
  float light = 0.46 + 0.54 * beat;
  // Broken diamond clasps close over the inscription as it brightens.
  vec2 q = abs(p);
  float clasp = abs(q.y + q.x * 0.82 - 1.19 + beat * 0.12);
  float cap = exp(-clasp * 39.0) * (1.0 - smoothstep(0.28, 0.65, q.x));
  float ink = exp(-d * 7.0);
  float stroke = 1.0 - smoothstep(0.022, 0.068, d);
  float edge = smoothstep(0.12, 0.85, dEdge);
  float a = 0.39 + 0.57 * ink * edge;
  vec3 col = vec3(0.105, 0.009, 0.15) * a;
  col += edge * k * (vec3(0.82, 0.03, 0.37) * exp(-d * 3.8) * light
       + vec3(1.45, 0.85, 1.14) * (stroke * (0.53 + light) + cap * light));
  return vec4(col, a);
}
`,
};
