/**
 * The Fire coat on Shield's force field (coat-kit.ts): the pane stays Shield's glass, and fire clings to it and comes off
 * it. Four layers:
 *
 *   - **on the glass** (`glsl`): the glass warmed orange from its foot, and tongues of flame licking up it (where, by mode);
 *   - **off it** (particle batches): painted burn-out flames standing on the crest and along the foot, dark soot rising
 *     off the top, embers; a hit flares out of the glass, an ally's shot through throws a gout of fire out the far side,
 *     a break flings the flames off with the shards;
 *   - **on the floor** (a decal): char along the seam with glowing cracks while it burns, cooling for a few seconds after;
 *   - **light**: warm orange along it, flaring with each hit.
 *
 * The fire catches from the foot just after the pane erupts, gutters (lower, redder, gaps, more soot) as its hold drains,
 * sinks with the pane when let go. More runes: taller tongues, more of them, a hotter core.
 *
 * `3d.coat.fire.mode` picks how the fire sits on the glass: 0 rim (it burns along the foot, the edges and the crest and
 * leaves the middle clear), 1 sheet (tongues climb the whole pane), 2 volume (the glass stays clear and warm; the flames
 * are a volume of painted flames hugging both faces).
 * why: code/2026-12-06-coated-fields
 */
import * as THREE from 'three';
import type { CoatHit, CoatLook, CoatSeg } from './coat-kit';
import { GroundDecal, type HeightAt } from './decal';
import { FIRE_TEX, SHEET_GLSL } from './fire-sheets';
import type { SpellLights } from './lights';
import { ParticleBatch } from './particles';
import { defKnob, setKnob } from '../../art/fx-knobs';
import { urlKnobs } from './knobs3d';

const MODE = defKnob('3d.coat.fire.mode', 0, { min: 0, max: 2, step: 1, help: 'Fire coat on Shield: 0 rim fire, 1 a sheet of tongues, 2 a volume of flames on both faces' });
{ const u = urlKnobs(); if (MODE.id in u) setKnob(MODE.id, u[MODE.id]); }
const uMode = { get value() { return MODE.v; }, set value(_v: number) { /* the knob owns it */ } };

/** The pane's height and its crest's (force-field.ts FIELD_H, CREST_DROP). */
const CREST = 4.9 - 0.45;
const NSEG = 24, NHIT = 8, NMEM = 24;
/** Standing flames, smoke and embers at most; per hit. */
const N_FLAME = 260, N_SMOKE = 80, N_EMBER = 160;
const HIT_FLAMES = 28, HIT_SMOKE = 3, HIT_EMBERS = 20;
/** Seconds the char along the seam lingers after the field is gone. */
const CHAR_LIFE = 3.5;

const grade = (k: number) => Math.max(0, Math.min(1, (k - 0.45) / 0.55));
/** How far the fire has caught (0..1) on a pane raised `age` s ago (force-field.ts: it rises SEAM_IN * 0.6 s in). */
const catchOf = (age: number) => Math.max(0, Math.min(1, ((age - 0.084) / 0.55 - 0.3) / 0.7));

// ---- on the glass ----------------------------------------------------------------------------------------------------

const GLASS = /* glsl */ `
uniform float uCFMode;
// tongues of flame rising from a line: p (along, up) on the pane, h how far above the line, reach how far they lick;
// returns (body, heat 0 hot .. 1 cool, outline just outside the body)
vec3 cfTongues(vec2 p, float h, float reach, float s) {
  float t = uTime;
  float n1 = fbm(vec2(p.x * 1.25 + s * 9.0, p.y * 0.85 - t * 3.4));
  float n2 = fbm(vec2(p.x * 3.1 + 11.0 + s, p.y * 2.3 - t * 6.0));
  float n = n1 * 0.6 + n2 * 0.4;
  float r = h / max(reach, 0.05);
  float th = 0.27 + 0.36 * clamp(r, 0.0, 2.0) + max(0.0, -h) * 3.0;
  float body = smoothstep(th - 0.012, th + 0.012, n);
  float line = max(0.0, smoothstep(th - 0.05, th - 0.015, n) - body);
  float heat = clamp(0.42 + r * 0.55 - (n - th) * 2.0, 0.0, 1.0);
  return vec3(body, heat, line);
}
vec3 cfMax(vec3 a, vec3 b) { return vec3(max(a.x, b.x), a.x > b.x ? a.y : b.y, max(a.z, b.z)); }
vec4 coatFire(float k, float u, float y, float dC, float dFoot, float dEdge, float s) {
  float g = clamp((k - 0.45) / 0.55, 0.0, 1.0), hold = vWall.x;
  float H = y - dC;
  float catchP = clamp(((1.0 - vIntro) - 0.3) / 0.7, 0.0, 1.0);
  float front = mix(-0.6, H + 1.5, catchP);
  float gut = 0.4 + 0.6 * hold;
  // the hits on this field: a blow flares the fire round it; an ally's shot through leaves a glowing hole
  float flare = 0.0, pass = 0.0;
  for (int i = 0; i < 16; i++) {
    if (float(i) >= uNHits) break;
    if (abs(uHitB[i].w - vWall.w) > 0.5) continue;
    float age = uTime - uHitA[i].w;
    if (age < 0.0) continue;
    float d = distance(vWorld, uHitA[i].xyz), amp = abs(uHitB[i].x);
    if (uHitB[i].z < 1.5) flare += amp * exp(-d * 0.9) * exp(-age * 2.4);
    else pass += exp(-d * 2.2) * exp(-age * 4.0);
  }
  flare = min(flare, 1.0);   // a crowd battering one spot doesn't turn the pane into a sheet
  vec2 p = vec2(u, y);
  vec3 tg = vec3(0.0, 1.0, 0.0);
  float mode = uCFMode;
  if (mode < 0.5) {
    // rim: along the foot, up the chain's ends, along the crest; the middle stays clear glass
    tg = cfTongues(p, y, (1.0 + 1.3 * g) * gut + flare * 2.2, s);
    tg = cfMax(tg, cfTongues(p, dEdge - 0.05, (0.35 + 0.35 * g) * gut + flare * 0.8, s + 2.0));
    tg = cfMax(tg, cfTongues(p, dC + 0.4, (0.5 + 0.5 * g) * gut + flare * 1.2, s + 4.0));
  } else if (mode < 1.5) {
    // sheet: tongues climbing the whole pane from its foot, and the crest burning
    tg = cfTongues(p, y, (2.0 + 2.2 * g) * gut + flare * 2.5, s);
    tg = cfMax(tg, cfTongues(p, dC + 0.5, (0.6 + 0.5 * g) * gut + flare, s + 4.0));
  } else {
    // volume: the glass only carries a thin burning line at its foot and crest; the flames are off it
    tg = cfTongues(p, y + 0.05, (0.3 + 0.25 * g) * gut + flare * 1.6, s);
    tg = cfMax(tg, cfTongues(p, dC + 0.15, (0.25 + 0.2 * g) * gut + flare * 0.8, s + 4.0));
  }
  // not yet caught above the front; gaps opening as it gutters
  float caught = smoothstep(front, front - 0.5, y);
  float gaps = smoothstep(0.25 * (1.0 - hold), 0.25 * (1.0 - hold) + 0.1, vnoise(vec2(u * 1.4, uTime * 5.0 + s)));
  tg.x *= caught * gaps; tg.z *= caught * gaps;
  // toon heat bands, white-yellow in the thick of it, through orange to deep red at the tips; redder as it gutters
  float h = tg.y + (1.0 - hold) * 0.3;
  vec3 white = vec3(2.6, 2.2, 1.5), yellow = vec3(2.0, 1.05, 0.12), orange = vec3(1.25, 0.3, 0.03), red = vec3(0.55, 0.06, 0.015);
  float e = 0.02;
  vec3 c = mix(white, yellow, smoothstep(0.06 - e, 0.06 + e, h));
  c = mix(c, orange, smoothstep(0.28 - e, 0.28 + e, h));
  c = mix(c, red, smoothstep(0.6 - e, 0.6 + e, h));
  vec4 o = vec4(c * 0.6, 0.92) * tg.x + vec4(0.22, 0.025, 0.008, 0.8) * tg.z;
  // the glass warmed orange from the foot (and by a flare), under the flames
  // (and under the crest, and near the chain's ends: the glass hot wherever the fire clings)
  float near = max(exp(-y / (0.9 + 1.4 * g)), max(exp(-max(0.0, -dC) / 0.7) * 0.8, exp(-dEdge / 0.5) * 0.7));
  float wob = 0.85 + 0.15 * vnoise(vec2(u * 2.0, y * 1.5 - uTime * 4.0));
  float warm = (near * (0.38 + 0.3 * g) * gut * wob + flare * 0.35) * caught;
  warm = min(warm, 0.7);
  o += vec4(vec3(0.85, 0.24, 0.03) * warm, warm * 0.55) * (1.0 - o.a);
  // a flare's flash and a pass's glowing hole
  o.rgb += vec3(2.2, 0.9, 0.12) * min(1.0, flare) * 0.35 * caught + vec3(2.0, 0.8, 0.1) * pass * 0.8;
  o.a = min(1.0, o.a + pass * 0.3);
  return o;
}
`;

// ---- off the glass: what every batch knows about the fields ----------------------------------------------------------

const SEG_U = {
  uTime: { value: 0 }, uNS: { value: 0 }, uTotal: { value: 0 }, uNH: { value: 0 }, uCFMode: uMode,
  uSA: { value: Array.from({ length: NSEG }, () => new THREE.Vector4()) },
  uSB: { value: Array.from({ length: NSEG }, () => new THREE.Vector4()) },
  uSC: { value: Array.from({ length: NSEG }, () => new THREE.Vector4()) },
  uSD: { value: Array.from({ length: NSEG }, () => new THREE.Vector4()) },
  uHA: { value: Array.from({ length: NHIT }, () => new THREE.Vector4()) },
  uHB: { value: Array.from({ length: NHIT }, () => new THREE.Vector4()) },
  uHN: { value: Array.from({ length: NHIT }, () => new THREE.Vector4()) },
};

const SEG_GLSL = /* glsl */ `
uniform vec4 uSA[${NSEG}];   // a end (three x, ground y, z), length
uniform vec4 uSB[${NSEG}];   // b end, start along all the coated runs
uniform vec4 uSC[${NSEG}];   // strength k, rise, live, hold
uniform vec4 uSD[${NSEG}];   // broke (s, or -1), age (s), seed, ends (1 A, 2 B, 3 both)
uniform vec4 uHA[${NHIT}];   // a hit: where (three), its age (s)
uniform vec4 uHB[${NHIT}];   // mode, sign, amp, grade
uniform vec4 uHN[${NHIT}];   // the pane's normal there (x, z), its hold, an id
uniform float uNS, uTotal, uNH, uTime, uCFMode;
const float CREST = ${CREST.toFixed(2)};
struct Site { vec3 foot; vec3 a; vec3 b; vec3 n; vec3 dir; vec4 c; vec4 d; };
Site siteAt(float dist) {
  int j = 0;
  for (int i = 0; i < ${NSEG}; i++) { if (float(i) >= uNS) break; j = i; if (dist < uSB[i].w + uSA[i].w) break; }
  Site st;
  st.a = uSA[j].xyz; st.b = uSB[j].xyz;
  float f = clamp((dist - uSB[j].w) / max(uSA[j].w, 1e-3), 0.0, 1.0);
  st.foot = mix(st.a, st.b, f);
  vec2 dr = normalize(st.b.xz - st.a.xz + 1e-5);
  st.dir = vec3(dr.x, 0.0, dr.y); st.n = vec3(-dr.y, 0.0, dr.x);
  st.c = uSC[j]; st.d = uSD[j];
  return st;
}
float cfGrade(float k) { return clamp((k - 0.45) / 0.55, 0.0, 1.0); }
float cfCatch(float age) { return clamp(((age - 0.084) / 0.55 - 0.3) / 0.7, 0.0, 1.0); }
// one particle's cycle: life L, phase from the slot; returns (age 0..1, a key that changes each cycle)
vec2 cycleOf(float slot, float T, float L) { float x = T / L + rnd(slot, 2.0); return vec2(fract(x), slot + 1000.0 * mod(floor(x), 4000.0)); }
`;

// ---- flames: standing ones (the rise sheet) and a hit's (the burn sheet) ------------------------------------------

const FLAME_MOTION = /* glsl */ `
${SEG_GLSL}
uniform float uCount;
Particle standFlame(float slot, float back) {
  if (slot >= uCount || uNS < 0.5) return P0();
  float T = uTime - back;
  float L = 0.3 + 0.25 * rnd(slot, 1.0);
  vec2 cy = cycleOf(slot, T, L); float a = cy.x, key = cy.y;
  Site st = siteAt((slot + rnd(key, 3.0)) / uCount * uTotal);
  float g = cfGrade(st.c.x), rise = st.c.y, live = st.c.z, hold = st.c.w, broke = st.d.x;
  if (rnd(key, 14.0) > 0.45 + 0.55 * g) return P0();
  if (broke < 0.0 && rnd(key, 7.0) > 0.2 + 0.8 * hold) return P0();   // guttering; a break flings them all
  float H = CREST * min(rise, 1.1);
  float r = rnd(key, 4.0), side = rnd(key, 5.0) < 0.5 ? -1.0 : 1.0;
  // what it is: 0 on the crest, 1 at the foot, 2 on a face, 3 up a chain's end
  float kind = uCFMode < 0.5 ? (r < 0.6 ? 0.0 : r < 0.82 ? 1.0 : 3.0) : uCFMode < 1.5 ? (r < 0.8 ? 0.0 : 1.0) : (r < 0.3 ? 0.0 : 2.0);
  float ends = st.d.w;
  if (kind > 2.5) {
    bool eA = mod(ends, 2.0) > 0.5, eB = ends > 1.5;
    if (!eA && !eB) kind = 1.0;
    else { bool atA = eA && (!eB || rnd(key, 6.0) < 0.5); st.foot = atA ? st.a + st.dir * 0.1 : st.b - st.dir * 0.1; }
  }
  float y0, off, sz, climb;
  float q = rnd(key, 8.0), z = 0.8 + 0.4 * rnd(key, 9.0);
  if (kind < 0.5) { y0 = H - 0.35 + 0.2 * q; off = side * 0.05; sz = (0.5 + 0.55 * g) * z; climb = 0.9 + 1.2 * g; }
  else if (kind < 1.5) { y0 = -0.05; off = side * (0.1 + 0.2 * q); sz = (0.3 + 0.22 * g) * z; climb = 0.35; }
  else if (kind < 2.5) { y0 = H * pow(q, 1.3) * 0.88; off = side * (0.1 + 0.22 * rnd(key, 10.0)); sz = (0.3 + 0.22 * g + 0.2 * y0 / CREST) * z; climb = 0.8; }
  else { y0 = H * q * 0.92; off = side * 0.08; sz = (0.3 + 0.2 * g) * z; climb = 0.6; }
  sz *= 0.55 + 0.45 * hold;
  if (y0 > mix(-0.6, H + 1.0, cfCatch(st.d.y - back))) return P0();
  float gust = (vnoise3(vec3(st.foot.xz * 0.6, T * 1.6)) - 0.5) * 0.8;
  vec3 pos = st.foot + st.n * off + vec3(0.0, y0 + climb * a + sz * 0.9, 0.0) + st.dir * gust * a;
  float alpha = live, b = broke - back;
  if (broke >= 0.0 && b >= 0.0) {
    if (b > 0.3) return P0();
    // flung off with the shards, shrinking and burning out as they fly (never left hanging)
    float fb = b / 0.3;
    pos += st.n * side * (3.0 + 3.5 * rnd(key, 10.0)) * b + vec3(0.0, 0.6 * b - 6.0 * b * b, 0.0);
    a = max(a, fb); sz *= 1.0 - 0.75 * fb; alpha = 1.0 - fb * fb;
  }
  Particle p = P0(); p.alive = alpha > 0.01;
  p.pos = pos; p.size = sz; p.aspect = 0.62; p.rot = (rnd(key, 11.0) - 0.5) * 0.35 - gust * 0.4 * a;
  p.col = vec4(a, hold, alpha, 0.0);
  p.data = vec4(rnd(key, 12.0), rnd(key, 13.0), 0.0, 0.0);
  return p;
}
Particle hitFlame(float s, float back) {
  float j = floor(s / ${HIT_FLAMES}.0), i = s - j * ${HIT_FLAMES}.0;
  if (j >= uNH) return P0();
  vec4 A = uHA[int(j)], B = uHB[int(j)], N = uHN[int(j)];
  float key = N.w * 64.0 + i, age = A.w - back;
  // a blow: tongues of flame leaping up the glass from where it landed, a few spat out of the face; staggered so the
  // flare keeps climbing for a beat
  float delay = B.x < 1.5 ? 0.12 * rnd(key, 9.0) : 0.0;
  age -= delay;
  float life = B.x < 1.5 ? 0.3 + 0.2 * rnd(key, 1.0) : 0.34 + 0.26 * rnd(key, 1.0), a = age / life;
  if (a < 0.0 || a >= 1.0) return P0();
  vec3 nn = vec3(N.x, 0.0, N.y), along = vec3(-N.y, 0.0, N.x), dir; float sp;
  if (B.x < 1.5) {
    float side = mod(i, 2.0) < 0.5 ? -1.0 : 1.0, spit = step(0.75, rnd(key, 10.0));
    dir = normalize(nn * side * (0.12 + 0.9 * spit) + vec3(0.0, 1.0, 0.0) + along * (rnd(key, 2.0) - 0.5) * 0.9);
    sp = (3.0 + 3.5 * rnd(key, 4.0)) * (0.75 + 0.35 * B.z);
    Particle p = P0(); p.alive = true;
    p.pos = A.xyz + nn * side * 0.08 + dir * sp * (1.0 - exp(-age * 3.5)) / 3.5 + along * (rnd(key, 3.0) - 0.5) * 0.5;
    p.size = (0.6 + 0.4 * a) * (0.9 + 0.3 * B.z);
    p.aspect = 0.62; p.rot = (rnd(key, 6.0) - 0.5) * 0.4;
    p.col = vec4(a, N.z, 1.0, 0.0);
    p.data = vec4(rnd(key, 7.0), rnd(key, 8.0), 0.0, 0.0);
    return p;
  } else {
    // the shot carries the fire on through: painted flames thrown out along its path on the far side, the leaders fast
    // and tight behind the shot, the rest slower and wider, so a streak of fire trails it out of the glass
    float lead = rnd(key, 4.0);
    dir = normalize(nn * B.y * 2.0 + (vec3(rnd(key, 2.0), rnd(key, 3.0) * 0.6 + 0.2, rnd(key, 5.0)) - 0.5) * (0.4 + 0.8 * (1.0 - lead)));
    sp = 4.0 + 12.0 * lead;
    Particle p = P0(); p.alive = true;
    p.pos = A.xyz + dir * sp * (1.0 - exp(-age * 3.0)) / 3.0 + vec3(0.0, 0.8 * age * age, 0.0);
    p.size = (0.55 + 0.6 * a) * (1.1 - 0.4 * lead);
    p.aspect = 0.75; p.rot = (rnd(key, 6.0) - 0.5) * 0.6;
    p.col = vec4(a, N.z, 1.0, 0.0);
    p.data = vec4(rnd(key, 7.0), rnd(key, 8.0), 0.0, 0.0);
    return p;
  }
  Particle p = P0(); p.alive = true;
  p.pos = A.xyz + dir * sp * (1.0 - exp(-age * 4.5)) / 4.5 + vec3(0.0, 1.2 * age * age, 0.0);
  p.size = (0.45 + 0.8 * a) * (0.75 + 0.35 * B.z) * (0.8 + 0.35 * B.w);
  p.aspect = 1.0; p.rot = (rnd(key, 6.0) - 0.5) * 3.0;
  p.col = vec4(a * 0.75, N.z, 1.0, 1.0);
  p.data = vec4(rnd(key, 7.0), rnd(key, 8.0), 0.0, 0.0);
  return p;
}
Particle emitParticle(float slot, float back) {
  if (slot < ${N_FLAME}.0) return standFlame(slot, back);
  return hitFlame(slot - ${N_FLAME}.0, back);
}
`;

const FLAME_LOOK = /* glsl */ `
uniform sampler2D uRise, uBurn;
${SHEET_GLSL}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  vec2 q = uv * 0.5 + 0.5; if (data.y > 0.5) q.x = 1.0 - q.x;
  float age = col.x;
  vec3 t = col.w < 0.5 ? flipbook(uRise, q, floor(data.x * 3.0), age, 6.0, 3.0).rgb : flipbook(uBurn, q, floor(data.x * 3.0), age, 8.0, 3.0).rgb;
  float lum = max(t.r, max(t.g, t.b)), m = smoothstep(0.03, 0.3, lum);
  vec3 c = t * mix(vec3(2.0, 1.7, 1.3), vec3(1.1), age) * mix(vec3(0.9, 0.45, 0.3), vec3(1.0), col.y);
  float fade = smoothstep(0.0, 0.05, age) * (1.0 - smoothstep(0.75, 1.0, age));
  float cover = m * fade * 0.85 * col.z;
  // its glow on the air round it: light only, so the cutout's edge melts into heat
  float glow = exp(-dot(uv * vec2(1.4, 1.0), uv * vec2(1.4, 1.0)) * 2.2) * fade * col.z * (1.0 - 0.6 * age);
  return vec4(c * cover + vec3(1.0, 0.35, 0.06) * glow * 0.22 * (1.0 - cover), cover);
}`;

// ---- soot ----------------------------------------------------------------------------------------------------------

const SMOKE_MOTION = /* glsl */ `
${SEG_GLSL}
uniform float uCount;
Particle emitParticle(float slot, float back) {
  float T = uTime - back;
  if (slot >= ${N_SMOKE}.0) {
    // a hit's puff of soot, after its flare
    float s = slot - ${N_SMOKE}.0, j = floor(s / ${HIT_SMOKE}.0), i = s - j * ${HIT_SMOKE}.0;
    if (j >= uNH || uHB[int(j)].x > 1.5) return P0();
    vec4 A = uHA[int(j)], N = uHN[int(j)];
    float key = N.w * 16.0 + i, a = (A.w - back - 0.12 - 0.1 * i) / 1.3;
    if (a < 0.0 || a >= 1.0) return P0();
    Particle p = P0(); p.alive = true;
    p.pos = A.xyz + vec3(N.x, 0.0, N.y) * (i - 1.0) * 0.5 + vec3(0.0, 0.5 + 1.8 * a, 0.0);
    p.size = 0.45 + 0.8 * a; p.rot = rnd(key, 3.0) * 6.28;
    p.col = vec4(a, 0.0, 0.0, 0.9); p.data = vec4(0.0, rnd(key, 4.0), 0.0, 0.0);
    return p;
  }
  if (slot >= uCount || uNS < 0.5) return P0();
  float L = 1.5 + 0.8 * rnd(slot, 1.0);
  vec2 cy = cycleOf(slot, T, L); float a = cy.x, key = cy.y;
  Site st = siteAt((slot + rnd(key, 3.0)) / uCount * uTotal);
  float g = cfGrade(st.c.x), rise = st.c.y, live = st.c.z, hold = st.c.w, broke = st.d.x;
  float H = CREST * min(rise, 1.1), b = broke - back;
  float w = live * cfCatch(st.d.y - back - 0.2) * (0.55 + 0.45 * g) * (0.7 + 0.6 * (1.0 - hold));
  vec3 base = st.foot + vec3(0.0, H + 0.6 + 0.6 * g, 0.0);
  if (broke >= 0.0 && b >= 0.0) {
    // the break: soot billowing out of where the pane stood
    float ab = b / 1.8; if (ab >= 1.0) return P0();
    a = ab; base = st.foot + vec3(0.0, H * rnd(key, 9.0), 0.0); w = 1.0;
  }
  float gust = (vnoise3(vec3(st.foot.xz * 0.4, T * 0.5)) - 0.5) * 1.6;
  Particle p = P0(); p.alive = w > 0.02;
  p.pos = base + vec3(0.0, (1.3 + 1.2 * rnd(key, 5.0)) * a, 0.0) + st.dir * gust * a + st.n * (rnd(key, 6.0) - 0.5) * 0.6;
  p.size = 0.5 + 1.2 * a; p.rot = rnd(key, 7.0) * 6.28 + a;
  p.col = vec4(a, 0.0, 0.0, w); p.data = vec4(0.0, rnd(key, 8.0), 0.0, 0.0);
  return p;
}`;

const SMOKE_LOOK = /* glsl */ `
uniform sampler2D uSheet;
${SHEET_GLSL}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  vec2 q = uv * 0.5 + 0.5; if (data.y > 0.5) q.x = 1.0 - q.x;
  float lum = flipbook(uSheet, q, 0.0, col.x, 4.0, 1.0).r, m = smoothstep(0.05, 0.7, lum);
  vec3 c = mix(vec3(0.02, 0.016, 0.014), vec3(0.09, 0.07, 0.06), smoothstep(0.4, 0.95, lum));
  float a = m * 0.75 * col.w * smoothstep(0.0, 0.15, col.x) * (1.0 - smoothstep(0.6, 1.0, col.x));
  return vec4(c * a, a);
}`;

// ---- embers --------------------------------------------------------------------------------------------------------

const EMBER_MOTION = /* glsl */ `
${SEG_GLSL}
uniform float uCount;
Particle emitParticle(float slot, float back) {
  float T = uTime - back;
  if (slot >= ${N_EMBER}.0) {
    // a hit's sparks, flung out and falling
    float s = slot - ${N_EMBER}.0, j = floor(s / ${HIT_EMBERS}.0), i = s - j * ${HIT_EMBERS}.0;
    if (j >= uNH) return P0();
    vec4 A = uHA[int(j)], B = uHB[int(j)], N = uHN[int(j)];
    float key = N.w * 64.0 + i, age = A.w - back, life = 0.5 + 0.5 * rnd(key, 1.0), a = age / life;
    if (a < 0.0 || a >= 1.0) return P0();
    vec3 nn = vec3(N.x, 0.0, N.y), along = vec3(-N.y, 0.0, N.x);
    float side = B.x > 1.5 ? B.y : (mod(i, 2.0) < 0.5 ? -1.0 : 1.0);
    vec3 v = nn * side * (2.0 + 4.0 * rnd(key, 2.0)) + along * (rnd(key, 3.0) - 0.5) * 6.0 + vec3(0.0, 1.0 + 4.0 * rnd(key, 4.0), 0.0);
    Particle p = P0(); p.alive = true;
    p.pos = A.xyz + v * age + vec3(0.0, -6.0 * age * age, 0.0);
    p.size = 0.035 + 0.025 * rnd(key, 5.0); p.stretch = 0.035;
    p.col = vec4(0.05 + 0.75 * a, 0.0, 0.0, 1.0);
    return p;
  }
  if (slot >= uCount || uNS < 0.5) return P0();
  float L = 0.7 + 0.6 * rnd(slot, 1.0);
  vec2 cy = cycleOf(slot, T, L); float a = cy.x, key = cy.y;
  Site st = siteAt((slot + rnd(key, 3.0)) / uCount * uTotal);
  float g = cfGrade(st.c.x), rise = st.c.y, live = st.c.z, hold = st.c.w, broke = st.d.x;
  if (rnd(key, 14.0) > 0.4 + 0.6 * g) return P0();
  float H = CREST * min(rise, 1.1), b = broke - back;
  bool top = rnd(key, 4.0) < 0.65;
  vec3 base = st.foot + vec3(0.0, top ? H : 0.1, 0.0) + st.n * (rnd(key, 6.0) - 0.5) * 0.4;
  vec3 v = vec3(0.0, 2.0 + 2.5 * rnd(key, 5.0), 0.0) + st.dir * (rnd(key, 7.0) - 0.5) * 1.2;
  float w = live * cfCatch(st.d.y - back);
  vec3 pos = base + v * a * L + st.dir * sin(a * 9.0 + key) * 0.18 + st.n * cos(a * 7.0 + key) * 0.12;
  if (broke >= 0.0 && b >= 0.0) {
    if (b > 0.9) return P0();
    base = st.foot + vec3(0.0, H * rnd(key, 9.0), 0.0);
    pos = base + (st.n * (rnd(key, 10.0) - 0.5) * 9.0 + vec3(0.0, 2.0 + 3.0 * rnd(key, 11.0), 0.0)) * b + vec3(0.0, -6.0 * b * b, 0.0);
    a = b / 0.9; w = 1.0;
  }
  Particle p = P0(); p.alive = w > 0.02;
  p.pos = pos; p.size = 0.03 + 0.025 * rnd(key, 8.0); p.stretch = 0.03;
  p.col = vec4(0.05 + 0.8 * a, 0.0, 0.0, w * (1.0 - smoothstep(0.7, 1.0, a)));
  return p;
}`;

const EMBER_LOOK = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float m = 1.0 - smoothstep(0.3, 1.0, length(uv));
  return vec4(fireRamp(col.x) * 1.4 * m, m * 0.95) * col.w;
}`;

// ---- the floor -----------------------------------------------------------------------------------------------------

const CHAR = /* glsl */ `
uniform vec4 uMA[${NMEM}];   // a run of seam: a (x, z), b (x, z)
uniform vec4 uMB[${NMEM}];   // grade, burning (0..1), char (0..1), seed
uniform float uNM, uCTime;
uniform sampler2D uCracks;
vec4 decal(vec3 wp) {
  float ch = 0.0, burn = 0.0, spill = 0.0, gr = 0.0;
  float n = fbm3(vec3(wp.xz * 1.7, 3.0)), nf = fbm3(vec3(wp.xz * 4.3, 9.0));
  for (int i = 0; i < ${NMEM}; i++) {
    if (float(i) >= uNM) break;
    vec2 a = uMA[i].xy, ab = uMA[i].zw - a;
    float h = clamp(dot(wp.xz - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0), d = length(wp.xz - a - ab * h);
    vec4 m = uMB[i];
    float w = 0.75 + 0.6 * m.x;
    float c = 1.0 - smoothstep(w * 0.45, w, d + (n - 0.5) * 0.7 + (nf - 0.5) * 0.25);
    if (c * m.z > ch) { ch = c * m.z; gr = m.x; }
    burn = max(burn, (1.0 - smoothstep(0.05, w * 0.7, d + (n - 0.5) * 0.4)) * m.y);
    spill = max(spill, exp(-d / (0.45 + 0.35 * m.x)) * m.y);
  }
  if (ch <= 0.001 && spill <= 0.01) return vec4(0.0);
  vec3 cr = texture(uCracks, wp.xz / 3.2).rgb;
  float crack = smoothstep(0.32, 0.85, cr.r) * smoothstep(0.05, 0.4, cr.g + 0.1);
  float roll = smoothstep(0.35, 0.75, fbm3(vec3(wp.xz * 0.9 - vec2(0.0, uCTime * 0.9), uCTime * 0.7)));
  vec3 charC = mix(vec3(0.012, 0.008, 0.006), vec3(0.075, 0.036, 0.016), smoothstep(0.3, 0.75, fbm3(vec3(wp.xz * 0.5, 51.0))) * 0.85 + 0.15);
  float a = ch * 0.9;
  vec3 col = charC * a + vec3(1.0, 0.36, 0.06) * crack * burn * (0.3 + 2.4 * roll) * ch;
  // the fire's spill on the stone near the foot: covering warm orange, since light alone washes out on the sand
  float sp = spill * (1.0 - ch) * 0.35;
  col += vec3(0.75, 0.2, 0.03) * sp; a += sp * 0.6;
  return vec4(col, min(1.0, a));
}`;

interface Mem { ax: number; az: number; bx: number; bz: number; g: number; first: number; last: number; burn: number; seed: number }

class FireCoat implements CoatLook {
  readonly id = 1;
  readonly fn = 'coatFire';
  readonly glsl = GLASS;
  readonly uniforms = { uCFMode: uMode };
  readonly group = new THREE.Group();
  private flames: ParticleBatch;
  private smoke: ParticleBatch;
  private embers: ParticleBatch;
  private char: GroundDecal;
  private mem = new Map<string, Mem>();

  constructor() {
    this.flames = new ParticleBatch({ motion: FLAME_MOTION, look: FLAME_LOOK, cap: N_FLAME + NHIT * HIT_FLAMES, order: 6, soft: 0.25, uniforms: { ...SEG_U, uCount: { value: 0 }, uRise: { value: FIRE_TEX.rise }, uBurn: { value: FIRE_TEX.burn } } });
    this.smoke = new ParticleBatch({ motion: SMOKE_MOTION, look: SMOKE_LOOK, cap: N_SMOKE + NHIT * HIT_SMOKE, order: 5, soft: 0.5, uniforms: { ...SEG_U, uCount: { value: 0 }, uSheet: { value: FIRE_TEX.smokeburn } } });
    this.embers = new ParticleBatch({ motion: EMBER_MOTION, look: EMBER_LOOK, cap: N_EMBER + NHIT * HIT_EMBERS, order: 7, uniforms: { ...SEG_U, uCount: { value: 0 } } });
    this.char = new GroundDecal({ look: CHAR, step: 0.25, uniforms: {
      uNM: { value: 0 }, uCTime: { value: 0 }, uCracks: { value: FIRE_TEX.cracks },
      uMA: { value: Array.from({ length: NMEM }, () => new THREE.Vector4()) },
      uMB: { value: Array.from({ length: NMEM }, () => new THREE.Vector4()) },
    } });
    this.flames.mesh.name = 'coat.fire.flames'; this.smoke.mesh.name = 'coat.fire.smoke'; this.embers.mesh.name = 'coat.fire.embers'; this.char.mesh.name = 'coat.fire.char';
    this.group.add(this.char.mesh, this.smoke.mesh, this.flames.mesh, this.embers.mesh);
    this.group.name = 'coat.fire';
  }

  update(segs: CoatSeg[], hits: CoatHit[], t: number, heightAt: HeightAt, lights: SpellLights | null): void {
    const U = SEG_U;
    U.uTime.value = t;
    // the segments, as one run along all of them
    const list = segs.slice(0, NSEG);
    let total = 0;
    list.forEach((s, i) => {
      const ga = heightAt(s.ax, s.ay), gb = heightAt(s.bx, s.by);
      const shares = (x: number, y: number) => list.some((o) => o !== s && o.key === s.key && (Math.abs(o.ax - x) + Math.abs(o.ay - y) < 0.05 || Math.abs(o.bx - x) + Math.abs(o.by - y) < 0.05));
      const ends = (shares(s.ax, s.ay) ? 0 : 1) + (shares(s.bx, s.by) ? 0 : 2);
      U.uSA.value[i].set(s.ax, ga, s.ay, s.len);
      U.uSB.value[i].set(s.bx, gb, s.by, total);
      U.uSC.value[i].set(s.k, s.rise, s.live, s.hold);
      U.uSD.value[i].set(s.broke, s.age, s.seed, ends);
      total += s.len;
    });
    U.uNS.value = list.length; U.uTotal.value = total;
    const mode = Math.round(MODE.v);
    this.flames.u.uCount.value = Math.min(N_FLAME, Math.ceil(total * ([9, 5, 16][mode] ?? 9)));
    this.smoke.u.uCount.value = Math.min(N_SMOKE, Math.ceil(total * ([3, 2.4, 1.6][mode] ?? 1.6)));
    this.embers.u.uCount.value = Math.min(N_EMBER, Math.ceil(total * 5));
    // the hits on fields wearing it: newest first
    const keys = new Set(list.map((s) => s.key));
    const hs = hits.filter((h) => keys.has(h.key) && h.age >= 0 && h.age < 1.6).sort((a, b) => a.age - b.age).slice(0, NHIT);
    hs.forEach((h, j) => {
      let best = list[0], bd = 1e9;
      for (const s of list) {
        if (s.key !== h.key) continue;
        const dx = s.bx - s.ax, dy = s.by - s.ay, f = Math.max(0, Math.min(1, ((h.x - s.ax) * dx + (h.y - s.ay) * dy) / (dx * dx + dy * dy || 1)));
        const d = Math.hypot(s.ax + dx * f - h.x, s.ay + dy * f - h.y);
        if (d < bd) { bd = d; best = s; }
      }
      const g = heightAt(h.x, h.y);
      U.uHA.value[j].set(h.x, g + h.h, h.y, h.age);
      U.uHB.value[j].set(h.mode, h.sign, h.amp, grade(best.k));
      U.uHN.value[j].set(best.nx, best.ny, best.hold, Math.floor((t - h.age) * 60 + h.x * 7 + h.y * 13) % 997 + 1);
      if (lights) {
        if (h.mode < 2 && h.age < 0.5) lights.add(h.x, g + h.h, h.y, 0xffa040, 6 * h.amp * Math.exp(-h.age * 6), 5);
        else if (h.mode >= 2 && h.age < 0.3) lights.add(h.x, g + h.h, h.y, 0xffc070, 3 * Math.exp(-h.age * 9), 4);
      }
    });
    U.uNH.value = hs.length;
    const any = list.length > 0;
    this.flames.count = any || hs.length ? N_FLAME + hs.length * HIT_FLAMES : 0;
    this.smoke.count = any || hs.length ? N_SMOKE + hs.length * HIT_SMOKE : 0;
    this.embers.count = any || hs.length ? N_EMBER + hs.length * HIT_EMBERS : 0;
    // the light: warm along each segment, flickering, stronger with more runes, dimming as it gutters
    if (lights) for (const s of list) {
      const c = catchOf(s.age), g = grade(s.k), mx = (s.ax + s.bx) / 2, my = (s.ay + s.by) / 2;
      const fl = 0.8 + 0.12 * Math.sin(t * 17 + s.seed * 40) + 0.08 * Math.sin(t * 31 + s.u0);
      const on = s.broke >= 0 ? Math.max(0, 1 - s.broke / 0.4) * 2 : s.live * c;
      if (on > 0.01) lights.add(mx, heightAt(mx, my) + 1.3, my, 0xff7a2a, (1.4 + 1.8 * g) * on * (0.5 + 0.5 * s.hold) * fl, 4.5);
    }
    // the char along the seam: noted while it burns, cooling after
    for (const [id, m] of this.mem) if (t < m.first - 1e-3) this.mem.delete(id);
    for (const s of list) {
      const id = `${s.key}|${s.ax.toFixed(2)},${s.ay.toFixed(2)},${s.bx.toFixed(2)},${s.by.toFixed(2)}`;
      const m = this.mem.get(id) ?? { ax: s.ax, az: s.ay, bx: s.bx, bz: s.by, g: grade(s.k), first: t - s.age, last: t, burn: 0, seed: s.seed };
      m.last = t; m.burn = s.broke >= 0 ? 0 : s.live * catchOf(s.age) * (0.4 + 0.6 * s.hold);
      this.mem.set(id, m);
    }
    const ms = [...this.mem.entries()].filter(([, m]) => t - m.last < CHAR_LIFE).slice(-NMEM);
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    ms.forEach(([, m], i) => {
      const live = t - m.last < 1e-3;
      const charIn = Math.max(0, Math.min(1, (t - m.first - 0.3) / 0.8)), fade = live ? 1 : Math.max(0, 1 - (t - m.last) / CHAR_LIFE);
      (this.char.u.uMA.value as THREE.Vector4[])[i].set(m.ax, m.az, m.bx, m.bz);
      (this.char.u.uMB.value as THREE.Vector4[])[i].set(m.g, live ? m.burn : 0, charIn * fade, m.seed);
      x0 = Math.min(x0, m.ax, m.bx); x1 = Math.max(x1, m.ax, m.bx); z0 = Math.min(z0, m.az, m.bz); z1 = Math.max(z1, m.az, m.bz);
    });
    this.char.u.uNM.value = ms.length; this.char.u.uCTime.value = t; this.char.heightAt = heightAt;
    this.char.cover(ms.length ? { x0: x0 - 2, z0: z0 - 2, x1: x1 + 2, z1: z1 + 2 } : null);
    this.group.visible = any || hs.length > 0 || ms.length > 0;
  }

  reset(): void { this.mem.clear(); }

  dispose(): void { this.flames.dispose(); this.smoke.dispose(); this.embers.dispose(); this.char.material.dispose(); }
}

export const COAT_FIRE: CoatLook = new FireCoat();
