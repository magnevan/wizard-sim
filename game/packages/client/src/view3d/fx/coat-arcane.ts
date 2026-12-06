/**
 * The Arcane coat on Shield's force field (coat-kit.ts): glyph rings set in the glass, a white-hot plasma edge on the crest.
 */
import type { CoatLook } from './coat-kit';

export const COAT_ARCANE: CoatLook = {
  id: 6,
  fn: 'coatArcane',
  glsl: /* glsl */ `
vec4 coatArcane(float k, float u, float y, float dC, float dFoot, float dEdge, float s) {
  float film = 0.16 + 0.1 * k;
  vec3 col = vec3(0.3, 0.03, 0.3) * film; float a = film;
  // discrete glyph rings set in the glass, stepping round and pulsing on beats
  float sp = 3.4, R = 0.85 * (0.8 + 0.2 * k);
  vec2 p = vec2(mod(u + s * 7.0, sp) - sp * 0.5, y - 2.3);
  float r = length(p), ang = atan(p.y, p.x), rot = floor(uTime * 2.0) * 0.26;
  float beat = exp(-fract(uTime * 2.0) * 4.0) * 0.4;
  float ring = exp(-abs(r - R) / 0.022) + exp(-abs(r - R * 0.76) / 0.018) * 0.8;
  float tick = step(0.55, fract((ang + rot) * 16.0 / 6.2832)) * step(R * 0.78, r) * step(r, R * 0.97);
  float dia = exp(-abs(abs(p.x) + abs(p.y) - R * 0.46) / 0.02) * step(r, R * 0.7);
  float glyph = ring + tick * 0.7 + dia * 0.8;
  float dark = exp(-abs(r - R) / 0.08) * 0.5;
  col = mix(col, vec3(0.16, 0.02, 0.2), dark); a = max(a, dark);
  col += mix(vec3(0.95, 0.2, 0.85), vec3(1.0, 0.85, 1.0), 0.3) * glyph * (1.0 + beat); a += glyph * 0.7;
  // a white-hot plasma edge along the crest, wisps rising off it
  float plasma = exp(-abs(dC) / 0.05) * 1.2 + exp(-abs(dC) / 0.2) * 0.5;
  float wisp = step(0.0, dC) * smoothstep(0.55, 0.85, 1.0 - abs(fbm(vec2(u * 3.0, dC * 3.0 - uTime * 2.0)) * 2.0 - 1.0)) * exp(-dC / 0.25);
  col += vec3(1.0, 0.75, 1.0) * plasma * k + vec3(0.9, 0.2, 0.85) * wisp * k; a += (plasma * 0.5 + wisp * 0.5) * k;
  return vec4(col, a);
}
`,
};
