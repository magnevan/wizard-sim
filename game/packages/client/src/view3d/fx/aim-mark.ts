/**
 * The players' own aim marks (a placed spell's circle, a held burst's cone, line or ring, a held rock's splash): no
 * drawn line, the edge is made of the element that is coming, and the middle stays empty.
 * why: design/2026-12-26-aim-marks-are-the-element
 *
 * The marks are floor strips in the batch's aim buffer (standins-batch.ts), so however many show, they are its two
 * draws. The strip carries, per vertex, how far it is from the shape's edge; the shader draws the element there. The
 * buffer's `color` holds (past the far edge, past the sides, the radius (minus it for an open shape), strength) and its `anchor` (place in the shape's own
 * frame x and y, element + 1, how deep the edge reaches). Everything is patterned in the shape's own frame, so the
 * embers ride with the cursor instead of flashing by under it. Anchor zero is a plain coloured triangle.
 */
import * as THREE from 'three';
import { EL } from '@wizard-sim/sim';
import { HASH, NOISE } from './glsl';
import { premulMaterial } from './particles';
import type { Batch } from './standins-batch';

const VERT = /* glsl */ `
in vec4 color; in vec4 anchor;
out vec4 vC; out vec4 vA;
// Depth-tested as if it lay NEAR nearer the camera: a step or slab that covers it by a little doesn't hide it, a body does.
const float NEAR = 0.3;
void main() {
  vC = color; vA = anchor;
  vec4 v = modelViewMatrix * vec4(position, 1.0), n = projectionMatrix * (v + vec4(0.0, 0.0, NEAR, 0.0));
  gl_Position = projectionMatrix * v; gl_Position.z = n.z / n.w * gl_Position.w;
}
`;
const FRAG = /* glsl */ `
${HASH}
${NOISE}
uniform float uT, uGhost, uHour;
in vec4 vC; in vec4 vA;
out vec4 fxColor;
const float TAU = 6.2831853;
float h1(vec2 id, float k) { return fxH3(vec3(id, k)); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
// a small sign, five kinds, about 1 across
float sign5(vec2 p, float k) {
  float d = seg(p, vec2(0.0, -0.42), vec2(0.0, 0.42));
  if (k < 1.0) return min(d, min(seg(p, vec2(0.0, 0.42), vec2(0.28, 0.12)), seg(p, vec2(0.0, 0.42), vec2(-0.28, 0.12))));
  if (k < 2.0) return min(d, abs(length(p - vec2(0.0, 0.12)) - 0.2));
  if (k < 3.0) return min(d, min(seg(p, vec2(-0.26, 0.2), vec2(0.26, -0.06)), seg(p, vec2(-0.26, -0.1), vec2(0.0, -0.22))));
  if (k < 4.0) return min(seg(p, vec2(-0.24, -0.4), vec2(0.0, 0.4)), min(seg(p, vec2(0.24, -0.4), vec2(0.0, 0.4)), seg(p, vec2(-0.14, -0.08), vec2(0.14, -0.08))));
  return min(d, seg(p, vec2(-0.24, 0.24), vec2(0.24, 0.24)));
}
vec4 cov(vec3 c, float a) { a = clamp(a, 0.0, 1.0); return vec4(c * a, a); }
vec4 over(vec4 t, vec4 b) { return t + b * (1.0 - t.a); }
// the edge cut into cells, k of them a unit (a whole number of them round a circle)
float cells(vec2 p, bool side, float k) {
  if (side) return (abs(p.x) + abs(p.y)) * k;
  float turn = atan(p.y, p.x) / TAU + 0.5;
  return turn * (vC.b > 0.0 ? max(5.0, floor(TAU * vC.b * k)) : -TAU * vC.b * k);
}
float bell(float x) { return exp(-x * x); }
void main() {
  float el = vA.z - 1.0, amt = vC.a;
  if (vA.z < 0.5) { fxColor = vec4(vC.rgb * vC.a, vC.a) * uGhost; return; }
  vec2 p = vA.xy; float deep = vA.w, sd = max(vC.x, vC.y);
  bool side = vC.y > vC.x;
  if (sd > 0.3 || amt < 0.004) discard;
  float n = fbm3(vec3(p * 1.7, uT * 0.15 + 9.0)), ragged = (n - 0.5) * min(0.5, deep * 0.7);
  // 1 at the edge, gone "deep" inside it
  float band = smoothstep(-deep, -0.07 * deep, sd + ragged) * (1.0 - smoothstep(-0.02, 0.12, sd + ragged * 0.35));
  if (band < 0.004) discard;
  vec4 o;
  if (abs(el - ${EL.fire}.0) < 0.5) {
    // cracks of heat in a scorched bed, and live embers, each breathing on its own
    float crack = pow(1.0 - abs(vnoise3(vec3(p * 2.6 + n, 4.0)) * 2.0 - 1.0), 9.0), lit = smoothstep(0.25, 0.7, vnoise3(vec3(p * 1.4, uT * 0.8)));
    o = cov(vec3(0.16, 0.022, 0.004), band * 0.5);
    o = over(cov(mix(vec3(0.8, 0.09, 0.005), vec3(2.2, 0.75, 0.08), lit), crack * band * (0.45 + 0.5 * lit)), o);
    for (int k = 0; k < 2; k++) {
      vec2 g = p * (k == 0 ? 3.4 : 6.5) + float(k) * 7.3, id = floor(g), q = fract(g) - 0.5; float h = h1(id, 1.0 + float(k)), on = step(0.4, h);
      q -= (vec2(h1(id, 3.0), h1(id, 4.0)) - 0.5) * 0.55;
      float puls = 0.5 + 0.5 * sin(uT * (1.5 + 3.0 * h) + h * 40.0), d = length(q), s = 0.09 + 0.12 * fract(h * 7.0);
      float core = (1.0 - smoothstep(s * 0.5, s, d)) * on * smoothstep(0.1, 0.4, band);
      o = over(cov(mix(vec3(1.4, 0.22, 0.01), vec3(3.0, 1.4, 0.25), puls), core), o);
      o.rgb += vec3(1.0, 0.18, 0.01) * exp(-d * d * 14.0) * on * band * (0.15 + 0.35 * puls);
    }
  } else if (abs(el - ${EL.cold}.0) < 0.5) {
    // rime: feathers of frost of uneven length growing in from the edge, bare here and there
    float lean = (vnoise3(vec3(p * 1.6, 6.0)) - 0.5) * 2.4, patchy = smoothstep(0.3, 0.6, vnoise3(vec3(p * 1.7, 12.0))), frost = 0.0;
    for (int k = 0; k < 2; k++) {
      float c = cells(p, side, k == 0 ? 2.7 : 5.6), id = floor(c), h = h1(vec2(id, side ? 1.0 : 0.0), 1.0 + float(k)), len = deep * (k == 0 ? 0.3 + 1.0 * h * h : 0.15 + 0.4 * h);
      float down = clamp(-sd / len, 0.0, 1.0), f = abs(fract(c) - 0.5 + (h - 0.5) * 0.7 + lean * down * 0.2);
      frost = max(frost, (1.0 - smoothstep(0.02, 0.05 + 0.2 * (1.0 - down), f)) * step(-len, sd) * step(0.18, fract(h * 13.0)) * (0.4 + 0.6 * h));
    }
    float grain = smoothstep(0.4, 0.75, vnoise3(vec3(p * 10.0, 2.0)));
    o = cov(vec3(0.3, 0.55, 0.8), band * (0.16 + 0.2 * grain) * (0.5 + 0.5 * patchy));
    o = over(cov(vec3(0.75, 0.95, 1.1), frost * (1.0 - smoothstep(0.0, 0.05, sd + ragged * 0.3)) * (0.18 + 0.4 * patchy)), o);
  } else if (abs(el - ${EL.water}.0) < 0.5) {
    // wet ground, and one or two broad soft crests running in along the edge, broken where the light misses them
    float crest = 0.5 + 0.5 * sin(sd / deep * 10.0 + uT * 1.8 + n * 9.0), lit = smoothstep(0.36, 0.66, vnoise3(vec3(p * 1.4, uT * 0.3 + 8.0)));
    o = cov(vec3(0.01, 0.13, 0.17), band * 0.46);
    o = over(cov(vec3(0.3, 0.85, 0.95), band * (0.12 + 0.34 * crest * crest * lit)), o);
    o = over(cov(vec3(0.75, 1.05, 1.08), band * pow(crest, 6.0) * lit * lit * 0.4), o);
  } else if (abs(el - ${EL.life}.0) < 0.5) {
    // golden light with leaves lying in it
    vec2 g = p * 2.4, id = floor(g), q = fract(g) - 0.5; float h = h1(id, 1.0), t = h * TAU + sin(uT * 1.2 + h * 9.0) * 0.25;
    q -= (vec2(h1(id, 2.0), h1(id, 3.0)) - 0.5) * 0.4; q = mat2(cos(t), -sin(t), sin(t), cos(t)) * q;
    float leaf = 1.0 - smoothstep(0.75, 1.0, length(q * vec2(5.0, 2.2)) + abs(q.x) * 2.0), rib = smoothstep(0.0, 0.05, abs(q.x));
    o = cov(vec3(0.2, 0.16, 0.006), band * 0.54);
    o = over(cov(mix(vec3(0.12, 0.4, 0.04), vec3(1.25, 0.92, 0.2), smoothstep(0.25, 0.75, h1(id, 5.0))) * (0.75 + 0.25 * rib), leaf * smoothstep(0.12, 0.45, band)), o);
  } else if (abs(el - ${EL.lightning}.0) < 0.5) {
    // a thread of current crawling along the edge, struck anew a few times a second
    float beat = uT * 3.1, z = floor(beat) * 7.0, live = 1.0 - 0.7 * fract(beat);
    float j = (vnoise3(vec3(p * 2.2, z)) - 0.5) * 0.9 + (vnoise3(vec3(p * 7.0, z + 3.0)) - 0.5) * 0.3;
    float d = abs(sd + deep * 0.3 + j * deep * 0.8), gap = smoothstep(0.25, 0.5, vnoise3(vec3(p * 0.9, z + 11.0)));
    o = cov(vec3(0.13, 0.05, 0.32), band * 0.42);
    o = over(cov(vec3(1.0, 0.72, 1.9), (1.0 - smoothstep(0.008, 0.034, d)) * gap * live * 0.9), o);
    o.rgb += vec3(0.24, 0.11, 0.62) * exp(-d * 12.0) * gap * live * 0.45;
  } else if (abs(el - ${EL.earth}.0) < 0.5) {
    // grit and small stones shaken up along the edge
    o = cov(vec3(0.12, 0.07, 0.035), band * (0.34 + 0.3 * smoothstep(0.3, 0.7, vnoise3(vec3(p * 8.0, 5.0)))));
    vec2 g = p * 3.0, id = floor(g), q = fract(g) - 0.5; float h = h1(id, 1.0);
    q -= (vec2(h1(id, 2.0), h1(id, 3.0)) - 0.5) * 0.45;
    float s = 0.12 + 0.18 * h1(id, 4.0), a = atan(q.y, q.x), d = length(q) * (1.0 + 0.16 * sin(a * 3.0 + h * 30.0) + 0.08 * sin(a * 5.0 + h * 70.0)), on = step(0.3, h) * smoothstep(0.15, 0.4, band);
    o = over(cov(vec3(0.03, 0.02, 0.015), (1.0 - smoothstep(s * 0.8, s * 1.4, length(q - vec2(0.05, 0.07)))) * on * 0.5), o);
    o = over(cov(mix(vec3(0.42, 0.28, 0.17), vec3(0.78, 0.6, 0.42), 1.0 - smoothstep(-0.8, 0.6, dot(q, vec2(0.5, 0.85)) / s)), (1.0 - smoothstep(s * 0.85, s, d)) * on), o);
  } else if (abs(el - ${EL.arcane}.0) < 0.5) {
    // slow curling wisps
    vec2 q = p * 1.5 + vec2(n, vnoise3(vec3(p * 1.4, uT * 0.2 + 40.0))) * 1.6;
    float wisp = pow(1.0 - abs(vnoise3(vec3(q, uT * 0.25)) * 2.0 - 1.0), 8.0), fine = pow(1.0 - abs(vnoise3(vec3(q * 2.3, uT * 0.3 + 20.0)) * 2.0 - 1.0), 9.0);
    o = cov(vec3(0.17, 0.012, 0.13), band * 0.4);
    o = over(cov(vec3(1.25, 0.3, 0.85), clamp(wisp * 0.6 + fine * 0.45, 0.0, 1.0) * band * 0.75), o);
  } else if (abs(el - ${EL.shield}.0) < 0.5) {
    // the foot of a glass wall: one soft clear pane with a glint that travels, a little gold at its lip
    float pane = bell((sd + 0.2) / 0.15), glint = smoothstep(0.45, 0.8, vnoise3(vec3(p * 1.1, uT * 0.7)));
    o = cov(vec3(0.62, 0.42, 0.1), bell((sd + 0.03) / 0.05) * 0.3);
    o = over(cov(mix(vec3(0.5, 0.75, 0.8), vec3(0.95, 1.15, 1.15), glint), pane * (0.28 + 0.34 * glint)), o);
  } else if (abs(el - ${EL.sigil}.0) < 0.5) {
    // written signs, no ring round them
    float size = min(0.46, deep * 0.62), c = cells(p, side, 0.9 / size), k = h1(vec2(floor(c), 3.0), 1.0);
    vec2 q = vec2(fract(c) - 0.5, -(sd + size * 0.62) / size);
    float s = (1.0 - smoothstep(0.035, 0.11, sign5(q * 1.05, floor(k * 5.0)))) * step(abs(q.y), 0.6), live = 0.65 + 0.35 * sin(uT * 1.6 + k * 30.0);
    o = cov(vec3(0.12, 0.0, 0.17), band * 0.34);
    o = over(cov(vec3(1.3, 0.5, 1.6), s * live), o);
  } else if (abs(el - ${EL.ice}.0) < 0.5) {
    // splinters of ice, uneven and leaning, one face lit and one in shade
    o = cov(vec3(0.2, 0.42, 0.55), band * 0.28);
    for (int k = 0; k < 2; k++) {
      float c = cells(p, side, k == 0 ? 2.6 : 4.3), id = floor(c), z = float(k) * 2.0 + (side ? 1.0 : 0.0), h = h1(vec2(id, z), 2.0), g = h1(vec2(id, z), 7.0);
      float len = deep * (k == 0 ? 0.55 : 0.3) * (0.5 + h), in01 = clamp(-sd / len, 0.0, 1.0), f = fract(c) - 0.5 + (g - 0.5) * (0.3 + 0.7 * in01), wide = 0.16 + 0.18 * h;
      float shard = (1.0 - smoothstep(wide - 0.05, wide, abs(f) + in01 * wide)) * step(-len, sd) * step(0.22, g) * (1.0 - smoothstep(0.0, 0.04, sd + (h - 0.5) * 0.12));
      o = over(cov(f < 0.0 ? vec3(0.85, 1.05, 1.15) : vec3(0.26, 0.55, 0.74), shard * 0.8), o);
    }
  } else if (abs(el - ${EL.steam}.0) < 0.5) {
    // a low roll of vapour
    float puff = smoothstep(0.38, 0.72, fbm3(vec3(p * 2.0, uT * 0.55)));
    o = cov(vec3(0.35, 0.38, 0.42), band * 0.16);
    o = over(cov(vec3(0.95, 0.98, 1.02), puff * band * 0.62), o);
  } else o = cov(vec3(0.75, 0.72, 0.8), band * (0.2 + 0.25 * n));
  fxColor = vec4(o.rgb * uHour, o.a) * amt * uGhost;
}`;

const uT = { value: 0 }, uHour = { value: 1 };
/** The clock every mark breathes by (s), and how bright they are at this hour (1 by day). */
export const markTime = (t: number, hour: number): void => { uT.value = t; uHour.value = hour; };

/** The aim buffer's material; `ghost` (0..1): the faint second pass, through whatever covers the floor. */
export function markMaterial(ghost = 0): THREE.ShaderMaterial {
  const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, uniforms: { uT, uHour, uSeed: { value: 0 }, uGhost: { value: ghost || 1 } } }));
  return Object.assign(m, ghost ? { depthFunc: THREE.GreaterDepth } : { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
}

/** How far in from the edge a mark's element reaches (u), and how far past it the strip goes on for ragged edges. */
const DEEP = 0.68, OUT = 0.15;
const TAU = Math.PI * 2;
/** One corner of a strip: where it is (sim u), its place in the shape's frame, how far past the far edge and past the sides, and its strength. */
type P = readonly [x: number, y: number, lx: number, ly: number, far: number, side: number, amt: number];

function quads(B: Batch, el: number, deep: number, round: number, rows: readonly (readonly P[])[]): void {
  const b = B.aimBuf, put = (p: P): void => {
    b.anchor = [p[2], p[3], el + 1, deep];
    b.vert(p[0], B.gy(p[0], p[1]), p[1], p[4], p[5], round, p[6]);
  };
  for (let j = 0; j + 1 < rows.length; j++) for (let k = 0; k + 1 < rows[j].length; k++) {
    const a = rows[j][k], c = rows[j][k + 1], d = rows[j + 1][k + 1], e = rows[j + 1][k];
    if (a[6] + c[6] + d[6] + e[6] <= 0) continue;
    put(a); put(c); put(d); put(a); put(d); put(e);
  }
  b.anchor = [0, 0, 0, 0];
}

/** A circle on the floor, its rim made of element `el`. */
export function markDisc(B: Batch, x: number, y: number, r: number, el: number, amt = 1): void {
  if (r <= 0.05) return;
  const deep = Math.min(DEEP, r * 0.55), n = Math.max(14, Math.ceil((TAU * r) / 0.4));
  const rows = [-deep * 1.3, -deep * 0.6, 0, OUT].map((e): P[] => {
    const q = Math.max(0, r + e);
    return Array.from({ length: n + 1 }, (_, k): P => { const t = ((k % n) / n) * TAU, lx = Math.cos(t) * q, ly = Math.sin(t) * q; return [x + lx, y + ly, lx, ly, q - r, -9, amt]; });
  });
  quads(B, el, deep, r, rows);
}

/** The spot itself, where a cast will land: a pinch of the element. */
export function markSpot(B: Batch, x: number, y: number, el: number, amt = 1): void {
  const r = 0.34, n = 12;
  quads(B, el, 0.3, r, [0, r].map((q): P[] => Array.from({ length: n + 1 }, (_, k): P => { const t = ((k % n) / n) * TAU, lx = Math.cos(t) * q, ly = Math.sin(t) * q; return [x + lx, y + ly, lx, ly, q ? 0.14 : -0.12, -9, amt]; })));
}

/** A cone from (x, y) toward `face`, `half` rad to each side: its far edge in full, its sides fading toward the caster. */
export function markFan(B: Batch, x: number, y: number, r: number, face: number, half: number, el: number, amt = 1): void {
  if (half > Math.PI - 0.1) { markDisc(B, x, y, r, el, amt); return; }
  const deep = Math.min(DEEP, r * 0.55), cols = Math.max(2, Math.ceil((half * r) / 0.4)), m = Math.max(3, Math.ceil(r / 0.6)), r0 = Math.min(0.5, r * 0.2);
  const radii = [...Array.from({ length: m + 1 }, (_, j) => r0 + ((r - r0) * j) / m), r + OUT];
  quads(B, el, deep, -r, radii.map((q): P[] => {
    const over = OUT / q, a = amt * Math.min(1, Math.max(0, (q / r - 0.12) / 0.7));
    const at = (da: number): P => { const t = face + da; return [x + Math.cos(t) * q, y + Math.sin(t) * q, Math.cos(da) * q, Math.sin(da) * q, q - r, (Math.abs(da) - half) * q, a]; };
    return [at(-half - over), ...Array.from({ length: cols * 2 + 1 }, (_, k) => at(half * (k / cols - 1))), at(half + over)];
  }));
}

/** A lane along `pts`, `half` u to each side; `fade`: its strength grows from nothing at its start, as a burst's does. */
export function markLane(B: Batch, pts: readonly (readonly [number, number])[], half: number, el: number, amt = 1, fade = false): void {
  const deep = Math.min(DEEP, half * (fade ? 0.95 : 1.6)), cuts: [number, number, number, number, number][] = [];
  let s = 0, total = 0;
  for (let k = 0; k + 1 < pts.length; k++) total += Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]);
  if (total < 0.05) return;
  for (let k = 0; k + 1 < pts.length; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[k + 1], L = Math.hypot(bx - ax, by - ay);
    if (L < 1e-4) continue;
    const dx = (bx - ax) / L, dy = (by - ay) / L, last = s + L > total - 1e-3, n = Math.max(1, Math.ceil(L / 0.6));
    for (let q = cuts.length ? 1 : 0; q <= n; q++) cuts.push([ax + (dx * L * q) / n, ay + (dy * L * q) / n, dx, dy, s + (L * q) / n]);
    if (last) cuts.push([bx + dx * OUT, by + dy * OUT, dx, dy, total + OUT]);
    s += L;
  }
  // (the start's own edge is left open: a lane begins at the caster, or at the wall's first post)
  quads(B, el, deep, -total, cuts.map(([x, y, dx, dy, at]): P[] => {
    const a = fade ? amt * Math.min(1, Math.max(0, (at / total - 0.05) / 0.5)) : amt;
    return [-half - OUT, -half, 0, half, half + OUT].map((o): P => [x - dy * o, y + dx * o, at, o, at - total, Math.abs(o) - half, a]);
  }));
}
