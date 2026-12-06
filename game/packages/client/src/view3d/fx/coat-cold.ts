/**
 * The Cold coat on Shield's force field (coat-kit.ts): rime creeping over the glass from its edges, ice teeth along the crest.
 */
import type { CoatLook } from './coat-kit';

export const COAT_COLD: CoatLook = {
  id: 2,
  fn: 'coatCold',
  glsl: /* glsl */ `
vec4 coatCold(float k, float u, float y, float dC, float dFoot, float dEdge, float s) {
  // rime creeping in from the foot, the edges and the crest, further with more runes
  float from = min(min(dFoot, dEdge), max(0.0, -dC));
  float reach = 0.5 + 1.7 * k;
  float n = fbm(vec2(u, y) * 1.2 + s * 7.0);
  float m = 1.0 - smoothstep(reach * 0.55, reach, from + (n - 0.5) * 1.4);
  vec2 q = vec2(u, y) * 2.6 + s * 11.0;
  float vein = (1.0 - smoothstep(0.0, 0.045, cellEdge(q))) * 0.9 + (1.0 - smoothstep(0.0, 0.03, cellEdge(q * 2.4 + 3.1))) * 0.6;
  vein *= smoothstep(0.0, 0.4, m);
  float film = m * 0.5;
  vec3 col = vec3(0.2, 0.32, 0.46) * film + vec3(0.92, 0.98, 1.0) * vein * 1.1;
  float a = film + vein * 0.55;
  // ice teeth along the crest, serrated, a dark steel line at their foot
  float tu = u * 2.4 + s * 3.0, x = fract(tu), id = floor(tu);
  float th = (0.14 + 0.28 * h21(vec2(id, 3.0))) * (0.45 + 0.55 * k);
  float tooth = step(-0.05, dC) * step(dC, th * (1.0 - abs(2.0 * x - 1.0)));
  vec3 facet = mix(vec3(0.62, 0.84, 0.98), vec3(0.95, 1.0, 1.0), step(0.5, x));
  col = mix(col, facet, tooth); a = max(a, tooth * 0.92);
  float steel = exp(-abs(dC + 0.03) / 0.025) * 0.7;
  col = mix(col, vec3(0.09, 0.2, 0.42), steel * 0.8); a = max(a, steel);
  // glints twinkling, stepped
  vec2 g = vec2(u, y) * 3.0; vec2 gi = floor(g);
  float on = step(0.82, h21(gi + floor(uTime * 1.7)));
  float glint = on * exp(-length(fract(g) - h22(gi)) * 22.0) * m;
  col += vec3(1.0) * glint * 1.5; a += glint * 0.6;
  return vec4(col, a);
}
`,
};
