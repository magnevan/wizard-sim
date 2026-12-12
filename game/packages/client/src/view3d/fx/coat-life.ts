/**
 * The Life coat on Shield's force field (coat-kit.ts): a green-gold glow with pollen motes rising, leaves off the crest, grass at the foot.
 */
import type { CoatLook } from './coat-kit';

export const COAT_LIFE: CoatLook = {
  id: 5,
  fn: 'coatLife',
  glsl: /* glsl */ `
vec4 coatLife(float k, float u, float y, float dC, float dFoot, float dEdge, float s) {
  // a green-gold glow through the glass, stronger towards the foot and the crest
  float film = (0.22 + 0.14 * k) * (0.7 + 0.5 * max(exp(-y / 1.2), exp(-abs(dC) / 0.6)));
  vec3 col = vec3(0.025, 0.31, 0.14) * film; float a = film;
  // A slow pulse travels up from the roots, lifting the pollen.
  float pulse = 0.5 + 0.5 * sin(y * 2.3 - uTime * 1.8 + sin(u * 1.6 + s));
  col += vec3(0.32, 0.85, 0.14) * pulse * exp(-y * 0.89) * k;
  // pollen motes rising through the glass, gold-white and green
  vec2 q = vec2(u * 1.9 + s * 7.0 + 0.37 * sin(y + uTime), y * 1.7 - uTime * 0.7); vec2 qi = floor(q);
  float has = step(1.0 - (0.23 + 0.29 * k), h21(qi));
  float d = length(fract(q) - h22(qi)), r = 0.07 + 0.06 * h21(qi + 2.0);
  float mote = has * exp(-d * d / (r * r)) * (0.6 + 0.4 * sin(uTime * 5.0 + h21(qi) * 30.0));
  col += mix(vec3(1.9, 1.8, 0.9), vec3(0.6, 1.7, 0.5), 0.35 + 0.65 * h21(qi + 1.0)) * mote * 1.4; a += mote * 0.7;
  // leaves of light drifting up off the crest
  vec2 lq = vec2(u * 1.3 + s * 3.0, dC * 2.2 - uTime * 0.9); vec2 li = floor(lq);
  vec2 lp = fract(lq) - h22(li); float ang = h21(li) * 6.28 + uTime;
  lp = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * lp;
  float leaf = step(0.55 - 0.25 * k, h21(li + 3.0)) * (1.0 - smoothstep(0.8, 1.0, length(lp * vec2(9.0, 18.0)))) * step(-0.6, dC);
  col = mix(col, vec3(0.45, 0.9, 0.35), leaf); a = max(a, leaf * 0.9);
  // grass and a few flowers along the foot
  float bu = u * 10.0 + s * 4.0, bx = fract(bu), bid = floor(bu);
  float bh = (0.3 + 0.5 * h21(vec2(bid, 1.0))) * (0.6 + 0.4 * k) * step(0.15, h21(vec2(bid, 2.0)));
  float sway = sin(uTime * 2.0 + bid) * 0.12 * y / max(bh, 0.01);
  float blade = step(y, bh) * step(abs(bx - 0.5 - sway), 0.2 * (1.0 - y / max(bh, 0.01)));
  col = mix(col, mix(vec3(0.15, 0.45, 0.12), vec3(0.45, 0.85, 0.3), y / max(bh, 0.01)), blade); a = max(a, blade);
  float flower = step(0.84, h21(vec2(bid, 7.0))) * (1.0 - smoothstep(0.07, 0.1, length(vec2((bx - 0.5) * 0.1, y - bh) * vec2(10.0, 1.0))));
  col = mix(col, h21(vec2(bid, 8.0)) < 0.5 ? vec3(1.0) : vec3(1.0, 0.7, 0.85), flower); a = max(a, flower);
  return vec4(col, a);
}
`,
};
