/**
 * Shield's force field, a pane of glass: every barrier of Shield alone
 * (WALL.barrier) as a pane of faintly gold glass standing on a gold seam etched in the floor. Gold is faint on the
 * warm stone, so the bright parts carry it: the crest along its top, the seam at its foot, the edges where a chain of
 * segments ends, slow diagonal glints.
 *
 * Its life, from the sim:
 *   - raise: the seam is drawn first, then the pane rises out of it (the wall's `born` tick);
 *   - hits (EV.wallHit notes): a flash at the point, a ring running out over the glass and the surface flexing; a beam
 *     or spray held on it glows where it touches and sends a ring every so often; a shot turned back flashes brighter;
 *   - weakening: cracks spread from where it was hit as its hp falls; below a third it flickers and opens gaps;
 *   - the end: broken (the sim's burst at its middle) it shatters into shards that fall and dissolve before landing;
 *     dismissed or given way it sinks back into the seam. The seam lingers a moment after either.
 *
 * Coated fields (a wizard's WALL.curtain) are the same glass with their coat laid on it (COATS): the lead coat's look,
 * the lesser coat's parts sparser, the pane's crest, edges and seam drawn over both.
 * Hits and endings are records keyed by tick, so a replayed step adds nothing twice and a rewind drops what's undone.
 * why: code/2026-12-05-force-field
 */
import * as THREE from 'three';
import { EL, EV, MAX_SEATS, MAX_WALLS, N_EL, PHASE, STRUCT, WALL, runeMax, specOf, type World } from '@wizard-sim/sim';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';
import { FIRE_TEX } from './fire-sheets';
import { premulMaterial } from './particles';
import { FX_U } from './stage';

/** The pane's height (u): the stand-in's, a wizard is 2.7. */
/** The pane's geometry height (u); its crest stands CREST_DROP below, with the haze above it. */
export const FIELD_H = 4.9;
const CREST_DROP = 0.45;
const SEC = 1 / 60;
const MAX_HITS = 16, MAX_SCARS = 24;
/** An ally's spell through the glass: the tent's radius and depth (u), and pixels of bend a unit of the normal's lean gives. */
const PASS_R = 1.25, PASS_DEPTH = 0.55, PASS_REFRACT = 60;
/** The seam mesh's half-width (u): room for the raise's shockwave to run out over the floor. */
const SEAM_GEO = 2.6;
/** Seconds: the seam drawing, the pane rising after it, a dissolve, the seam's linger, a shard's fall. */
const SEAM_IN = 0.14, RISE = 0.24, SINK = 0.4, LINGER = 1.6, SHARD_LIFE = 1.2, CRACKLE = 0.09;
/** A held beam or spray: one record per spot while it touches, a new ring this often (s). */
const HOLD_GAP = 0.28;

interface Seg { k: number; owner: number; born: number; ax: number; ay: number; bx: number; by: number; endA: boolean; endB: boolean; coat: Coat }
/** A field's coat for the shader: the lead look (COATS: 0 none, 1 Fire, 2 Cold, 3 Water, 4 Lightning, 5 Life, 6 Arcane, 7 Steam), its strength, the lesser look, its strength. */
type Coat = [number, number, number, number];
const NO_COAT: Coat = [0, 0, 0, 0];
/**
 * Wall k's coat, from the runes it was raised with: Fire and Water together are Steam; the look with more runes leads
 * (ties in the order below), stronger with each rune; the next is the lesser coat, as strong as its share of the runes.
 */
function coatOf(w: World, k: number): Coat {
  if (w.walls.type[k] !== WALL.curtain) return NO_COAT;
  const e = w.walls.els, at = k * N_EL, n = (id: number) => e[at + id - 1];
  let fire = n(EL.fire), water = n(EL.water);
  const looks: [number, number][] = [];
  if (fire && water) { looks.push([7, fire + water]); fire = water = 0; }
  for (const [id, r] of [[1, fire], [2, n(EL.cold) + n(EL.ice)], [3, water], [4, n(EL.lightning)], [5, n(EL.life)], [6, n(EL.arcane)]] as [number, number][]) if (r > 0) looks.push([id, r]);
  if (!looks.length) return NO_COAT;
  looks.sort((a, b) => b[1] - a[1]);
  const total = looks.reduce((s, l) => s + l[1], 0), lead = looks[0], less = looks[1];
  return [lead[0], Math.min(1, 0.55 + 0.15 * lead[1]), less ? less[0] : 0, less ? 0.2 + 0.5 * (less[1] / total) : 0];
}
/**
 * A blow on a barrier, or an ally's spell passing through it. `mode`: 0 a hit, 1 a shot turned back, 2 an ally's shot
 * through, 3 an ally's beam or spray through; `sign` which way a pass travels along the barrier's normal.
 */
interface Hit { tick: number; last: number; k: number; owner: number; born: number; x: number; y: number; h: number; amp: number; mode: number; sign: number }
interface End { tick: number; seg: Seg; broke: boolean; hpK: number }
/**
 * A segment's place in its barrier, so the barrier draws as one surface: `gid` the barrier's index this frame (hits and
 * cracks reach every segment with it), `u0` its start along the whole chain, `len` the chain's length, one `seed` for
 * the chain, and at each end the normal it shares with its neighbour (`nA`, `nB`), so a flexed joint doesn't split.
 */
interface Lay { gid: number; u0: number; len: number; seed: number; nAx: number; nAy: number; nBx: number; nBy: number }
const groupKey = (owner: number, born: number) => `${owner}:${born}`;
const near = (x0: number, y0: number, x1: number, y1: number) => Math.abs(x0 - x1) + Math.abs(y0 - y1) < 0.05;

/** Lay the segments out as chains, one per cast (owner, born); `groups` gets each cast's gid. */
function layout(segs: Seg[], groups: Map<string, number>): Map<Seg, Lay> {
  const out = new Map<Seg, Lay>(), byGroup = new Map<string, Seg[]>();
  for (const s of segs) {
    const key = groupKey(s.owner, s.born);
    if (!byGroup.has(key)) { byGroup.set(key, []); groups.set(key, groups.size); }
    byGroup.get(key)!.push(s);
  }
  const normal = (s: Seg): [number, number] => { const dx = s.bx - s.ax, dy = s.by - s.ay, L = Math.hypot(dx, dy) || 1e-3; return [-dy / L, dx / L]; };
  const avg = (a: [number, number], b: [number, number]): [number, number] => { const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); return l > 1e-3 ? [x / l, y / l] : a; };
  for (const [key, list] of byGroup) {
    const gid = groups.get(key)!, seed = hash(list[0].born, list[0].owner, 11);
    const left = new Set(list), order: Seg[] = [];
    while (left.size) {
      // start a run where nothing joins its A end, or anywhere if it's a closed ring
      let cur: Seg | undefined = [...left].find((s) => !list.some((o) => o !== s && near(o.bx, o.by, s.ax, s.ay))) ?? [...left][0];
      while (cur) {
        left.delete(cur); order.push(cur);
        const c: Seg = cur;
        cur = [...left].find((o) => near(o.ax, o.ay, c.bx, c.by));
      }
    }
    let u = 0;
    const starts: number[] = [];
    for (const s of order) { starts.push(u); u += Math.hypot(s.bx - s.ax, s.by - s.ay); }
    order.forEach((s, i) => {
      const n = normal(s);
      const prev = list.find((o) => o !== s && near(o.bx, o.by, s.ax, s.ay)), next = list.find((o) => o !== s && near(o.ax, o.ay, s.bx, s.by));
      const nA = prev ? avg(normal(prev), n) : n, nB = next ? avg(n, normal(next)) : n;
      out.set(s, { gid, u0: starts[i], len: u, seed, nAx: nA[0], nAy: nA[1], nBx: nB[0], nBy: nB[1] });
    });
  }
  return out;
}

/**
 * How firmly a field is held: its caster's concentration (the Shield pool) above the reserve, 0..1. A field has no hp of
 * its own; it weakens as that drains and gives way whole at the reserve (the sim's structures.ts).
 */
const holdOf = (w: World, owner: number): number => {
  if (owner < 0 || owner >= MAX_SEATS) return 1;
  const max = runeMax(w, owner, EL.shield);
  if (max <= STRUCT.reserve) return 1;
  return Math.max(0, Math.min(1, (w.seats.runes[owner * N_EL + EL.shield - 1] - STRUCT.reserve) / (max - STRUCT.reserve)));
};

const hash = (a: number, b = 0, c = 0): number => {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/**
 * The glass's shape, shared by the pane and its refraction (so what's behind bends exactly where the glass does):
 * where it stands, how far each hit or pass pushes it along its normal, and the normal it ends up with.
 */
const DISP = /* glsl */ `
uniform float uTime;
uniform vec4 uHitA[${MAX_HITS}];   // x, y (height), z, t0
uniform vec4 uHitB[${MAX_HITS}];   // amp (signed: a pass's way through), t last touched, mode (Hit.mode), barrier
uniform float uNHits;
attribute vec3 aNormal;  // the pane's normal in x, z; y carries the raise's flare (1 as it erupts, 0 settled)
attribute vec4 aWall;    // hp 0..1, rise 0..1, live 0..1, barrier
attribute vec4 aUV;      // along the chain (u), up (0..1), to a chain end (u), seed
float pushAt(vec3 p) {
  float push = 0.0;
  for (int i = 0; i < ${MAX_HITS}; i++) {
    if (float(i) >= uNHits) break;
    if (abs(uHitB[i].w - aWall.w) > 0.5) continue;
    float age = uTime - uHitA[i].w, d = distance(p, uHitA[i].xyz);
    if (age < 0.0 || age > 1.2) continue;
    float mode = uHitB[i].z, sgn = sign(uHitB[i].x), a = abs(uHitB[i].x), held = uTime - uHitB[i].y;
    if (mode < 1.5) {
      // a hit: a dent at the point, then a ring of waves running out
      push -= a * 0.16 * exp(-d * d * 3.0) * exp(-age * 9.0);
      float front = age * 3.2;
      push += a * 0.07 * sin((d - front) * 9.0) * exp(-abs(d - front) * 2.5) * exp(-age * 3.5) * smoothstep(0.0, 0.3, d);
    } else if (mode < 2.5) {
      // an ally's shot: the glass is dragged along with it into a tent, let go, springs back past flat, wobbles out
      float tent = 1.0 - smoothstep(0.0, ${PASS_R.toFixed(2)}, d); tent *= tent;
      float env = age < 0.07 ? age / 0.07 : cos((age - 0.07) * 24.0) * exp(-(age - 0.07) * 7.0);
      push += sgn * a * ${PASS_DEPTH.toFixed(2)} * tent * env;
    } else {
      // an ally's beam: a steady dip round it like a lens while it holds, shimmering; wider than the beam's own glow,
      // which would hide a narrower one
      float on = held < 0.08 ? 1.0 : exp(-(held - 0.08) * 6.0);
      float tent = 1.0 - smoothstep(0.0, ${(PASS_R * 1.5).toFixed(2)}, d); tent *= tent;
      push += sgn * a * (${(PASS_DEPTH * 1.1).toFixed(2)} + 0.04 * sin(uTime * 11.0 + d * 7.0)) * tent * on;
    }
  }
  return push;
}
// the glass where it stands, before any push: risen out of the seam, the top in its slow wave
vec3 baseAt() {
  vec3 p = position;
  p.y = mix(position.y - aUV.y * ${FIELD_H.toFixed(2)}, position.y, aWall.y);
  p.y += sin(aUV.x * 0.7 - uTime * 1.3) * 0.12 * aUV.y * aUV.y * aUV.y * aWall.y;
  return p;
}
// pushed, with the normal it bends to (from the push's slope along the pane and up it)
void bent(out vec3 p, out vec3 n0, out vec3 n) {
  vec3 b = baseAt();
  n0 = vec3(aNormal.x, 0.0, aNormal.z);
  vec3 t = vec3(-n0.z, 0.0, n0.x), up = vec3(0.0, 1.0, 0.0);
  float e = 0.12, k = pushAt(b);
  p = b + n0 * k;
  n = k == 0.0 ? n0 : normalize(n0 - t * (pushAt(b + t * e) - k) / e - up * (pushAt(b + up * e) - k) / e);
}`;

const PANE_VERT = /* glsl */ `
${DISP}
varying float vIntro;
varying vec3 vWorld;
varying vec4 vWall;
varying vec4 vUV;
varying vec3 vN, vN0;   // the bent normal and the flat one (world): the glass's glints as it flexes
attribute vec4 aCoat;   // the coat: lead look, its strength, lesser look, its strength (COATS)
varying vec4 vCoat;
void main() {
  vec3 p, n0, n;
  bent(p, n0, n);
  vWorld = p; vWall = aWall; vUV = aUV; vIntro = aNormal.y; vCoat = aCoat;
  vN = n; vN0 = n0;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

/** The refraction: the pane drawn into the stage's distortion pass, bending the frame by how far its normal leans. */
const BEND_VERT = /* glsl */ `
${DISP}
varying vec2 vOff; varying float vViewZ; varying float vLive;
void main() {
  vec3 p, n0, n;
  bent(p, n0, n);
  vOff = (viewMatrix * vec4(n - n0, 0.0)).xy; vLive = aWall.z;
  vec4 mv = viewMatrix * vec4(p, 1.0); vViewZ = mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const BEND_FRAG = /* glsl */ `
#include <packing>
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar;
varying vec2 vOff; varying float vViewZ; varying float vLive;
void main() {
  float scene = -perspectiveDepthToViewZ(texture2D(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  if (-vViewZ > scene + 0.12 || dot(vOff, vOff) < 1e-5) discard;   // behind something nearer, or flat
  gl_FragColor = vec4(vOff * ${PASS_REFRACT.toFixed(1)} * vLive, 1.0, 1.0);
}`;

const NOISE = /* glsl */ `
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 h22(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
// distance to the nearest edge of a Voronoi cell: thin lines where it is small
float cellEdge(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), o = h22(i + g), r = g + o - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return sqrt(d2) - sqrt(d1);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }`;

/**
 * The coats a field can wear, as layers on the glass (premultiplied colour, alpha), each drawn at strength k (more runes,
 * more of it; a lesser coat is the same parts at a lower k, so sparser). u runs along the chain, y up from the floor (u),
 * dC from the crest (above it > 0), s the chain's seed. The pane, its crest, edges and seam are drawn over them, so a
 * coated field always still reads as Shield's.
 * why: code/2026-12-06-coated-fields
 */
const COATS = /* glsl */ `
vec4 coatFire(float k, float u, float y, float dC, float s) {
  // the Burning sheath's recipe (fire-body.ts): the painted flow of tongues panning up the glass, bent by noise, eroded
  // by a threshold that rises with height so it breaks into tongues; toon heat bands in HDR; a deep red outline
  float t = uTime;
  float n1 = fbm(vec2(u * 1.1 + s * 9.0, y * 0.8 - t * 2.4)), n2 = fbm(vec2(u * 2.6 + 11.0, y * 1.9 - t * 4.2));
  float n = n1 * 0.62 + n2 * 0.38;
  vec2 fuv = vec2(u * 0.42 + (n1 - 0.5) * 0.25, y * 0.3 - t * 1.25 + (n2 - 0.5) * 0.12);
  vec3 tex = uHasFlow > 0.5 ? texture2D(uFlow, fuv).rgb : vec3(n);
  float tl = max(tex.r, max(tex.g, tex.b)), val = n * 0.45 + tl * 0.55 + 0.2;
  float front = 1.0 + 2.0 * k;
  float er = 0.12 + 0.95 * smoothstep(0.0, front, y);
  // the crest burns too: tongues streaming up off it into the haze
  float erC = mix(2.0, 0.2 + 0.85 * smoothstep(-0.7, 0.45, dC) / (0.6 + 0.4 * k), smoothstep(-1.1, -0.6, dC));
  er = min(er, erC);
  float a = smoothstep(er - 0.03, er + 0.03, val);
  float line = smoothstep(er - 0.1, er - 0.04, val) - a;   // the outline, just outside the flame
  float h = 0.08 + 0.75 * clamp(er, 0.0, 1.0) + (0.5 - n) * 0.9;
  vec3 white = vec3(2.6, 2.3, 1.6), yellow = vec3(2.0, 1.05, 0.12), orange = vec3(1.25, 0.3, 0.03), red = vec3(0.6, 0.07, 0.015);
  float e = 0.02;
  vec3 c = mix(white, yellow, smoothstep(0.16 - e, 0.16 + e, h));
  c = mix(c, orange, smoothstep(0.45 - e, 0.45 + e, h));
  c = mix(c, red, smoothstep(0.72 - e, 0.72 + e, h));
  vec3 painted = tex * vec3(2.4, 1.2, 0.55) * mix(vec3(1.0), vec3(0.8, 0.42, 0.3), smoothstep(0.45, 1.0, h));
  c = mix(c, painted, 0.55 * uHasFlow);
  float cover = mix(0.35, 0.85, smoothstep(0.12, 0.55, tl));
  vec4 o = vec4(c * cover, cover) * a + vec4(0.32, 0.04, 0.01, 0.75) * line * 0.9;
  // soot rising above the tongues
  float soot = (1.0 - a) * smoothstep(0.55, 0.8, fbm(vec2(u * 1.4 + s, y * 0.8 - t * 1.3))) * smoothstep(front * 0.5, front, y) * (1.0 - smoothstep(-0.2, 0.4, dC)) * 0.3 * k;
  return vec4(o.rgb * (1.0 - soot), min(1.0, o.a + soot));
}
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
vec4 coatWater(float k, float u, float y, float dC, float dFoot, float s) {
  float fall = uTime * 2.4;
  // a thin sheet running down the glass, streaks stretched along the fall, the middle faster
  float st = vnoise(vec2(u * 6.0 + s * 13.0, y * 0.35 + fall));
  float st2 = vnoise(vec2(u * 14.0 + s * 3.0, y * 0.5 + fall * 1.5));
  float streak = smoothstep(0.72, 0.95, st) * 0.7 + smoothstep(0.8, 0.97, st2) * 0.5;
  float thick = 0.6 + 0.4 * fbm(vec2(u * 0.7 + s, y * 0.3 + fall * 0.3));
  float film = (0.36 + 0.18 * k) * thick;
  vec3 col = mix(vec3(0.02, 0.16, 0.26), vec3(0.08, 0.36, 0.46), smoothstep(0.5, 1.0, thick)) * film;
  float a = film;
  // rivulets: thicker water, aqua, hiding what's behind rather than adding light (water never glows)
  float sa = streak * 0.5 * (0.6 + 0.4 * k);
  col = col * (1.0 - sa) + vec3(0.32, 0.62, 0.72) * sa; a = a * (1.0 - sa) + sa;
  // beads sliding down
  vec2 q = vec2(u * 3.0, y * 2.2 + uTime * 0.9); vec2 qi = floor(q);
  float bead = step(0.7 - 0.2 * k, h21(qi + 5.0)) * (1.0 - smoothstep(0.06, 0.11, length((fract(q) - h22(qi)) * vec2(1.0, 0.7))));
  col = mix(col, vec3(0.85, 0.97, 1.0), bead * 0.8); a = max(a, bead * 0.75);
  // foam pouring off the crest and splashing at the foot
  float foam = exp(-abs(dC) / 0.12) * smoothstep(0.4, 0.75, vnoise(vec2(u * 6.0, uTime * 3.0 + y * 2.0)));
  foam += exp(-dFoot / 0.2) * smoothstep(0.45, 0.8, vnoise(vec2(u * 5.0 + uTime * 0.5, uTime * 4.0)));
  foam *= (0.5 + 0.5 * k);
  col = mix(col, vec3(0.95, 0.99, 1.0), min(1.0, foam)); a = max(a, min(1.0, foam) * 0.85);
  return vec4(col, a);
}
vec4 coatLightning(float k, float u, float y, float dEdge, float s) {
  vec3 col = vec3(0.0); float a = 0.0;
  // still, jagged bolts across the face, fired on jittered beats, flashing then dying as afterimages
  float W = 2.2, ci = floor(u / W);
  for (int j = -1; j <= 1; j++) {
    float c = ci + float(j), rate = 3.0 + 2.0 * k;
    float tb = uTime * rate + h21(vec2(c, 9.0 + s)), beat = floor(tb), age = fract(tb) / rate;
    if (h21(vec2(c, beat)) > 0.75 + 0.25 * k) continue;
    float u0 = c * W + h21(vec2(c, beat + 1.3)) * W * 0.5, len = 1.4 + 2.2 * h21(vec2(c, beat + 2.7));
    float f = (u - u0) / len;
    if (f < 0.0 || f > 1.0) continue;
    float y0 = 0.5 + h21(vec2(c, beat + 4.1)) * 3.3, y1 = 0.5 + h21(vec2(c, beat + 5.3)) * 3.3;
    float kn = f * 8.0, i0 = floor(kn), fr = fract(kn);
    float j0 = (h21(vec2(i0, beat + c * 3.1)) - 0.5) * 0.8 * step(0.5, i0);
    float j1 = (h21(vec2(i0 + 1.0, beat + c * 3.1)) - 0.5) * 0.8 * step(i0 + 1.0, 7.5);
    float d = abs(y - mix(y0, y1, f) - mix(j0, j1, fr));
    float life = age < 0.06 ? 1.0 : 0.25 + 0.75 * exp(-(age - 0.06) * 8.0);
    float core = exp(-d / 0.02) * life, glow = exp(-d / 0.14) * life, ink = exp(-d / 0.3) * life;
    // a dark violet halo under each bolt, so it reads on the pale stone
    col = col * (1.0 - ink * 0.55) + vec3(0.1, 0.03, 0.22) * ink * 0.55;
    col += vec3(2.2, 2.1, 2.4) * core + vec3(1.0, 0.8, 1.5) * glow;
    a = a * (1.0 - ink * 0.55) + ink * 0.55 + core * 0.8 + glow * 0.35;
  }
  // charged air in the glass: faint violet veins; filaments clinging to the edges
  float vein = (1.0 - smoothstep(0.0, 0.035, cellEdge(vec2(u, y) * 1.5 + s * 5.0))) * (0.12 + 0.16 * k);
  float fil = exp(-dEdge / 0.12) * step(0.6, vnoise(vec2(y * 9.0, floor(uTime * 12.0)))) * k;
  col += vec3(0.6, 0.45, 1.0) * vein + vec3(0.85, 0.8, 1.0) * fil; a += vein * 0.6 + fil * 0.5;
  return vec4(col, a);
}
vec4 coatLife(float k, float u, float y, float dC, float dFoot, float s) {
  // a green-gold glow through the glass, stronger towards the foot and the crest
  float film = (0.22 + 0.14 * k) * (0.7 + 0.5 * max(exp(-y / 1.2), exp(-abs(dC) / 0.6)));
  vec3 col = vec3(0.16, 0.42, 0.1) * film; float a = film * 0.8;
  // pollen motes rising through the glass, gold-white and green
  vec2 q = vec2(u * 2.4 + s * 7.0, y * 1.7 - uTime * 0.7); vec2 qi = floor(q);
  float has = step(1.0 - (0.35 + 0.4 * k), h21(qi));
  float d = length(fract(q) - h22(qi)), r = 0.07 + 0.09 * h21(qi + 2.0);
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
vec4 coatArcane(float k, float u, float y, float dC, float s) {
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
vec4 coatSteam(float k, float u, float y, float dC, float dFoot, float s) {
  // vapour boiling up off the face: densest low, rolling over the crest, rising faster as it climbs
  vec2 q = vec2(u * 0.75 + s * 5.0, y * 0.6 - uTime * (0.7 + 0.08 * y));
  float n = fbm(q + vec2(fbm(q * 1.7) * 0.9, 0.0));
  float dens = smoothstep(0.28, 0.62, n) * (0.35 + 0.75 * max(exp(-y / 1.8), exp(-abs(dC) / 0.5))) * (0.55 + 0.45 * k);
  // grey in its rolls so it reads as a body on pale stone, warm white where it's lit
  vec3 c = mix(vec3(0.3, 0.3, 0.33), vec3(1.05, 1.0, 0.95), smoothstep(0.45, 0.8, n));
  float a = min(0.92, dens * 2.6);
  vec3 col = c * a + vec3(1.0, 0.7, 0.5) * exp(-dFoot / 0.25) * 0.25 * k;
  // condensation beads on the glass
  vec2 b = vec2(u, y) * 5.0; vec2 bi = floor(b);
  float bead = step(0.75, h21(bi + s)) * (1.0 - smoothstep(0.05, 0.09, length(fract(b) - h22(bi))));
  col = mix(col, vec3(1.0, 0.97, 0.93), bead * 0.6); a = max(a, bead * 0.5);
  return vec4(col, a);
}
vec4 coatOf(float id, float k, float u, float y, float dC, float dFoot, float dEdge, float s) {
  if (id < 0.5 || k <= 0.0) return vec4(0.0);
  if (id < 1.5) return coatFire(k, u, y, dC, s);
  if (id < 2.5) return coatCold(k, u, y, dC, dFoot, dEdge, s);
  if (id < 3.5) return coatWater(k, u, y, dC, dFoot, s);
  if (id < 4.5) return coatLightning(k, u, y, dEdge, s);
  if (id < 5.5) return coatLife(k, u, y, dC, dFoot, s);
  if (id < 6.5) return coatArcane(k, u, y, dC, s);
  return coatSteam(k, u, y, dC, dFoot, s);
}`;

const PANE_FRAG = /* glsl */ `
uniform float uTime;
uniform vec4 uHitA[${MAX_HITS}];
uniform vec4 uHitB[${MAX_HITS}];
uniform float uNHits;
uniform vec4 uScar[${MAX_SCARS}];   // x, y, z, wall slot
uniform float uNScars;
uniform sampler2D uFlow;   // Fire's painted flow of tongues (fire-sheets.ts), for the Fire coat
uniform float uHasFlow;
varying vec3 vWorld;
varying vec4 vWall;
varying vec4 vUV;
varying float vIntro;
varying vec3 vN, vN0;
varying vec4 vCoat;
${NOISE}
${COATS}
// a sharp glint off the glass for normal n (either face), from a light high behind the camera's left
float glintOf(vec3 n, vec3 view) {
  vec3 L = normalize(vec3(-0.4, 0.8, 0.45));
  return pow(max(abs(dot(reflect(-view, n), L)), 0.0), 40.0);
}
void main() {
  float hp = vWall.x, live = vWall.z, v = vUV.y, u = vUV.x;
  float top = 1.0;   // the pane is stretched up out of the seam as it rises (the vertex shader), so its top is always v = 1
  vec3 gold = vec3(1.0, 0.78, 0.36), white = vec3(1.0, 0.95, 0.82);
  float H = ${FIELD_H.toFixed(2)};
  // the glass: a faint gold body, a little stronger towards the crest and the foot
  float body = 0.09 + 0.10 * smoothstep(0.55, 1.0, v / max(top, 0.01)) + 0.08 * (1.0 - smoothstep(0.0, 0.18, v));
  // slow diagonal glints across it, as on a pane of glass
  float g = fract(u * 0.16 + vWorld.y * 0.22 - uTime * 0.05 + vUV.w * 3.0);
  float glint = smoothstep(0.0, 0.015, g) * (1.0 - smoothstep(0.015, 0.05, g)) * 0.55;
  float g2 = fract(u * 0.16 + vWorld.y * 0.22 - uTime * 0.05 + 0.37 + vUV.w * 3.0);
  glint += smoothstep(0.0, 0.006, g2) * (1.0 - smoothstep(0.006, 0.02, g2)) * 0.35;
  // the crest along the top, the foot, the edges where a chain of segments ends
  // each line is inked: a wider amber band that darkens the stone, a hot gold core inside it (light alone washes out on
  // the bright stone, and gold brighter than the sand can only be white)
  // the crest isn't the geometry's top: it's a wavering line CREST_DROP below it, and above it the glass gives way to a
  // haze of gold wisps that fades out, so the top edge is soft and alive rather than cut
  float y = v * H;
  float wob = (vnoise(vec2(u * 0.9 - uTime * 0.8, uTime * 0.35)) - 0.5) * 0.16 + sin(u * 2.3 - uTime * 2.1) * 0.03;
  float dC = y - (H - ${CREST_DROP.toFixed(2)} + wob);   // above the crest > 0
  float above = max(0.0, dC), dTop = max(0.0, -dC), dFoot = y, dEdge = vUV.z;
  float clear = dC > 0.0 ? 0.0 : 1.0;   // the glass body stops at the crest
  float edgeK = exp(-above / 0.14);      // the side edges soften into the haze too
  float ink = max(max(exp(-dTop / 0.09) * 0.55 * clear, exp(-dFoot / 0.08) * 0.8), exp(-dEdge / 0.09) * edgeK);
  float flick = 0.8 + 0.2 * vnoise(vec2(u * 3.1, uTime * 3.0));
  float hot = exp(-abs(dC) / 0.045) * flick + exp(-dFoot / 0.03) * 0.7 + exp(-dEdge / 0.03) * 0.9 * edgeK;
  // the haze: wisps drifting up off the crest, broken by noise, gone by the geometry's top
  float wisp = smoothstep(0.35, 0.85, vnoise(vec2(u * 2.6, y * 3.2 - uTime * 1.6))) * 0.7 + 0.3;
  float haze = exp(-above / 0.16) * wisp * (1.0 - smoothstep(${(CREST_DROP - 0.1).toFixed(2)}, ${CREST_DROP.toFixed(2)}, above)) * (dC > 0.0 ? 1.0 : 0.0);
  float halo = exp(-abs(dC) / 0.22) + exp(-dEdge / 0.18) * 0.6 * edgeK;   // the glow a bloom would give
  float sheen = (exp(-dTop / 0.5) * 0.5 + exp(-dEdge / 0.4) * 0.3) * clear;   // the glass brighter near its rim
  body *= clear; glint *= clear;
  vec3 amber = vec3(0.5, 0.22, 0.0);
  gold = vec3(1.0, 0.7, 0.16);
  // the body darkens what's behind it a little towards amber
  vec3 col = amber * body * 0.6 + gold * sheen * 0.35;
  float a = body * 1.7 + sheen * 0.25;
  col += mix(gold, white, 0.5) * glint * 0.7; a += glint * 0.25;
  // the coats, laid over the glass, under its crest, edges and seam: the lead, then the lesser one over it (sparser, so
  // it shows through the lead's gaps rather than being buried under it)
  float sd = vUV.w * 7.0;
  vec4 c1 = coatOf(vCoat.x, vCoat.y, u, y, dC, dFoot, dEdge, sd);
  col = c1.rgb + col * (1.0 - min(1.0, c1.a)); a = min(1.0, c1.a) + a * (1.0 - min(1.0, c1.a));
  vec4 c2 = coatOf(vCoat.z, vCoat.w, u, y, dC, dFoot, dEdge, sd + 3.0);
  col = c2.rgb + col * (1.0 - min(1.0, c2.a)); a = min(1.0, c2.a) + a * (1.0 - min(1.0, c2.a));
  float coated = step(0.5, vCoat.x);
  col = mix(col, amber * 0.55, ink * 0.85 * (1.0 - 0.4 * coated)); a = mix(a, 0.92, ink * 0.85 * (1.0 - 0.4 * coated));
  col += gold * (hot * 2.0 + halo * 0.5 + haze * 0.9) + white * hot * hot * 0.5; a = max(a, min(1.0, hot * 0.9)); a += haze * 0.35;
  // the raise: the whole pane flares as it erupts, streaks of light shooting up it
  float fl = vIntro * vIntro;
  if (fl > 0.0) {
    float streak = smoothstep(0.6, 0.95, vnoise(vec2(u * 3.5, vUV.w * 7.0))) * smoothstep(0.2, 0.9, fract(v * 0.8 - uTime * 2.4 + vnoise(vec2(u * 3.5, 1.0))));
    float f = fl * (0.3 + streak * 1.8 * (0.4 + 0.6 * v)) * (dC > 0.0 ? exp(-above / 0.3) : 1.0);
    col += (gold * 0.9 + white * 0.35) * f; a += f * 0.35;
  }
  // hits: a flash at the point, a bright ring running out, a glow while a beam holds on it
  vec3 hitCol = vec3(0.0); float hitA = 0.0;
  for (int i = 0; i < ${MAX_HITS}; i++) {
    if (float(i) >= uNHits) break;
    if (abs(uHitB[i].w - vWall.w) > 0.5) continue;
    float age = uTime - uHitA[i].w, held = uTime - uHitB[i].y, d = distance(vWorld, uHitA[i].xyz);
    if (age < 0.0) continue;
    float mode = uHitB[i].z, aa = abs(uHitB[i].x), k = 0.0;
    if (mode < 1.5) {
      float amp = aa * (1.0 + mode);
      float flash = exp(-d * d * 10.0) * (exp(-age * 9.0) + (held < 0.08 ? 0.7 : 0.0));
      float front = age * 3.2;
      float ring = exp(-abs(d - front) / 0.05) * exp(-age * 3.2) * smoothstep(0.05, 0.25, d);
      float halo = exp(-d * 2.2) * exp(-age * 5.0) * 0.35;
      k = amp * (flash * 2.2 + ring * 1.1 + halo);
    }   // an ally's spell through draws nothing of its own: the glass bends (vBend, below) and what's behind it refracts
    hitCol += mix(gold, white, 0.35) * k; hitA += min(1.0, k) * 0.6;
  }
  col += hitCol; a += hitA;
  // as the glass flexes it catches the light: only the glint the bending adds (bent minus flat), so a flat pane shows
  // none, and it slides over the curve as it moves
  vec3 view = normalize(cameraPosition - vWorld);
  float glint2 = max(0.0, glintOf(normalize(vN), view) - glintOf(vN0, view));
  col += (white * 0.8 + gold * 0.6) * glint2 * clear; a += glint2 * 0.4 * clear;
  // cracks: fine bright fractures round where it was hit, spreading as its hp falls
  float hurt = 1.0 - hp;
  if (hurt > 0.15) {
    float crack = 0.0;
    vec2 q = vec2(u, vWorld.y) * 2.3;
    float e = cellEdge(q + vec2(vUV.w * 17.0, 0.0)), e2 = cellEdge(q * 2.1 + 5.3);
    float lines2 = (1.0 - smoothstep(0.0, 0.05, e)) + 0.6 * (1.0 - smoothstep(0.0, 0.035, e2));
    for (int i = 0; i < ${MAX_SCARS}; i++) {
      if (float(i) >= uNScars) break;
      if (abs(uScar[i].w - vWall.w) > 0.5) continue;
      float R = 0.15 + 1.7 * smoothstep(0.15, 0.9, hurt);
      float d = distance(vWorld, uScar[i].xyz) + vnoise(vec2(u, vWorld.y) * 3.0) * 0.35;
      crack = max(crack, 1.0 - smoothstep(R * 0.6, R, d));
    }
    float flick = 0.75 + 0.25 * sin(uTime * 23.0 + u * 3.0);
    float c = crack * lines2 * flick;
    col += mix(gold, white, 0.4) * c * 1.4; a += c * 0.6;
  }
  // weak: it flickers and opens gaps
  if (hp < 0.35) {
    float w = 1.0 - hp / 0.35;
    float fl = 0.65 + 0.35 * step(0.35, vnoise(vec2(uTime * 14.0, vUV.w * 9.0)));
    float gaps = smoothstep(0.62 - 0.35 * w, 0.7 - 0.35 * w, vnoise(vec2(u * 1.6, vWorld.y * 1.6) + uTime * 0.4));
    col *= mix(1.0, fl * (1.0 - gaps * 0.85), w); a *= mix(1.0, fl * (1.0 - gaps * 0.85), w);
  }
  col *= live; a *= live;
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
}`;

const SEAM_FRAG = /* glsl */ `
uniform float uTime;
varying vec3 vWorld;
varying vec4 vWall;   // drawn 0..1, live (fades in the aftermath), age (s, for the raise's shockwave), -
varying vec4 vUV;     // along (u, 0..len), across (-1..1), length, seed
${NOISE}
void main() {
  float drawn = vWall.x, live = vWall.y;
  // the seam is drawn from its middle outward
  float hl = vUV.z * 0.5, from = abs(vUV.x - hl);
  if (from > hl * drawn + 0.001) discard;
  float x = abs(vUV.y) * ${SEAM_GEO.toFixed(2)};   // u from the seam's line
  float rim = 1.0 - smoothstep(${(SEAM_GEO - 0.5).toFixed(2)}, ${SEAM_GEO.toFixed(2)}, x);
  float age = vWall.z - 0.08;   // the pane erupts just after the seam is drawn
  vec3 gold = vec3(1.0, 0.6, 0.14), white = vec3(1.0, 0.94, 0.8);
  // a ruled band etched in the floor: a hot core line, a thin rule each side, glyph dashes between them on an amber
  // underlay that darkens the stone, and the field's light spilling out over the floor round it
  float core = exp(-x / 0.05) * (1.0 + 2.0 * exp(-max(age, 0.0) * 6.0));   // it flares as the pane erupts
  float rule = exp(-abs(x - 0.3) / 0.014);
  float band = 1.0 - smoothstep(0.26, 0.3, x);
  float u = vUV.x;
  float glyph = step(0.45, fract(u * 2.6 + vUV.w)) * step(0.3, fract(u * 7.3 + vUV.w * 3.0)) * smoothstep(0.08, 0.1, x) * (1.0 - smoothstep(0.2, 0.22, x));
  float spill = exp(-x / 0.55) * rim;
  // the raise's shockwave: a ring of light running out over the floor from the seam
  // inked like every line here: a dark amber band with a hot gold core, so it reads on the pale stone
  float sd = abs(x - 0.2 - age * 6.0), sf = age > 0.0 ? exp(-age * 4.0) * rim : 0.0;
  float shock = exp(-sd / 0.07) * sf, shockInk = exp(-sd / 0.28) * sf;
  float tip = exp(-(hl * drawn - from) / 0.12) * (1.0 - drawn) * 2.0;   // the bright pen as it draws
  float run = 0.75 + 0.25 * smoothstep(0.7, 1.0, sin(u * 1.3 - uTime * 2.2));   // a slow pulse running along it
  vec3 amber = vec3(0.42, 0.2, 0.02);
  float a = band * 0.45 + spill * 0.12 + shockInk * 0.45 + shock * 0.3;
  vec3 col = amber * 0.4 * band + amber * 0.3 * shockInk + (gold * 2.4 + white * 0.5) * shock;
  col += (gold * (core * 2.6 + rule * 1.4 + glyph * 0.9 + spill * 0.55 + tip) + white * core * core * 0.6) * run;
  a = min(1.0, max(a, max(core, max(rule, glyph * 0.8))));
  col *= live; a *= live;
  gl_FragColor = vec4(col, a);
}`;

const SEAM_VERT = /* glsl */ `
attribute vec4 aWall;
attribute vec4 aUV;
varying vec3 vWorld;
varying vec4 vWall;
varying vec4 vUV;
void main() { vWorld = position; vWall = aWall; vUV = aUV; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;

const SHARD_VERT = /* glsl */ `
attribute vec3 aBary;
attribute float aAlpha;
varying vec3 vBary;
varying float vAlpha;
void main() { vBary = aBary; vAlpha = aAlpha; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;

const SHARD_FRAG = /* glsl */ `
varying vec3 vBary;
varying float vAlpha;
void main() {
  float e = min(vBary.x, min(vBary.y, vBary.z));
  float rim = exp(-e / 0.08), ink = exp(-e / 0.2);
  vec3 col = vec3(0.5, 0.25, 0.02) * 0.4 + vec3(1.0, 0.7, 0.16) * rim * 2.2 + vec3(1.0, 0.95, 0.82) * rim * rim * 0.8;
  float a = 0.3 + ink * 0.35 + rim * 0.4;
  gl_FragColor = vec4(col * vAlpha, a * vAlpha);
}`;

/** A growable buffer geometry rebuilt each frame from plain arrays. */
class Dyn {
  readonly geometry = new THREE.BufferGeometry();
  private caps = new Map<string, number>();
  set(name: string, data: number[], size: number): void {
    const n = data.length / size, cap = this.caps.get(name) ?? 0;
    let attr = this.geometry.getAttribute(name) as THREE.BufferAttribute | undefined;
    if (!attr || n > cap) {
      const c = Math.max(64, 1 << Math.ceil(Math.log2(Math.max(1, n))));
      attr = new THREE.BufferAttribute(new Float32Array(c * size), size);
      attr.setUsage(THREE.DynamicDrawUsage);
      this.geometry.setAttribute(name, attr);
      this.caps.set(name, c);
    }
    (attr.array as Float32Array).set(data);
    attr.needsUpdate = true;
  }
  draw(n: number): void { this.geometry.setDrawRange(0, n); }
}

export class ForceFields {
  readonly group = new THREE.Group();
  /** The glass's refraction where hits and allies' spells flex it: the host adds it to the stage's distortion scene (FxStage.distort). */
  readonly haze = new THREE.Group();
  private readonly U = {
    uTime: { value: 0 }, uNHits: { value: 0 }, uNScars: { value: 0 },
    uHitA: { value: Array.from({ length: MAX_HITS }, () => new THREE.Vector4()) },
    uHitB: { value: Array.from({ length: MAX_HITS }, () => new THREE.Vector4()) },
    uScar: { value: Array.from({ length: MAX_SCARS }, () => new THREE.Vector4()) },
    uFlow: { value: FIRE_TEX.flow }, uHasFlow: { value: FIRE_TEX.flow ? 1 : 0 },
  };
  private readonly pane = new Dyn();
  private readonly seam = new Dyn();
  private readonly shards = new Dyn();
  private hits: Hit[] = [];
  /** Where each missile was after the last step, to find the ones that crossed a barrier since. */
  private shots = new Map<number, { x: number; y: number }>();
  private ends: End[] = [];
  /** What stood after the last step: slot -> its segment and hp, to know what went and how. */
  private prev = new Map<number, { seg: Seg; hpK: number }>();

  constructor() {
    const mk = (vert: string, frag: string, u: object) => premulMaterial(new THREE.ShaderMaterial({ uniforms: u as Record<string, THREE.IUniform>, vertexShader: vert, fragmentShader: frag, side: THREE.DoubleSide }));
    const seamM = mk(SEAM_VERT, SEAM_FRAG, { uTime: this.U.uTime });
    seamM.polygonOffset = true; seamM.polygonOffsetFactor = -2; seamM.polygonOffsetUnits = -2;
    const meshes: [Dyn, THREE.ShaderMaterial, string, number][] = [
      [this.seam, seamM, 'field.seam', 1],
      [this.pane, mk(PANE_VERT, PANE_FRAG, this.U), 'field.pane', 3],
      [this.shards, mk(SHARD_VERT, SHARD_FRAG, {}), 'field.shards', 4],
    ];
    for (const [d, m, name, order] of meshes) {
      const mesh = new THREE.Mesh(d.geometry, m);
      mesh.name = name; mesh.frustumCulled = false; mesh.renderOrder = order;   // ?fxoff= (view3d/fx-off.ts)
      this.group.add(mesh);
    }
    this.group.name = 'force-field';
    // the refraction: the same glass, drawn into the stage's distortion pass while something flexes it
    const bendM = new THREE.ShaderMaterial({ uniforms: { ...this.U, ...FX_U }, vertexShader: BEND_VERT, fragmentShader: BEND_FRAG, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    const bendMesh = new THREE.Mesh(this.pane.geometry, bendM);
    bendMesh.name = 'field.refract'; bendMesh.frustumCulled = false;
    this.haze.add(bendMesh); this.haze.visible = false;
  }

  /** Does this module draw wall k (so the stand-ins don't)? */
  static draws(w: World, k: number): boolean { const ty = w.walls.type[k]; return ty === WALL.barrier || (ty === WALL.curtain && w.walls.owner[k] >= 0); }

  private segments(w: World): Seg[] {
    const wl = w.walls, out: Seg[] = [];
    for (let k = 0; k < MAX_WALLS; k++) {
      if (!ForceFields.draws(w, k)) continue;
      out.push({ k, owner: wl.owner[k], born: wl.born[k], ax: wl.x1[k], ay: wl.y1[k], bx: wl.x2[k], by: wl.y2[k], endA: true, endB: true, coat: coatOf(w, k) });
    }
    // a chain's inner joins aren't edges: an end shared with another segment of the same cast
    for (const s of out) for (const o of out) {
      if (o === s || o.born !== s.born || o.owner !== s.owner) continue;
      if (near(s.ax, s.ay, o.ax, o.ay) || near(s.ax, s.ay, o.bx, o.by)) s.endA = false;
      if (near(s.bx, s.by, o.ax, o.ay) || near(s.bx, s.by, o.bx, o.by)) s.endB = false;
    }
    return out;
  }

  afterStep(w: World): void {
    const tick = w.clock[0], wl = w.walls;
    for (const e of w.events) {
      if (e.kind !== 'note' || e.ev !== EV.wallHit) continue;
      const k = e.who;
      if (k < 0 || k >= MAX_WALLS || !(this.prev.has(k) || ForceFields.draws(w, k))) continue;
      const born = wl.born[k], owner = wl.owner[k], ex = e.x ?? 0, ey = e.y ?? 0, amt = e.amount ?? 0;
      if (this.hits.some((h) => h.last === e.tick && h.k === k && Math.abs(h.x - ex) < 1e-6 && Math.abs(h.y - ey) < 1e-6)) continue;
      // a beam or spray holding on the same spot: keep one record glowing, a new ring now and then
      const held = this.hits.find((h) => h.mode < 2 && h.owner === owner && h.born === born && e.tick - h.last <= 3 && Math.hypot(h.x - ex, h.y - ey) < 0.6);
      if (held && (e.tick - held.tick) * SEC < HOLD_GAP) { held.last = e.tick; held.x = ex; held.y = ey; continue; }
      const amp = Math.min(1.4, 0.45 + Math.sqrt(Math.max(0, amt)) * 0.12);
      this.hits.push({ tick: e.tick, last: e.tick, k, owner, born, x: ex, y: ey, h: 0.95 + hash(e.tick, k, 7) * 0.5, amp: held ? amp * 0.6 : amp, mode: e.src === 1 ? 1 : 0, sign: 1 });
    }
    this.passes(w, tick);
    // what went since the last step: broken (the sim's burst at its middle) or let go
    const now = new Map<number, { seg: Seg; hpK: number }>();
    for (const s of this.segments(w)) now.set(s.k, { seg: s, hpK: holdOf(w, s.owner) });
    for (const [k, p] of this.prev) {
      const still = now.get(k);
      if (still && still.seg.born === p.seg.born) continue;
      if (this.ends.some((e) => e.tick === tick && e.seg.k === k)) continue;
      const mx = (p.seg.ax + p.seg.bx) / 2, my = (p.seg.ay + p.seg.by) / 2;
      const broke = w.events.some((e) => e.kind === 'burst' && e.look === EL.shield && e.ev !== EV.dismiss && Math.abs((e.x ?? 0) - mx) < 1e-6 && Math.abs((e.y ?? 0) - my) < 1e-6);
      this.ends.push({ tick, seg: p.seg, broke, hpK: p.hpK });
    }
    this.prev = now;
    // forget what's long over
    this.hits = this.hits.filter((h) => tick - h.last < 60 * 30);
    this.ends = this.ends.filter((e) => (tick - e.tick) * SEC < LINGER + 0.5);
  }

  /**
   * Allies' spells crossing a barrier this step (a field lets its own team's shots and beams through, the sim's
   * walls.ts): each missile's move since the last step, and each beam or spray from its caster to its end.
   */
  private passes(w: World, tick: number): void {
    const segs = this.segments(w), m = w.missiles, b = w.bodies, s = w.seats;
    if (segs.length) {
      for (let j = 0; j < m.alive.length; j++) {
        const p = this.shots.get(j);
        if (!m.alive[j] || !p || Math.hypot(m.x[j] - p.x, m.y[j] - p.y) > 3) continue;
        this.cross(w, segs, p.x, p.y, m.x[j], m.y[j], m.owner[j], tick, 2);
      }
      for (let i = 0; i < MAX_SEATS; i++) {
        if (!s.active[i] || s.phase[i] !== PHASE.channel) continue;
        const shape = specOf(w, i).shape;
        if (shape === 'beam' || shape === 'spray') this.cross(w, segs, b.x[i], b.y[i], s.chanEndX[i], s.chanEndY[i], i, tick, 3);
      }
    }
    this.shots.clear();
    for (let j = 0; j < m.alive.length; j++) if (m.alive[j]) this.shots.set(j, { x: m.x[j], y: m.y[j] });
  }

  /** A pass record where the path (ax, ay)..(bx, by) of body `src`'s spell crosses a barrier of its own team. */
  private cross(w: World, segs: Seg[], ax: number, ay: number, bx: number, by: number, src: number, tick: number, mode: number): void {
    const team = w.bodies.team, rx = bx - ax, ry = by - ay;
    for (const sg of segs) {
      if (src < 0 || sg.owner < 0 || team[src] !== team[sg.owner]) continue;
      const sx = sg.bx - sg.ax, sy = sg.by - sg.ay, den = rx * sy - ry * sx;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((sg.ax - ax) * sy - (sg.ay - ay) * sx) / den, f = ((sg.ax - ax) * ry - (sg.ay - ay) * rx) / den;
      if (t < 0 || t > 1 || f < 0 || f > 1) continue;
      const x = ax + rx * t, y = ay + ry * t, L = Math.hypot(sx, sy) || 1e-3;
      const sign = rx * (-sy / L) + ry * (sx / L) >= 0 ? 1 : -1;
      // a beam holding: one record glowing, a new wave now and then; a replayed step changes nothing
      const held = this.hits.find((h) => h.mode === mode && h.owner === sg.owner && h.born === sg.born && tick - h.last <= 3 && Math.hypot(h.x - x, h.y - y) < 0.8);
      if (held && (mode === 2 ? held.tick === tick : (tick - held.tick) * SEC < HOLD_GAP)) { held.last = tick; held.x = x; held.y = y; continue; }
      this.hits.push({ tick, last: tick, k: sg.k, owner: sg.owner, born: sg.born, x, y, h: 1.0, amp: mode === 2 ? 1 : held ? 0.5 : 0.8, mode, sign });
    }
  }

  rewind(w: World): void {
    const tick = w.clock[0];
    this.shots.clear();
    for (let j = 0; j < w.missiles.alive.length; j++) if (w.missiles.alive[j]) this.shots.set(j, { x: w.missiles.x[j], y: w.missiles.y[j] });
    this.hits = this.hits.filter((h) => h.tick <= tick);
    for (const h of this.hits) h.last = Math.min(h.last, tick);
    this.ends = this.ends.filter((e) => e.tick <= tick);
    this.prev.clear();
    for (const s of this.segments(w)) this.prev.set(s.k, { seg: s, hpK: holdOf(w, s.owner) });
  }

  reset(): void { this.hits = []; this.ends = []; this.prev.clear(); this.shots.clear(); this.group.visible = false; }

  /** Draw at time t (s, the sim clock). */
  update(w: World, t: number, heightAt: HeightAt, lights: SpellLights | null): void {
    const segs = this.segments(w);
    const P: number[] = [], N: number[] = [], W: number[] = [], UV: number[] = [], C: number[] = [];
    const SP: number[] = [], SW: number[] = [], SUV: number[] = [];
    const groups = new Map<string, number>(), lays = layout([...segs, ...this.ends.map((e) => e.seg)], groups);
    const add = (s: Seg, hpK: number, rise: number, live: number, seam: number, seamLive: number, intro = 0, seamAge = 9) => {
      const dx = s.bx - s.ax, dy = s.by - s.ay, L = Math.hypot(dx, dy) || 1e-3, nx = -dy / L, ny = dx / L, ly = lays.get(s)!, seed = ly.seed;
      // the normal at f: shared with the neighbour at a joint, its own between
      const nAt = (f: number): [number, number] => (f <= 0 ? [ly.nAx, ly.nAy] : f >= 1 ? [ly.nBx, ly.nBy] : [nx, ny]);
      const cols = Math.max(2, Math.ceil(L / 0.25)), rows = 20;   // fine enough that a spell's tent through it has a shape
      if (live > 0 && rise > 0) {
        for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
          const quad = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]];
          for (const [ci, rj] of quad) {
            const f = ci / cols, v = rj / rows, x = s.ax + dx * f, y = s.ay + dy * f, g = heightAt(x, y);
            const n = nAt(f);
            P.push(x, g + v * FIELD_H, y); N.push(n[0], intro, n[1]);
            W.push(hpK, rise, live, ly.gid);
            const toEnd = Math.min(s.endA ? f * L : 99, s.endB ? (1 - f) * L : 99);
            UV.push(ly.u0 + f * L + seed * 10, v, toEnd, seed);
            C.push(s.coat[0], s.coat[1], s.coat[2], s.coat[3]);
          }
        }
      }
      if (seam > 0 && seamLive > 0) {
        const wd = SEAM_GEO, n = Math.max(2, Math.ceil(L / 0.5));
        for (let i = 0; i < n; i++) {
          const f0 = i / n, f1 = (i + 1) / n;
          const c = [[f0, -1], [f1, -1], [f1, 1], [f0, -1], [f1, 1], [f0, 1]];
          for (const [f, side] of c) {
            // mitred at a joint (the shared normal, stretched to keep the band's width), so neighbours meet edge to edge
            const n = nAt(f), m = wd * side / Math.max(0.5, n[0] * nx + n[1] * ny);
            const x = s.ax + dx * f + n[0] * m, y = s.ay + dy * f + n[1] * m;
            SP.push(x, heightAt(x, y) + 0.02, y); SW.push(seam, seamLive, seamAge, 0); SUV.push(ly.u0 + f * L, side, ly.len, seed);
          }
        }
      }
    };
    for (const s of segs) {
      const age = t - s.born * SEC, hpK = holdOf(w, s.owner);
      // it erupts out of the seam, overshoots its height and settles with a wobble
      const up = age - SEAM_IN * 0.6, r = Math.max(0, Math.min(1, up / RISE)), q = r - 1;
      const settle = up > RISE ? 0.05 * Math.sin((up - RISE) * 20) * Math.exp(-(up - RISE) * 5) : 0;
      const seam = Math.min(1, age / SEAM_IN), intro = Math.max(0, Math.min(1, 1 - up / 0.55));
      add(s, hpK, r > 0 ? 1 + 2.7 * q * q * q + 1.7 * q * q + settle : 0, 1, seam, 1, up > 0 ? intro : 0, age);
    }
    // the ends: a let-go wall sinks into its seam; a broken one is shards; the seam lingers after both
    const SH: number[] = [], SB: number[] = [], SA: number[] = [];
    for (const e of this.ends) {
      const age = t - e.tick * SEC;
      if (age < 0) continue;
      const seamLive = Math.max(0, 1 - age / LINGER) * 0.8;
      if (!e.broke) add(e.seg, e.hpK, Math.max(0, 1 - age / SINK), Math.max(0, 1 - age / SINK) ** 0.5, 1, seamLive);
      else {
        // a beat fully cracked and bright before it goes, then shards
        add(e.seg, 0, 1, age < CRACKLE ? 1 : 0, 1, seamLive);
        this.shatter(e, age, heightAt, SH, SB, SA);
        if (lights && age < 0.25) lights.add((e.seg.ax + e.seg.bx) / 2, heightAt(e.seg.ax, e.seg.ay) + 1.2, (e.seg.ay + e.seg.by) / 2, 0xffd890, 2.5 * (1 - age / 0.25), 4);
      }
    }
    // motes of the field's light rising off the seam along its foot, fewer as its hold weakens
    for (const s of segs) {
      const dx = s.bx - s.ax, dy = s.by - s.ay, L = Math.hypot(dx, dy) || 1e-3, nx = -dy / L, ny = dx / L;
      const on = Math.min(1, Math.max(0, (t - s.born * SEC - SEAM_IN) / RISE)), n = Math.round(L * 5 * (0.4 + 0.6 * holdOf(w, s.owner)));
      for (let i = 0; i < n; i++) {
        const r = (c: number) => hash(s.born, s.k * 97 + i, c);
        const ph = (t * (0.35 + r(1) * 0.3) + r(2)) % 1, f = r(3), side = (r(4) - 0.5) * 0.5;
        const x = s.ax + dx * f + nx * side, y = s.ay + dy * f + ny * side, g = heightAt(x, y) + ph * 1.8;
        const a = Math.sin(ph * Math.PI) * 0.9 * on, sz = 0.035 + r(5) * 0.04;
        if (a <= 0.02) continue;
        SH.push(x - (dx / L) * sz, g, y - (dy / L) * sz, x + (dx / L) * sz, g, y + (dy / L) * sz, x, g + sz * 2.2, y);
        SB.push(1, 0, 0, 0, 1, 0, 0, 0, 1); SA.push(a, a, a);
      }
    }
    // the hits drawn now: the newest on walls still standing (or ending)
    const shown = this.hits.filter((h) => groups.has(groupKey(h.owner, h.born)) && t - h.tick * SEC >= 0).sort((a, b) => b.last - a.last);
    let nh = 0;
    for (const h of shown) {
      if (t - h.last * SEC > 1.3 || nh >= MAX_HITS) continue;
      const g = heightAt(h.x, h.y);
      this.U.uHitA.value[nh].set(h.x, g + h.h, h.y, h.tick * SEC);
      this.U.uHitB.value[nh].set(h.amp * h.sign, h.last * SEC, h.mode, groups.get(groupKey(h.owner, h.born))!);
      if (lights && t - h.tick * SEC < 0.2) lights.add(h.x, g + h.h, h.y, 0xffd890, 1.4 * h.amp, 3);
      nh++;
    }
    // scars for the cracks: every hit this wall took, newest first
    let ns = 0;
    for (const h of shown) {
      if (ns >= MAX_SCARS) break;
      if (h.mode >= 2) continue;   // a pass leaves no scar
      this.U.uScar.value[ns++].set(h.x, heightAt(h.x, h.y) + h.h, h.y, groups.get(groupKey(h.owner, h.born))!);
    }
    this.U.uNHits.value = nh; this.U.uNScars.value = ns; this.U.uTime.value = t;
    this.haze.visible = nh > 0 && P.length > 0;   // the distortion pass runs only while something flexes the glass
    this.pane.set('position', P, 3); this.pane.set('aNormal', N, 3); this.pane.set('aWall', W, 4); this.pane.set('aUV', UV, 4); this.pane.set('aCoat', C, 4); this.pane.draw(P.length / 3);
    this.seam.set('position', SP, 3); this.seam.set('aWall', SW, 4); this.seam.set('aUV', SUV, 4); this.seam.draw(SP.length / 3);
    this.shards.set('position', SH, 3); this.shards.set('aBary', SB, 3); this.shards.set('aAlpha', SA, 1); this.shards.draw(SH.length / 3);
    this.group.visible = P.length + SP.length + SH.length > 0;
    if (lights) for (const s of segs) {
      const mx = (s.ax + s.bx) / 2, my = (s.ay + s.by) / 2;
      const age = t - s.born * SEC;   // a flash as it erupts
      lights.add(mx, heightAt(mx, my) + 0.4 + (age < 0.6 ? 0.8 : 0), my, 0xffd38a, 0.5 + 3 * Math.exp(-Math.max(0, age - 0.08) * 6), 2.5 + (age < 0.6 ? 2 : 0));
    }
  }

  /** A broken segment's shards at `age` s: thrown off the face, tumbling, dissolving before they land. */
  private shatter(e: End, age: number, heightAt: HeightAt, P: number[], B: number[], A: number[]): void {
    if (age > SHARD_LIFE) return;
    const s = e.seg, dx = s.bx - s.ax, dy = s.by - s.ay, L = Math.hypot(dx, dy) || 1e-3, nx = -dy / L, ny = dx / L;
    const n = Math.round(L * 14);
    for (let i = 0; i < n; i++) {
      const r = (c: number) => hash(e.tick, s.k * 131 + i, c);
      const f = r(1), v = 0.08 + r(2) * 0.9, side = r(3) < 0.5 ? -1 : 1;
      const x0 = s.ax + dx * f, y0 = s.ay + dy * f, g = heightAt(x0, y0);
      const out = (0.6 + r(4) * 1.6) * side, along = (r(5) - 0.5) * 1.2, up = 0.4 + r(6) * 1.4;
      const cx = x0 + nx * out * age + (dx / L) * along * age, cz = y0 + ny * out * age + (dy / L) * along * age;
      const cy = g + v * (FIELD_H - CREST_DROP) + up * age - 2.6 * age * age;
      const life = SHARD_LIFE * (0.55 + r(7) * 0.45);
      // dissolve as they fall, before the floor
      const a = Math.max(0, 1 - age / life) * Math.min(1, Math.max(0, (cy - g) / 0.5));
      if (a <= 0.01) continue;
      const size = 0.14 + r(8) * 0.3, spin = (r(9) - 0.5) * 14 * age, tilt = r(10) * Math.PI;
      // three corners round the centre, turned in the pane's plane and tumbling about it
      for (let c = 0; c < 3; c++) {
        const th = tilt + spin + c * 2.1 + (r(11 + c) - 0.5) * 0.9, rr = size * (0.6 + r(14 + c) * 0.6);
        const ca = Math.cos(th) * rr, sa = Math.sin(th) * rr, tumble = Math.cos(spin * 0.7);
        P.push(cx + (dx / L) * ca * tumble + nx * ca * (1 - Math.abs(tumble)), cy + sa, cz + (dy / L) * ca * tumble + ny * ca * (1 - Math.abs(tumble)));
        B.push(c === 0 ? 1 : 0, c === 1 ? 1 : 0, c === 2 ? 1 : 0);
        A.push(a);
      }
    }
  }

  dispose(): void {
    for (const c of this.group.children) { const m = c as THREE.Mesh; m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
  }
}
