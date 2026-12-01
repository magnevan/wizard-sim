/**
 * Cold carried on Arcane's beam (Arcane + Cold: a freezing beam; it chills what it holds, and a frozen body shatters),
 * round combo-3. Concept docs/reference/spell-concepts/beams/beam-cold-1.jpg, idea 1 (a frost lance) with idea 2's rime
 * line on the paving; Cold's card in docs/systems/spell-look.md (white and pale cyan to deep steel blue, a dark steel
 * line; thin glassy serrated ice, snow powder, a ragged mist that sinks; still and crisp; rime forms and melts unevenly).
 *
 * - **The beam** (the line shader): light and frozen air, not an ice object (the art lead on the r8 rod: "a solid ice
 *   sword, an object held out at the goblin, not a beam of cold"). A white core in a pale-cyan falloff, a thin
 *   translucent steel edge framing it on pale stone, the far end tapering to a point, Arcane's pulses brightening the
 *   cyan, a faint freezing haze, frost at the hit; it goes out within 0.05 s of release.
 *   (Codex loop, 2026-12-01: docs/reference/spell-critiques/2026-12-01-codex-beam-cold.md.)
 * - **Crystals** (real 3D shards, one instanced draw): frost feathers (a blade and two branches) on fixed roots along
 *   the beam, the frost creeping out from the staff; each grows, holds, breaks off, tumbles and shatters on the floor,
 *   then regrows; all break off at release; a crown of crystals round the staff tip
 *   that bursts open at the launch and holds while the beam runs; a cluster growing over what the beam holds, one
 *   crystal after another, held until the hit ends, then breaking off and falling.
 * - **Particles**: snowflakes falling off the rod and settling; cold mist sinking from it to the floor; at the hit,
 *   slivers of ice thrown back and snow powder spreading round the body; at the launch, a burst of slivers and powder.
 * - **Rime** on the floor under the beam, spreading out from the staff, melting unevenly after.
 */
import * as THREE from 'three';
import { LINE_HEAD, PART_HEAD, type BeamFrame, type BeamLookDef, type BeamParts, type BeamPartsCtx } from './beam-core';
import { GroundStrip } from './beam-strip';
import { FIRE_TEX, SHEET_GLSL } from './fire-sheets';
import { ParticleBatch, premulMaterial, streamMotion } from './particles';

// ---- the lance ----------------------------------------------------------------------------------------------------

const LINE = /* glsl */ `${LINE_HEAD}
vec4 look(float along, float across, float len) {
  BeamT T = beamTerms(along, across, len);
  float side = T.side;
  // a held beam of freezing cold (the r9 change of approach, after "a solid ice sword"): a hairline of white light in a
  // narrow pale-cyan falloff, rounded at both ends (so the light reaches into the staff's crown); the ice is only what
  // grows on it (the crystals). Widths are full widths at half maximum.
  float ax = along < 0.0 ? -along : max(along - len, 0.0);
  float d = length(vec2(ax * 1.4, across));
  float live = uOnL * (1.0 - smoothstep(0.0, 0.03, uAfter));
  float px = fwidth(across);
  // the far end tapers to a point (the front reads as a frost lance from the launch, as light, not as an object)
  float tip = mix(1.0, 0.12, smoothstep(max(0.0, len - 0.65), len, along));
  float cut = 1.0 - smoothstep(len, len + max(px, 0.01), along);
  float wc = max(0.065 * (1.0 + 0.25 * T.bulge) * tip, 1.6 * px);
  float wy = 0.18 * (1.0 + 0.65 * T.bulge) * (1.0 + 0.2 * T.pulse) * tip;
  float core = exp2(-4.0 * d * d / (wc * wc)) * live * cut;
  // the pulses: light travelling through the still frost
  float cyan = exp2(-4.0 * d * d / (wy * wy)) * live * mix(0.68, 0.88, T.pulse) * cut;
  // a faint sheath of frozen air round it, darker steel at its edge (a glow's rim, not a solid's: alpha 0.16 at most)
  // a thin translucent steel edge just outside the cyan: the frozen air's boundary, framing the light on pale stone
  float rr = d / max(tip, 0.12), sR = 1.0 + 0.6 * T.bulge;
  float inner = 0.050 * sR, outer = max(0.105 * sR, inner + 2.0 * px);
  float edgeS = smoothstep(inner, inner + max(0.015, px), rr) * (1.0 - smoothstep(outer, outer + max(0.015, px), rr)) * live * cut;
  // the air freezing round it: a faint ragged haze, slow
  float vw = 0.16 * (1.0 + 0.8 * T.bulge);
  vec3 vq = vec3(along * 1.6 - uClock * 0.4, side * 6.0 - uClock * 0.3, uClock * 0.25 + sign(across) * 2.0);
  float vap = smoothstep(0.52, 0.8, fbm3(vq)) * exp(-(side * side) / (vw * vw)) * T.ends * uOnL;
  // at the hit, a puff of frost over what it holds; after it stops, ice dust where it was
  float hit = T.hitCloud * 0.6, dust = T.smoke * 0.45;
  float aV = clamp(vap * 0.22 + hit * 0.5 + dust, 0.0, 0.8);
  vec3 cV = mix(vec3(0.62, 0.8, 0.95), vec3(0.95, 1.0, 1.05), clamp(vap + hit, 0.0, 1.0));
  vec4 C = vec4(vec3(0.97, 1.0, 1.0) * 0.94 * core, 0.94 * core);
  vec4 Y = vec4(vec3(0.16, 0.48, 0.72) * cyan, cyan);
  float aS = 0.75 * edgeS;
  vec4 S = vec4(vec3(0.09, 0.24, 0.40) * aS, aS);
  Y = S + Y * (1.0 - S.a);
  vec4 under = Y + vec4(cV * aV, aV) * (1.0 - Y.a);
  return C + under * (1.0 - C.a);
}`;

// ---- the rime on the floor --------------------------------------------------------------------------------------------

const RIME = /* glsl */ `
uniform float uRimeAge, uRimeAfter, uRimeHit, uRimeW;
vec4 look(float along, float across, float len) {
  // it spreads out from the staff behind the beam, widening as it sets
  float front = uRimeAge * 9.0, behind = max(front - along, 0.0);
  float n = fbm3(vec3(along * 1.6, across * 1.6, 3.0)), n2 = fbm3(vec3(along * 5.0, across * 5.0, 8.0));
  float w = uRimeW * (0.6 + 0.6 * n) * smoothstep(0.0, 1.6, behind + 0.2);
  float lineM = smoothstep(w, w * 0.55, abs(across) + (n2 - 0.5) * 0.18) * step(along, front) * smoothstep(-0.3, 0.4, along) * smoothstep(len + 0.5, len - 0.2, along);
  // round what it holds, a patch of frost
  float dh = length(vec2(along - len, across)), hr = 0.65 * uRimeHit * (0.8 + 0.5 * n);
  float hitM = smoothstep(hr, hr * 0.5, dh + (n2 - 0.5) * 0.25);
  float m = max(lineM, hitM);
  // melting unevenly: thin parts first
  m *= 1.0 - smoothstep(0.0, 0.2, uRimeAfter * 1.4 - 0.55 * n - 0.3 * n2);
  if (m <= 0.001) return vec4(0.0);
  float vein = 1.0 - abs(fbm3(vec3(along * 7.0, across * 7.0, 1.0)) * 2.0 - 1.0);
  float veins = smoothstep(0.84, 0.97, vein);
  float rim = smoothstep(0.0, 0.25, m) - smoothstep(0.25, 0.7, m);
  vec3 film = mix(vec3(0.36, 0.5, 0.64), vec3(0.95, 1.0, 1.05), veins);
  film = mix(film, vec3(0.22, 0.32, 0.44), rim * 0.6);
  float a = m * (0.3 + 0.5 * veins);
  return vec4(film * a, a);
}`;

// ---- particles --------------------------------------------------------------------------------------------------------

/** Snowflakes falling off the rod, fluttering, settling on the floor where they glint and fade. */
const FLAKE = streamMotion(/* glsl */ `${PART_HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  float L = abs(A.w) - uLev.x;
  if (L < 0.3) return P0();
  float d = uLev.x + 0.1 + rnd(k, 11.0) * (L - 0.1);
  vec2 dir = vec2(cos(A.z), sin(A.z)), nn = vec2(-dir.y, dir.x);
  float th = rnd(k, 12.0) * 6.2832, r0 = 0.1, tl = age * uLife;
  vec3 p = beamPt(A, d) + vec3(nn.x, 0.0, nn.y) * cos(th) * r0 + vec3(0.0, sin(th) * r0, 0.0);
  p.y -= tl * (0.55 + 0.35 * rnd(k, 13.0));
  p.xz += nn * (sin(tl * 3.0 + rnd(k, 14.0) * 6.0) * 0.1 + (rnd(k, 15.0) - 0.5) * tl * 0.35);
  float fl = uLev.z + 0.03, landed = step(p.y, fl);
  p.y = max(p.y, fl);
  Particle q = P0(); q.alive = true;
  q.pos = p;
  q.size = 0.03 + 0.025 * rnd(k, 16.0);
  q.rot = rnd(k, 17.0) * 6.2832 + tl * 2.0 * (1.0 - landed);
  float tw = pow(max(sin(tl * 9.0 + rnd(k, 18.0) * 40.0), 0.0), 8.0);
  q.col = vec4(age, mix(abs(sin(tl * 4.0 + rnd(k, 19.0) * 6.0)), 1.0, landed), tw, smoothstep(0.0, 0.05, age) * (1.0 - smoothstep(0.7, 1.0, age)));
  return q;
}`);

/** A flake: a white fleck with a steel rim so it reads on pale stone, now and then a glint. */
const LOOK_FLAKE = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float turn = 0.35 + 0.65 * col.y, r = length(vec2(uv.x, uv.y / turn));
  float m = 1.0 - smoothstep(0.5, 0.75, r);
  float star = col.z * max(exp(-abs(uv.x) * 14.0) , exp(-abs(uv.y) * 14.0)) * (1.0 - smoothstep(0.3, 1.0, length(uv)));
  vec3 c = mix(vec3(0.2, 0.36, 0.55), vec3(1.0, 1.05, 1.1), 1.0 - smoothstep(0.25, 0.6, r));
  float a = clamp(m * 0.9 + star, 0.0, 1.0) * col.w;
  return vec4((c + vec3(0.4) * star) * a, a);
}`;

/** Cold mist sinking off the rod to the floor, spreading as it pools; slow, never rising. */
const MIST = streamMotion(/* glsl */ `${PART_HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  float L = abs(A.w) - uLev.x;
  if (L < 0.4) return P0();
  float d = uLev.x + 0.2 + rnd(k, 21.0) * (L - 0.2), tl = age * uLife;
  vec2 dir = vec2(cos(A.z), sin(A.z)), nn = vec2(-dir.y, dir.x);
  float sd = (rnd(k, 22.0) * 2.0 - 1.0) * 0.18;
  vec3 p = beamPt(A, d) + vec3(nn.x, 0.0, nn.y) * sd * (1.0 + 3.0 * age);
  p.y -= 1.25 * (1.0 - exp(-tl * 1.3));
  p.y = max(p.y, uLev.z + 0.12);
  Particle q = P0(); q.alive = true;
  q.pos = p;
  q.size = (0.12 + 0.08 * rnd(k, 23.0)) * (0.7 + 1.3 * age);
  q.rot = rnd(k, 24.0) * 6.2832 + age * 0.4;
  q.col = vec4(age, 1.0, 0.0, smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.55, 1.0, age)));
  q.data = vec4(rnd(k, 25.0), rnd(k, 26.0), 0.0, 0.0);
  return q;
}`);

/** Mist and snow powder: the smoke sheet's puffs, white where thick, steel-blue in their shade. */
const LOOK_MIST = /* glsl */ `
uniform sampler2D uSheet;
uniform float uMistK;
${SHEET_GLSL}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  vec2 q = uv * 0.5 + 0.5; if (data.y > 0.5) q.x = 1.0 - q.x;
  float lum = flipbook(uSheet, q, 0.0, col.x, 4.0, 1.0).r, m = smoothstep(0.05, 0.6, lum);
  vec3 c = mix(vec3(0.42, 0.58, 0.74), vec3(0.98, 1.03, 1.08), smoothstep(0.3, 0.85, lum));
  float a = m * col.w * uMistK;
  return vec4(c * a, a);
}`;

/** At the hit: slivers of ice thrown back off what it holds, in a wide fan, falling. */
const HIT_GLINT = streamMotion(/* glsl */ `${PART_HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  if (A.w <= 0.0 || ts < 0.08) return P0();
  float back = A.z + 3.14159265 + (rnd(k, 31.0) * 2.0 - 1.0) * 1.7, tl = age * uLife;
  float v = 1.5 + rnd(k, 32.0) * 2.5, up = 0.8 + rnd(k, 33.0) * 2.0;
  Particle p = P0(); p.alive = true;
  p.pos = beamPt(A, A.w - 0.1) + vec3(cos(back), 0.0, sin(back)) * v * tl + vec3(0.0, up * tl - 4.5 * tl * tl, 0.0);
  p.pos.y = max(p.pos.y, uLev.z + 0.03);
  p.size = 0.05 + 0.04 * rnd(k, 34.0);
  p.aspect = 0.45;
  p.stretch = 0.025;
  p.rot = rnd(k, 35.0) * 6.2832;
  p.col = vec4(age, 1.0, 0.0, 1.0 - smoothstep(0.6, 1.0, age));
  return p;
}`);

/** At the hit: snow powder bursting out round the body and settling. */
const HIT_POWDER = streamMotion(/* glsl */ `${PART_HEAD}
Particle particle(float k, float age, float ts) {
  vec4 A = aimAt(uTime - ts);
  if (A.w <= 0.0 || ts < 0.06) return P0();
  float th = rnd(k, 41.0) * 6.2832, el = rnd(k, 42.0) * 1.2 - 0.4, s = 1.0 - pow(1.0 - age, 2.2);
  vec3 dirv = vec3(cos(th) * cos(el), sin(el), sin(th) * cos(el));
  Particle p = P0(); p.alive = true;
  p.pos = beamPt(A, A.w - 0.1) + dirv * (0.15 + 0.55 * s) - vec3(0.0, 0.35 * age * age, 0.0);
  p.pos.y = max(p.pos.y, uLev.z + 0.12);
  p.size = (0.14 + 0.08 * rnd(k, 43.0)) * (0.6 + 1.2 * s);
  p.rot = rnd(k, 44.0) * 6.2832 + age * 0.5;
  p.col = vec4(age, 1.0, 0.0, smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.5, 1.0, age)));
  p.data = vec4(rnd(k, 45.0), rnd(k, 46.0), 0.0, 0.0);
  return p;
}`);

/** The launch: a burst of slivers out of the staff in a forward cone in the first 0.18 s. */
const LAUNCH_GLINT = streamMotion(/* glsl */ `${PART_HEAD}
Particle particle(float k, float age, float ts) {
  if (ts > 0.18) return P0();
  vec4 A = aimAt(uTime - ts);
  float a = A.z + (rnd(k, 51.0) * 2.0 - 1.0) * 1.1, el = (rnd(k, 52.0) - 0.35) * 1.1, tl = age * uLife;
  float v = 2.5 + 3.5 * rnd(k, 53.0), s = (1.0 - exp(-tl * 4.0)) / 4.0;
  Particle p = P0(); p.alive = true;
  p.pos = beamPt(A, uLev.x) + vec3(cos(a) * cos(el), sin(el), sin(a) * cos(el)) * v * s - vec3(0.0, 2.0 * tl * tl, 0.0);
  p.pos.y = max(p.pos.y, uLev.z + 0.03);
  p.size = 0.05 + 0.05 * rnd(k, 54.0);
  p.aspect = 0.45;
  p.stretch = 0.02;
  p.rot = rnd(k, 55.0) * 6.2832;
  p.col = vec4(age, 1.0, 0.0, 1.0 - smoothstep(0.55, 1.0, age));
  return p;
}`);

/** The staff: a ring of snow powder bursting out at the launch, then cold mist trickling off the staff tip and sinking. */
const STAFF_MIST = streamMotion(/* glsl */ `${PART_HEAD}
Particle particle(float k, float age, float ts) {
  float burst = step(ts, 0.16);
  if (burst < 0.5 && rnd(k, 61.0) > 0.18) return P0();
  vec4 A = aimAt(uTime - ts);
  vec2 dir = vec2(cos(A.z), sin(A.z)), nn = vec2(-dir.y, dir.x);
  float th = rnd(k, 62.0) * 6.2832, s = 1.0 - pow(1.0 - age, 2.5), tl = age * uLife;
  // the burst: a ring round the beam's axis, thrown outward; the trickle: off the tip, sinking
  vec3 ring = vec3(nn.x, 0.0, nn.y) * cos(th) + vec3(0.0, sin(th), 0.0);
  Particle p = P0(); p.alive = true;
  p.pos = beamPt(A, uLev.x + 0.1) + ring * mix(0.08, 0.2 + 0.7 * s, burst) + vec3(dir.x, 0.0, dir.y) * mix(0.1, 0.4 * s, burst)
        - vec3(0.0, mix(0.9 * (1.0 - exp(-tl * 1.4)), 0.15 * age, burst), 0.0);
  p.pos.y = max(p.pos.y, uLev.z + 0.12);
  p.size = mix(0.12 * (0.7 + 1.2 * age), 0.15 * (0.6 + 1.2 * s), burst);
  p.rot = rnd(k, 63.0) * 6.2832 + age * 0.5;
  p.col = vec4(age, 1.0, 0.0, smoothstep(0.0, 0.06, age) * (1.0 - smoothstep(0.45, 1.0, age)) * mix(0.8, 1.0, burst));
  p.data = vec4(rnd(k, 64.0), rnd(k, 65.0), 0.0, 0.0);
  return p;
}`);

/** A sliver of ice: a glassy diamond, white down the middle, a steel edge. */
const LOOK_GLINT = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float m = 1.0 - (abs(uv.x) + abs(uv.y));
  if (m <= 0.0) return vec4(0.0);
  vec3 c = mix(vec3(0.15, 0.32, 0.52), vec3(1.0, 1.06, 1.12), smoothstep(0.15, 0.5, m));
  float a = smoothstep(0.0, 0.08, m) * 0.95 * col.w;
  return vec4(c * a, a);
}`;

/** Births a second at n runes, and lives (s). */
const RATE = {
  flake: (n: number) => 26 + 5 * n, flakeLife: 2.2,
  mist: (n: number) => 12 + 3 * n, mistLife: 1.9,
  hitGlint: (n: number) => 8 + 2 * n, hitGlintLife: 0.65,
  hitPowder: (n: number) => 16 + 3 * n, hitPowderLife: 0.9,
  launch: 220, launchLife: 0.55,
  staff: 120, staffLife: 1.0,
};

// ---- crystals -----------------------------------------------------------------------------------------------------

/** A crystal: a long six-sided bipyramid, root at the origin, tip at y = 1. */
function crystalGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], ring: [number, number, number][] = [];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ring.push([Math.cos(a) * 0.2, 0.28, Math.sin(a) * 0.2]); }
  for (let i = 0; i < 6; i++) {
    const p = ring[i], q = ring[(i + 1) % 6];
    pos.push(0, 0, 0, ...q, ...p);
    pos.push(...p, ...q, 0, 1, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  return g;
}

const CRYSTAL_VERT = /* glsl */ `
in float aK;
out vec3 vW; out float vK;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = w.xyz; vK = aK;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

/** Ice: flat facets in three stepped toon bands (steel, pale cyan, white), a white rim toward the edges, glassy. */
const CRYSTAL_FRAG = /* glsl */ `
in vec3 vW; in float vK;
out vec4 fxColor;
void main() {
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 v = normalize(cameraPosition - vW);
  if (dot(n, v) < 0.0) n = -n;
  float d = dot(n, normalize(vec3(-0.45, 1.0, 0.35)));
  vec3 c = d > 0.82 ? vec3(0.95, 1.02, 1.08) : d > 0.3 ? vec3(0.26, 0.54, 0.76) : vec3(0.03, 0.09, 0.25);
  float fres = pow(1.0 - abs(dot(n, v)), 3.0);
  c = mix(c, vec3(0.95, 1.0, 1.05), fres * 0.3);
  float a = (0.82 + 0.15 * fres) * vK;
  fxColor = vec4(c * a, a);
}`;

/**
 * Crystals: frost feathers along the beam (N_ROOTS fixed roots, a primary blade and two side branches each), round the
 * staff, over what it holds.
 */
const N_ROOTS = 26, N_ROD = N_ROOTS * 3, N_STAFF = 12, N_HIT = 36, N_ALL = N_ROD + N_STAFF + N_HIT;

const hash = (i: number, c: number, s: number): number => {
  let h = Math.imul(i * 374761393 + c * 668265263 + s * 2246822519, 3266489917) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

interface Broken { c: number; pos: THREE.Vector3; axis: THREE.Vector3; vel: THREE.Vector3; sc: THREE.Vector3; spin: THREE.Vector3 }

/**
 * A feather root's timing: its fixed distance from the staff (u), when the frost front reaches it, and its cycle (grow
 * 0.14 s, branches 0.05 s later, hold, shed, a pause, regrow). The front creeps out at 16 u/s behind the light.
 */
const rootOf = (j: number) => {
  // (the pause outlasts a shed blade's fall, about 0.55 s, so a falling blade is never cut off by the next one)
  const s = 0.45 + j * 0.45 + (hash(j, 0, 40) - 0.5) * 0.2, hold = 1.1 + 0.3 * hash(j, 0, 41), pause = 0.55 + 0.1 * hash(j, 0, 42);
  return { s, tE: 0.03 + s / 16, hold, P: 0.19 + hold + pause };
};

class ColdParts implements BeamParts {
  readonly group = new THREE.Group();
  private batches: ParticleBatch[] = [];
  private flakes: ParticleBatch; private mist: ParticleBatch; private hitGlint: ParticleBatch; private hitPowder: ParticleBatch;

  private rime: GroundStrip;
  private RU = { uRimeAge: { value: 0 }, uRimeAfter: { value: 0 }, uRimeHit: { value: 0 }, uRimeW: { value: 0.3 } };
  private crystals: THREE.InstancedMesh;
  private aK: THREE.InstancedBufferAttribute;
  private broken: (Broken | null)[] = new Array(N_ALL).fill(null);
  /** The cycle each feather was last seen attached in: only a feather seen growing can shed. */
  private grown = new Array(N_ALL).fill(-1);
  /** Each crystal's last attached pose (root, axis, scale): a shed one falls from where it was, at the size it had. */
  private lastP = Array.from({ length: N_ALL }, () => new THREE.Vector3()); private lastAx = Array.from({ length: N_ALL }, () => new THREE.Vector3()); private lastS = Array.from({ length: N_ALL }, () => new THREE.Vector3());
  private endAge = Infinity; private hitT0 = -1; private hitEnd = Infinity; private hitSeen = false; private hitN = 0; private lastAge = 0;
  private heightAt: (x: number, z: number) => number;
  // scratch
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private q2 = new THREE.Quaternion(); private s = new THREE.Vector3();
  private p = new THREE.Vector3(); private ax = new THREE.Vector3(); private dir = new THREE.Vector3(); private nn = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0); private tmp = new THREE.Vector3(); private nn2 = new THREE.Vector3();

  constructor(ctx: BeamPartsCtx) {
    this.heightAt = ctx.heightAt;
    const sheet = { uSheet: { value: FIRE_TEX.smokeburn } };
    const batch = (motion: string, look: string, rate: number, life: number, order: number, sd: number, extra: Record<string, { value: unknown }> = {}) => {
      const b = new ParticleBatch({ motion, look, cap: Math.ceil(rate * life) + 2, order, soft: 0.3, uniforms: { ...ctx.U, uRate: { value: rate }, uLife: { value: life }, ...extra } as Record<string, THREE.IUniform> });
      b.u.uSeed.value = ctx.seed + sd;
      this.group.add(b.mesh);
      this.batches.push(b);
      return b;
    };
    this.mist = batch(MIST, LOOK_MIST, RATE.mist(5), RATE.mistLife, 2, 1, { ...sheet, uMistK: { value: 0.14 } });
    batch(STAFF_MIST, LOOK_MIST, RATE.staff, RATE.staffLife, 2, 2, { ...sheet, uMistK: { value: 0.35 } });
    this.hitPowder = batch(HIT_POWDER, LOOK_MIST, RATE.hitPowder(5), RATE.hitPowderLife, 4, 3, { ...sheet, uMistK: { value: 0.5 } });
    this.flakes = batch(FLAKE, LOOK_FLAKE, RATE.flake(5), RATE.flakeLife, 5, 4);
    this.hitGlint = batch(HIT_GLINT, LOOK_GLINT, RATE.hitGlint(5), RATE.hitGlintLife, 5, 5);
    batch(LAUNCH_GLINT, LOOK_GLINT, RATE.launch, RATE.launchLife, 5, 6);
    this.rime = new GroundStrip({ look: `${RIME}`, uniforms: this.RU as Record<string, THREE.IUniform>, order: -1 }, ctx.heightAt, 0.4);
    this.rime.mesh.name = 'arcane.cold.rime';
    this.group.add(this.rime.mesh);
    const geo = crystalGeometry();
    this.aK = new THREE.InstancedBufferAttribute(new Float32Array(N_ALL), 1);
    geo.setAttribute('aK', this.aK);
    const mat = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: CRYSTAL_VERT, fragmentShader: CRYSTAL_FRAG, side: THREE.DoubleSide }));
    this.crystals = new THREE.InstancedMesh(geo, mat, N_ALL);
    this.crystals.frustumCulled = false;
    this.crystals.renderOrder = 4;
    this.crystals.name = 'arcane.cold.crystals';
    this.group.add(this.crystals);
  }

  update(f: BeamFrame): void {
    const n = f.n, age = f.age;
    // the rates
    this.flakes.u.uRate.value = RATE.flake(n); this.mist.u.uRate.value = RATE.mist(n);
    this.hitGlint.u.uRate.value = f.hit ? RATE.hitGlint(n) : 1e-3; this.hitPowder.u.uRate.value = f.hit ? RATE.hitPowder(n) : 1e-3;
    // a new beam, or the clock went back: forget what broke
    if (age < this.lastAge - 0.02) { this.broken.fill(null); this.grown.fill(-1); this.endAge = Infinity; this.hitT0 = -1; this.hitEnd = Infinity; this.hitSeen = false; }
    this.lastAge = age;
    if (f.on < 1 && this.endAge === Infinity) this.endAge = age - (1 - f.on) * 0.14;
    if (f.on >= 1 && f.after <= 0) this.endAge = Infinity;
    if (f.hitOn > 0) { if (!this.hitSeen) { this.hitT0 = age; this.hitEnd = Infinity; this.hitSeen = true; this.hitN++; } }
    else if (this.hitSeen) { this.hitEnd = age; this.hitSeen = false; }
    // the rime
    this.RU.uRimeAge.value = age; this.RU.uRimeAfter.value = f.after; this.RU.uRimeW.value = 0.16 + 0.02 * n;
    this.RU.uRimeHit.value = this.hitT0 >= 0 ? smooth(0, 0.6, Math.min(age, this.hitEnd) - this.hitT0) : 0;
    this.rime.mesh.visible = f.len > 0.05;
    if (this.rime.mesh.visible) this.rime.set(f.a.x, f.a.z, f.b.x, f.b.z, 1.0 + 0.6 * this.RU.uRimeHit.value, 0.9);
    this.crystalsUpdate(f);
  }

  /** Where crystal i of cycle c sits on the beam now: its root, its axis, its length; false if there's nowhere to grow. */
  private place(i: number, c: number, f: BeamFrame, size: number): boolean {
    const len = f.len;
    this.dir.subVectors(f.b, f.a); if (len > 1e-3) this.dir.divideScalar(len); else return false;
    this.nn.set(-this.dir.z, 0, this.dir.x);
    const th = hash(i, c, 3) * Math.PI * 2;
    // a radial direction round the axis
    this.tmp.copy(this.nn).multiplyScalar(Math.cos(th)).addScaledVector(this.up, Math.sin(th));
    const sz = 0.8 + 0.1 * f.n;
    void len;
    if (i < N_ROD) {
      // a frost feather: a forward-leaning primary blade from a fixed root, two shorter branches forking off it
      const j = Math.floor(i / 3), k = i % 3, R = rootOf(j);
      const thR = hash(j, c, 3) * Math.PI * 2;
      this.tmp.copy(this.nn).multiplyScalar(Math.cos(thR)).addScaledVector(this.up, Math.sin(thR));
      const L0 = (0.36 + 0.14 * hash(j, c, 4)) * sz * size, th0 = (0.1 + 0.03 * hash(j, c, 5)) * sz * size;
      this.ax.copy(this.tmp).multiplyScalar(0.75).addScaledVector(this.dir, 0.65).normalize();
      this.p.copy(f.a).addScaledVector(this.dir, R.s).addScaledVector(this.tmp, 0.02);
      if (k === 0) this.s.set(th0 / 0.4, L0, th0 / 0.4);
      else {
        // up the primary, then off to one side or the other, at its own angle
        this.p.addScaledVector(this.ax, L0 * (0.25 + 0.2 * k));
        this.nn2.crossVectors(this.ax, this.tmp).normalize();
        const sgn = (k === 1 ? 1 : -1) * (hash(j, c, 6) > 0.5 ? 1 : -1), ang = 0.6 + 0.3 * hash(j, c, 6 + k);
        this.ax.multiplyScalar(Math.cos(ang)).addScaledVector(this.nn2, sgn * Math.sin(ang)).normalize();
        const Lb = L0 * (0.45 + 0.25 * hash(j, c, 8 + k));
        this.s.set(th0 * 0.7 / 0.4, Lb, th0 * 0.7 / 0.4);
      }
    } else if (i < N_ROD + N_STAFF) {
      const k = i - N_ROD, th2 = (k / N_STAFF) * Math.PI * 2 + 0.3 * hash(i, 0, 9);
      this.tmp.copy(this.nn).multiplyScalar(Math.cos(th2)).addScaledVector(this.up, Math.sin(th2));
      this.p.copy(f.a).addScaledVector(this.dir, 0.03).addScaledVector(this.tmp, 0.07);
      this.ax.copy(this.tmp).multiplyScalar(0.8).addScaledVector(this.dir, 0.6).normalize();
      this.s.setScalar((0.34 + 0.1 * hash(i, 0, 10)) * sz * size);
    } else {
      if (!f.hit) return false;
      // over what it holds: rooted round the end, pointing back at the caster and out
      this.tmp.set(hash(i, c, 11) * 2 - 1, hash(i, c, 12) * 1.6 - 0.5, hash(i, c, 13) * 2 - 1).normalize();
      // over an upright ellipsoid a little below the contact, so the frost takes the body, not one point
      const rr = 0.6 + 0.4 * hash(i, c, 14);
      this.p.set(f.b.x + this.tmp.x * 0.4 * rr, f.b.y + this.tmp.y * 0.58 * rr - 0.28, f.b.z + this.tmp.z * 0.4 * rr);
      this.p.y = Math.max(this.p.y, this.heightAt(this.p.x, this.p.z) + 0.25);
      this.ax.copy(this.tmp).addScaledVector(this.dir, -0.9).normalize();
      this.s.setScalar((0.22 + 0.14 * hash(i, c, 16)) * sz * size);
    }
    return true;
  }

  private crystalsUpdate(f: BeamFrame): void {
    const age = f.age;
    for (let i = 0; i < N_ALL; i++) {
      let k = 0;
      const rod = i < N_ROD, staff = !rod && i < N_ROD + N_STAFF;
      // each crystal's cycle: born at tb, grows, holds, breaks at tBreak and falls
      // feathers: the root's cycle, from when the frost front reaches it; the branches open 0.05 s after the blade
      const R = rod ? rootOf(Math.floor(i / 3)) : null;
      // the hit's crystals grow once per hit, one after another, and hold until the hit ends (then break off and fall)
      const c = staff ? 0 : R ? Math.floor(Math.max(0, age - R.tE) / R.P) : this.hitN;
      const tb = staff ? 0.02 * (i - N_ROD) / N_STAFF : R ? R.tE + c * R.P + (i % 3 ? 0.05 : 0) : this.hitT0 + 0.03 * (i - N_ROD - N_STAFF);
      const start = R ? R.tE : staff ? 0 : this.hitT0;
      let tBreak = Math.min(R ? R.tE + c * R.P + 0.19 + R.hold : Infinity, this.endAge + (rod ? 0.03 + 0.25 * hash(Math.floor(i / 3), c, 20) : 0.02));
      // a root the beam no longer reaches sheds what it holds
      if (R && R.s > f.len - 0.15) tBreak = Math.min(tBreak, age);
      if (!rod && !staff) tBreak = Math.min(tBreak, this.hitEnd);
      const born = (staff || tb >= start) && start >= 0 && tb <= this.endAge && (rod || staff || tb <= this.hitEnd) && (!R || R.s < f.len - 0.15 || age >= tBreak);
      if (born && age >= tb) {
        if (age < tBreak) {
          if (this.place(i, c, f, 1)) {
            // grows: the staff's crown bursts open past its size at the launch, then settles; the others grow in
            const g = staff ? smooth(0, 0.07, age - tb) * (1 + 1.4 * Math.exp(-Math.max(0, age - tb - 0.05) / 0.07)) : R ? smooth(tb, tb + 0.1, age) : Math.pow(smooth(tb, tb + 0.25, age), 0.7);
            this.s.multiplyScalar(g);
            this.s.x *= 1.1; this.s.z *= 1.1;
            this.q.setFromUnitVectors(this.up, this.ax);
            k = 1;
            this.broken[i] = null;
            this.grown[i] = c;
            this.lastP[i].copy(this.p); this.lastAx[i].copy(this.ax); this.lastS[i].copy(this.s);
          }
        } else {
          let b = this.broken[i];
          if ((!b || b.c !== c) && (!R || this.grown[i] === c)) {
            const seen = this.grown[i] === c;
            if (seen) { this.p.copy(this.lastP[i]); this.ax.copy(this.lastAx[i]); this.s.copy(this.lastS[i]); }
            if (seen || this.place(i, c, f, 1)) {
              const vel = new THREE.Vector3().copy(this.ax).multiplyScalar(R ? 0.3 + 0.4 * hash(i, c, 21) : 0.6 + 0.8 * hash(i, c, 21));
              const spin = new THREE.Vector3(hash(i, c, 22) - 0.5, hash(i, c, 23) - 0.5, hash(i, c, 24) - 0.5).normalize().multiplyScalar(6 + 8 * hash(i, c, 25));
              b = this.broken[i] = { c, pos: this.p.clone(), axis: this.ax.clone(), vel, sc: this.s.clone(), spin };
            }
          }
          if (b && b.c === c) {
            const tf = age - tBreak;
            this.p.copy(b.pos).addScaledVector(b.vel, tf); this.p.y -= 4.9 * tf * tf;
            const fl = this.heightAt(this.p.x, this.p.z) + 0.03;
            // shatters on the floor: a quick shrink where it lands
            let land = 1;
            if (this.p.y <= fl) {
              const tl = Math.sqrt(Math.max(0, (b.pos.y - fl) / 4.9));
              land = 1 - smooth(0, 0.12, tf - tl);
              this.p.y = fl;
            }
            if (land > 0) {
              this.q.setFromUnitVectors(this.up, b.axis);
              const w = b.spin.length() * Math.min(tf, 2);
              if (w > 0) { this.q2.setFromAxisAngle(this.tmp.copy(b.spin).normalize(), w); this.q.premultiply(this.q2); }
              this.s.copy(b.sc).multiplyScalar(land);
              k = 1;
            }
          }
        }
      }
      if (!k) { this.s.setScalar(0); this.p.set(0, -1000, 0); this.q.identity(); }
      this.m.compose(this.p, this.q, this.s);
      this.crystals.setMatrixAt(i, this.m);
      this.aK.setX(i, k);
    }
    this.crystals.instanceMatrix.needsUpdate = true;
    this.aK.needsUpdate = true;
  }

  dispose(): void {
    for (const b of this.batches) b.dispose();
    this.rime.dispose();
    this.crystals.geometry.dispose();
    (this.crystals.material as THREE.Material).dispose();
  }
}

export const COLD_BEAM: BeamLookDef = {
  name: 'cold',
  built: true,
  // Cold's card: white and pale cyan to deep steel blue, a dark steel line; flakes fall and settle
  pal: {
    spH: [1.3, 1.45, 1.55], spC: [0.35, 0.6, 0.9],
    fl: [[0.04, 0.1, 0.18], [0.5, 0.85, 1.15], [1.0, 1.25, 1.4], [1.5, 1.6, 1.7], [0.35, 0.7, 1.0]],
    floor: [0.12, 0.28, 0.5], star: 0, grav: 1.5, shedLife: 0.8, shedK: 0.6, light: [0xbfe6ff, 0x9fd4ff], launch: 0.45,
  },
  line: LINE,
  parts: (ctx) => new ColdParts(ctx),
};
