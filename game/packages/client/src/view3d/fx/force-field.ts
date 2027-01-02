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
import { EL, EV, MAX_SEATS, MAX_WALLS, N_EL, PHASE, STRUCT, WALL, concMax, crackedOf, flameOn, glassFront, glassRunning, isEnemyGlass, siteOf, specOf, type World, inSeat } from '@wizard-sim/sim';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';
import type { CoatHit, CoatLook, CoatSeg } from './coat-kit';
import { COAT_ARCANE } from './coat-arcane';
import { COAT_COLD_ID, newColdCoat } from './coat-cold';
import { newFireCoat } from './coat-fire';
import { COAT_LIFE } from './coat-life';
import { COAT_LIGHTNING } from './coat-lightning';
import { COAT_STEAM } from './coat-steam';
import { COAT_WATER } from './coat-water';
import { premulMaterial } from './particles';
import { FirstUse } from './first-use';
import { FX_U } from './stage';
import { TickList } from './tick-list';

/** The pane's height (u): the stand-in's, a wizard is 2.7. */
/** The pane's geometry height (u); its crest stands CREST_DROP below, with the haze above it. */
export const FIELD_H = 4.9;
const CREST_DROP = 0.45;
const SEC = 1 / 60;
const MAX_HITS = 16, MAX_SCARS = 24;
/** Is the running glass's front between a ravine's two brinks, where no glass stands (sim battery-glass.ts)? */
const overRavine = (w: World, x: number): boolean => { const b = siteOf(w.def).brink; return !!b && x > b[0] && x < b[1]; };
/** The place's long glass (sim battery-glass.ts): culled in stretches this long (u), climbing over this much behind its running front (u), and its light: cooler than the sun, so it reads as the glass's. */
const CHUNK = 6, FRONT = 2.6, GLASS_LIGHT = 0x8fdcff;
/** u: ground lower than this is a gorge the glass spans. */
const GORGE = -4;
/** u: ground that steps up this much from one column to the next is a wall the glass runs into, not a slope it follows. */
const STOREY = 1.5;
/** A wizard's glass follows a stair as a slope: its foot is the ground's mean this far to each side along the wall (u), read every FOOT_STEP. */
const FOOT_REACH = 1, FOOT_STEP = 0.25;
/** u: the most a stair climbs from one such read to the next. */
const STAIR = 0.3;
/** u: over uneven ground the seam is laid in cells this small, so it lies on every step, and only this far to each side: each cell reads the ground. */
const SEAM_CELL = 0.25, SEAM_NEAR = 1.75;
/** An ally's spell through the glass: the tent's radius and depth (u), and pixels of bend a unit of the normal's lean gives. */
const PASS_R = 1.25, PASS_DEPTH = 0.55, PASS_REFRACT = 60;
/** The seam mesh's half-width (u): room for the raise's shockwave to run out over the floor. */
const SEAM_GEO = 2.6;
/** Seconds: the seam drawing, the pane rising after it, a dissolve, the seam's linger, a shard's fall. */
const SEAM_IN = 0.14, RISE = 0.24, SINK = 0.4, LINGER = 1.6, SHARD_LIFE = 1.2, CRACKLE = 0.09;
/** A held beam or spray: one record per spot while it touches, a new ring this often (s). */
const HOLD_GAP = 0.28;
/** Seconds: the level of a coat sinking after a bite, and a spent coat's last film running off the glass. */
const SINK_BITE = 0.45, RUNOFF = 0.75;
/**
 * How far up the glass wall k's coat reaches: its budget (the sim spends STRUCT.coatBite of it a bite), easing down after each
 * bite, and never under a last band, so the bite that spends it has something to run off.
 */
function coatLeft(w: World, k: number): number {
  const wl = w.walls;
  if (wl.type[k] !== WALL.curtain || !(wl.maxHp[k] > 0)) return 1;
  const e = 1 - Math.max(0, Math.min(1, (w.clock[0] - wl.bit[k]) * SEC / SINK_BITE));
  return 0.16 + 0.84 * Math.max(0, Math.min(1, (wl.hp[k] + STRUCT.coatBite * e * e) / wl.maxHp[k]));
}

interface Seg { k: number; owner: number; born: number; ax: number; ay: number; bx: number; by: number; endA: boolean; endB: boolean; coat: Coat;
  /** How far up the glass its coat still reaches, 0..1, at each end (a joint takes the lower of the two), and between them. */
  left: number; leftA: number; leftB: number;
  /** Its length (u), and the pieces of the same cast its two ends meet. */
  len: number; onA?: Joint; onB?: Joint }
/** A point of the seam's band: its share along the wall, its side (-1..1), where it is and the ground there. */
interface SeamPoint { f: number; side: number; x: number; y: number; g: number }
/** How a wizard's glass lies on the ground, read once as it stands still: its columns' feet, the ones with no glass after them (and where), and its seam's triangles. */
interface Lie { at: { f: number; g: number }[]; cuts: Map<number, number>; seam?: SeamPoint[] }
/** The neighbour at a joint, and which of its ends meets this one. */
interface Joint { seg: Seg; end: 'a' | 'b' }
/** A field's coat for the shader: the lead look (COATS: 0 none, 1 Fire, 2 Cold, 3 Water, 4 Lightning, 5 Life, 6 Arcane, 7 Steam), its strength, the lesser look, its strength. */
type Coat = [number, number, number, number];
const NO_COAT: Coat = [0, 0, 0, 0];
/**
 * Wall k's coat, from the runes it was raised with: Fire and Water together are Steam; the look with more runes leads
 * (ties in the order below), stronger with each rune; the next is the lesser coat, as strong as its share of the runes.
 */
function coatOf(w: World, k: number): Coat {
  if (w.walls.type[k] !== WALL.curtain) return NO_COAT;
  const [lead, strength, less, share] = glassCoats(w.walls.els, k * N_EL);
  return [lead, strength, less, share];
}

/** Ordered pairs of coat id and strength, padded to at least two coats. */
export function glassCoats(e: Uint8Array, at: number): number[] {
  const n = (id: number) => e[at + id - 1];
  let fire = n(EL.fire), water = n(EL.water);
  const looks: [number, number][] = [];
  if (fire && water) { looks.push([7, fire + water]); fire = water = 0; }
  for (const [id, r] of [[1, fire], [2, n(EL.cold) + n(EL.ice)], [3, water], [4, n(EL.lightning)], [5, n(EL.life)], [6, n(EL.arcane)]] as [number, number][]) if (r > 0) looks.push([id, r]);

  looks.sort((a, b) => b[1] - a[1]);
  const total = looks.reduce((s, l) => s + l[1], 0), pairs = [0, 0, 0, 0];
  looks.forEach(([id, count], j) => {
    pairs[2 * j] = id;
    pairs[2 * j + 1] = j ? 0.2 + 0.5 * count / total : Math.min(1, 0.55 + 0.15 * count);
  });
  return pairs;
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
 * How firmly a field is held: its caster's concentration (its Concentration) above the reserve, 0..1. A field has no hp of
 * its own; it weakens as that drains and gives way whole at the reserve (the sim's structures.ts).
 */
export const holdOf = (w: World, owner: number): number => {
  if (owner === -1 && w.battery) return w.battery.wellT[2] > 0 ? 1 : 0.24 + 0.16 * Math.sin(w.clock[0] * 0.23) + 0.08 * Math.cos(w.clock[0] * 0.51);
  if (owner < 0 || owner >= MAX_SEATS) return 1;
  const max = concMax(w, owner);
  if (max <= STRUCT.reserve) return 1;
  return Math.max(0, Math.min(1, (w.seats.conc[owner] - STRUCT.reserve) / (max - STRUCT.reserve)));
};

/** What segment k looks to have left: how firmly it is held, or less where blows have cracked it (the flame room's panes). */
const soundOf = (w: World, s: { k: number; owner: number }): number => Math.min(holdOf(w, s.owner), flameOn(w) ? 1 - crackedOf(w, s.k) : 1);

/** How strained a field looks, 0..1: nothing while its caster has over 45% of their headroom, full at the reserve. */
const strainOf = (w: World, owner: number): number =>
  owner < 0 || owner >= MAX_SEATS ? 0 : Math.min(1, Math.max(0, (0.45 - holdOf(w, owner)) / 0.35));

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
attribute float aStrain; // 0..1: how near its caster is to losing the field (strainOf)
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
varying float vStrain;
attribute float aLeft;   // how far up the glass the coat still reaches (coatLeft)
varying float vLeft;
attribute vec4 aCoat;   // the coat: lead look, its strength, lesser look, its strength (COATS)
varying vec4 vCoat;
void main() {
  vec3 p, n0, n;
  bent(p, n0, n);
  vWorld = p; vWall = aWall; vUV = aUV; vIntro = aNormal.y; vCoat = aCoat; vStrain = aStrain; vLeft = aLeft;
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
 * coated field always still reads as Shield's. Fire's and Cold's hold meshes and state, so each ForceFields makes its
 * own (a second one, the help preview's, would take them from the game's); the others are only GLSL and shared. Fire's
 * segment uniforms (coat-fire.ts SEG_U) are still one set: that holds only because each field updates them just before
 * it renders.
 * why: code/2026-12-06-coated-fields
 */
// The module-wide set serves the guards' and wards' glass, which take only the GLSL and the uniforms; a ForceFields
// builds its own (makeLooks) because Fire's and Cold's hold meshes and state. This set's Fire and Cold are never
// drawn or updated, so the glass no longer shows the game field's frost hits.
const makeLooks = (): CoatLook[] => [newFireCoat(), newColdCoat(), COAT_WATER, COAT_LIGHTNING, COAT_LIFE, COAT_ARCANE, COAT_STEAM];
export const LOOKS: CoatLook[] = makeLooks();
// Only the coats in `ids` are compiled in: all seven in one shader took the browser well over a minute to compile.
// why: code/2026-12-10-pane-shader-per-coats
const coatsGlsl = (looks: CoatLook[], ids: number[]) => { const LOOKS_ON = looks.filter((l) => ids.includes(l.id)); return LOOKS_ON.map((l) => l.glsl).join('\n') + /* glsl */ `
vec4 coatOf(float id, float k, float u, float y, float dC, float dFoot, float dEdge, float s) {
  if (id < 0.5 || k <= 0.0) return vec4(0.0);
  ${LOOKS_ON.map((l) => `if (abs(id - ${l.id}.0) < 0.5) return ${l.fn}(k, u, y, dC, dFoot, dEdge, s);`).join('\n  ')}
  return vec4(0.0);
}
float coatDimOf(float id, float k, float u, float y, float dC, float dFoot, float dEdge, float s) {
  if (id < 0.5 || k <= 0.0) return 0.0;
  ${LOOKS_ON.filter((l) => l.dim).map((l) => `if (abs(id - ${l.id}.0) < 0.5) return ${l.dim}(k, u, y, dC, dFoot, dEdge, s);`).join('\n  ')}
  return 0.0;
}`; };

export const glassLayers = (ids: number[], looks: CoatLook[] = LOOKS) => /* glsl */ `
uniform float uTime;
uniform vec4 uHitA[${MAX_HITS}];
uniform vec4 uHitB[${MAX_HITS}];
uniform float uNHits;
uniform vec4 uScar[${MAX_SCARS}];   // x, y, z, wall slot
uniform float uNScars;
varying vec3 vWorld;
varying vec4 vWall;
varying vec4 vUV;
varying float vIntro;
varying vec3 vN, vN0;
varying vec4 vCoat;
${NOISE}
// How much of a coat's colour the glass itself takes here, 0..1: a pane whose coat has sunk is bare above its level.
float gCoated = 1.0;
// A polished bevel shared by bare and heated glass. Distances are in world units
// along the cast, so the reflection and the inner lip continue across joins.
vec4 polishedPane(float u, float y, float dC, float edge, float seed, float fire, float power, float flare) {
  float t = uTime;
  float d = min(min(-dC, edge), y);
  float px = clamp(fwidth(d), 0.025, 0.22);
  float inside = smoothstep(-0.5 * px, 0.5 * px, d);
  float depth = max(d, 0.0);
  float rim = exp(-depth * 2.8);
  float foot = exp(-y * 1.6);
  float light = sin(u * 1.36 + seed - t * 1.5 + 0.6 * sin(u * 2.2 + t));
  float catchLight = pow(0.5 + 0.5 * light, 6.0);
  // Broad sky reflection with a sharp leading edge, fading before the foot.
  float sweep = sin(u * 0.68 + y * 0.53 + seed - t * 0.32);
  float sky = smoothstep(0.28, 0.36, sweep) * (1.0 - smoothstep(0.36, 0.95, sweep));
  sky *= smoothstep(0.2, 4.4, y) * (0.5 + 0.5 * sin(0.72 * u - t * 0.23));
  vec3 tint = mix(vec3(0.036, 0.14, 0.26), vec3(0.26, 0.026, 0.004), fire);
  vec3 glow = mix(vec3(1.0, 0.59, 0.105), vec3(1.0, 0.26, 0.009), fire);
  vec3 pearl = mix(vec3(1.0, 0.97, 0.74), vec3(1.0, 0.74, 0.24), fire);
  // Light transmitted through the body and reflected by the cut edge.
  // Fire calls this function for its own layer, including as a lesser coat.
  if (fire < 0.5) {
    vec3 tint0 = tint, glow0 = glow, pearl0 = pearl;
    float id = floor(vCoat.x + 0.5);
    if (id == ${COAT_COLD_ID}.0) {
      tint = vec3(0.05, 0.14, 0.28); glow = vec3(0.33, 0.75, 1.0);
    } else if (id == ${COAT_WATER.id}.0) {
      tint = vec3(0.0, 0.09, 0.16); glow = vec3(0.03, 0.62, 0.73);
    } else if (id == ${COAT_LIGHTNING.id}.0) {
      tint = vec3(0.055, 0.02, 0.17); glow = vec3(0.46, 0.25, 1.0);
    } else if (id == ${COAT_LIFE.id}.0) {
      tint = vec3(0.015, 0.15, 0.09); glow = vec3(0.44, 0.89, 0.18);
    } else if (id == ${COAT_ARCANE.id}.0) {
      tint = vec3(0.18, 0.012, 0.16); glow = vec3(0.96, 0.14, 0.55);
    } else if (id == ${COAT_STEAM.id}.0) {
      tint = vec3(0.14, 0.10, 0.13); glow = vec3(0.94, 0.64, 0.48);
    }
    if (id > 1.5) pearl = mix(glow, vec3(1.0), 0.68);
    tint = mix(tint0, tint, gCoated); glow = mix(glow0, glow, gCoated); pearl = mix(pearl0, pearl, gCoated);
  }
  float heat = 0.0;
  if (fire > 0.5) {
    // Bend ascending currents around one another. Only their folds catch light.
    vec2 q = vec2(u * 0.67 + seed, y * 0.9 - t * 0.86);
    float flow = vnoise(q + 0.65 * sin(q.yx + t * 0.46));
    float fold = vnoise(q * vec2(2.4, 1.4) + 2.6 * flow + vec2(0.0, -t * 0.58));
    heat = (0.12 + power * 0.24 + 0.72 * smoothstep(0.34, 0.94, fold) + 0.48 * exp(-abs(fold - 0.67) * 19.0)) *
           (0.12 + foot * 1.6 + rim * 0.74 + 0.18 * flow) + flare;
  }
  float a = 0.31 + fire * 0.24 + rim * 0.38 + foot * 0.12;
  vec3 col = tint * a + mix(vec3(0.58, 0.85, 1.0), pearl, fire) * sky * 0.32;
  col += glow * (heat + foot * 0.42 + rim * (0.26 + catchLight * 0.33));
  // Recessed shadow, narrow return of light and a white travelling highlight.
  float lip = exp(-abs(depth - 0.18) / max(0.025, px * 0.45));
  float shade = exp(-abs(depth - 0.105) / 0.054);
  col *= 1.0 - 0.62 * shade;
  col += pearl * lip * (0.25 + catchLight * 0.65);
  float core = exp(-abs(d) / max(0.04, px * 0.56));
  float bloom = exp(-abs(d) * 5.8) * (1.0 - smoothstep(0.24, 0.4, dC));
  col = col * inside + glow * bloom * (0.56 + 0.42 * catchLight + 0.24 * fire);
  col += pearl * core * (1.35 + catchLight);
  return vec4(col, min(1.0, inside * (a + shade * 0.3) + core * 0.8));
}
// Shift samples along the sight line as a layer lifts off the glass.
vec2 coatParallax() {
  vec3 ray = normalize(cameraPosition - vWorld);
  vec3 tangent = normalize(vec3(-vN0.z, 0.0, vN0.x));
  return vec2(dot(ray, tangent), ray.y) / max(0.55, abs(dot(ray, vN0)));
}
${coatsGlsl(looks, ids)}`;

const paneFrag = (looks: CoatLook[], ids: number[]) => /* glsl */ `
${glassLayers(ids, looks)}
varying float vStrain, vLeft;
// a sharp glint off the glass for normal n (either face), from a light high behind the camera's left
float glintOf(vec3 n, vec3 view) {
  vec3 L = normalize(vec3(-0.4, 0.8, 0.45));
  return pow(max(abs(dot(reflect(-view, n), L)), 0.0), 40.0);
}
void main() {
  float hp = vWall.x, live = vWall.z, v = vUV.y, u = vUV.x;
  vec3 gold = vec3(1.0, 0.7, 0.16), white = vec3(1.0, 0.95, 0.82);
  float H = ${FIELD_H.toFixed(2)};
  float y = v * H;
  // baseAt already waves the mesh. Keep the optical edge a fixed distance
  // below its boundary so the outer glow has room to fade.
  float dC = y - (H - ${CREST_DROP.toFixed(2)});   // above the crest > 0
  float above = max(0.0, dC), dEdge = vUV.z;
  float clear = dC > 0.0 ? 0.0 : 1.0;   // the glass body stops at the crest
  float sd = vUV.w * 7.0;
  // The lead owns the bevel. Keep the lesser element translucent, even when
  // its standalone material (e.g. hot glass) would replace the entire pane.
  // A coat partly spent has sunk down the glass: a wavy level with rills still running down to it from above.
  float film = 1.0, lip = 0.0;
  if (vLeft < 0.995 && max(vCoat.x, vCoat.z) > 0.5) {
    float line = vLeft * H + ((vnoise(vec2(u * 1.7, sd)) - 0.5) * 0.5 + (vnoise(vec2(u * 5.0 + 3.0, sd)) - 0.5) * 0.3) * min(1.0, vLeft * 3.0);
    float over = y - line;
    film = 1.0 - smoothstep(-0.09, 0.09, over);
    float rill = smoothstep(0.66, 0.84, vnoise(vec2(u * 6.5, sd + 9.0))) * (1.0 - smoothstep(0.0, 1.5, over));
    film = max(film, rill * smoothstep(0.35, 0.6, vnoise(vec2(u * 6.5, y * 2.2 + uTime * 3.2))) * 0.8);
    lip = exp(-abs(over) / 0.07) * smoothstep(0.0, 0.12, vLeft);
  }
  gCoated = film;
  float dimG = coatDimOf(vCoat.x, vCoat.y, u, y, dC, y, dEdge, sd) * film;
  vec4 glass = vec4(0.0);
  if (dimG < 1.0) glass = polishedPane(u, y, dC, dEdge, sd, 0.0, 0.0, 0.0) * (1.0 - dimG);
  vec4 lead = coatOf(vCoat.x, vCoat.y, u, y, dC, y, dEdge, sd);
  // Film stops inside the bevel. Steam has its own soft silhouette and
  // Fire draws its own rim. Neither should be clipped to the inner face.
  float face = 1.0 - smoothstep(-0.16, -0.015, dC);
  if (vCoat.x > 1.5 && vCoat.x < 6.5) lead *= face;
  vec3 wet = lead.rgb * lip * face;
  // what is left lies thicker the less there is, so it shows against the bare glass over it
  lead *= film * mix(1.0, clamp(0.88 / max(lead.a, 0.05), 1.0, 2.6), min(1.0, 1.6 * (1.0 - vLeft)) * step(0.5, vCoat.x));
  glass = lead + glass * (1.0 - min(1.0, lead.a));
  vec4 second = coatOf(vCoat.z, vCoat.w, u, y, dC, y, dEdge, sd + 3.0);
  if (vCoat.z > 1.5 && vCoat.z < 6.5) second *= face;
  second *= min(1.0, vCoat.w * 1.65) * film;
  glass = second + glass * (1.0 - min(1.0, second.a));
  vec3 col = glass.rgb;
  col += wet * 1.4 + white * 0.3 * lip * face;
  float a = min(1.0, glass.a + 0.55 * lip * face);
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
  // its caster's Concentration running out: the glass thins away from the rim in, and its edges break into thin
  // stuttering dashes, so you see it before it gives way
  if (vStrain > 0.0) {
    float toEdge = min(abs(dC), dEdge);
    float along = abs(dC) < dEdge ? u : y + sd * 7.0;
    float dash = smoothstep(0.38, 0.46, vnoise(vec2(along * 1.8 - uTime * 0.7, sd * 9.0 + floor(uTime * 9.0) * 0.37)));
    float blink = mix(1.0, 0.35 + 0.65 * step(0.3, vnoise(vec2(uTime * 13.0, sd * 5.0))), vStrain);
    float rim = 1.0 - smoothstep(0.12, 0.5, toEdge);
    float keep = mix(1.0, mix(0.45, 0.15 + dash * 0.55, rim), vStrain) * blink;
    col *= keep; a *= keep;
    float thread = exp(-toEdge / 0.07) * dash * blink * vStrain * (1.0 - step(0.1, dC));
    col += vec3(1.0, 0.55, 0.06) * thread * 1.3; a = min(1.0, a + thread * 0.95);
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
  if (vBary.x < -1.0) {   // a bolt (crackle): y runs -1..1 across it, a white core in a soft cold glow
    float c = 1.0 - abs(vBary.y), glow = c * c * c, core = smoothstep(0.74, 0.9, c);
    gl_FragColor = vec4((vec3(0.35, 0.8, 1.0) * glow * 0.8 + vec3(1.0) * core) * vAlpha, (glow * 0.3 + core * 0.7) * vAlpha);
    return;
  }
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
    let attr = name === 'index' ? this.geometry.index : this.geometry.getAttribute(name) as THREE.BufferAttribute | undefined;
    if (!attr || n > cap) {
      const c = Math.max(64, 1 << Math.ceil(Math.log2(Math.max(1, n))));
      attr = new THREE.BufferAttribute(name === 'index' ? new Uint32Array(c) : new Float32Array(c * size), size);
      attr.setUsage(THREE.DynamicDrawUsage);
      if (name === 'index') this.geometry.setIndex(attr);
      else this.geometry.setAttribute(name, attr);
      this.caps.set(name, c);
    }
    attr.array.set(data);
    attr.needsUpdate = true;
  }
  draw(n: number): void { this.geometry.setDrawRange(0, n); }
}

export class ForceFields {
  readonly group = new THREE.Group();
  /** The glass's refraction where hits and allies' spells flex it: the host adds it to the stage's distortion scene (FxStage.distort). */
  readonly haze = new THREE.Group();
  /** The coats' own hazes (CoatLook.haze): the host adds it to the distortion scene too. */
  readonly coatHaze = new THREE.Group();
  /** This field's coats (makeLooks). */
  private readonly looks = makeLooks();
  private readonly U = {
    uTime: { value: 0 }, uNHits: { value: 0 }, uNScars: { value: 0 },
    uHitA: { value: Array.from({ length: MAX_HITS }, () => new THREE.Vector4()) },
    uHitB: { value: Array.from({ length: MAX_HITS }, () => new THREE.Vector4()) },
    uScar: { value: Array.from({ length: MAX_SCARS }, () => new THREE.Vector4()) },
    ...Object.assign({}, ...this.looks.map((l) => l.uniforms ?? {})),
  };
  private readonly pane = new Dyn();
  private paneMesh: THREE.Mesh | null = null;
  /**
   * The pane's material for each set of coats one segment wears (key: their ids, sorted), each on a mesh that is never
   * drawn. The loading screen compiles the bare glass, each coat alone follows in play, and a pair once it is worn.
   * why: code/2026-12-23-shields-ready-soon-after-load
   */
  private paneMats = new Map<string, THREE.Mesh>();
  /** Those meshes, in no scene: a frame shouldn't walk them. */
  private readonly kept = new THREE.Group();
  /** Compiles the coats without holding up a frame (Spells3D sets it going). */
  readonly firstUse = new FirstUse();
  /** The material for a segment's coats, the lead's first: the lead's alone, or the bare glass, while its program is on its way. */
  private paneFor(ids: number[]): THREE.ShaderMaterial {
    const mesh = this.paneMat(ids);
    return !ids.length || this.firstUse.ready(mesh) ? (mesh.material as THREE.ShaderMaterial) : this.paneFor(ids.slice(0, ids.length - 1));
  }
  private paneMat(ids: number[]): THREE.Mesh {
    const on = [...ids].sort((a, b) => a - b), key = on.map((id) => id + (this.looks.find((l) => l.id === id)?.variant?.() ?? '')).join(',');
    let m = this.paneMats.get(key);
    if (!m) {
      m = new THREE.Mesh(this.pane.geometry, premulMaterial(new THREE.ShaderMaterial({ uniforms: this.U as Record<string, THREE.IUniform>, vertexShader: PANE_VERT, fragmentShader: paneFrag(this.looks, on), side: THREE.DoubleSide })));
      this.kept.add(m); this.paneMats.set(key, m);
      if (on.length) this.firstUse.later(m);
    }
    return m;
  }
  private readonly seam = new Dyn();
  private readonly shards = new Dyn();
  private hits: Hit[] = [];
  /** Where each missile was after the last step, to find the ones that crossed a barrier since. */
  private shots = new Map<number, { x: number; y: number }>();
  private ends: End[] = [];
  /** Coats spent, with their segment as it was the step before (runOff). */
  private spent = new TickList<{ tick: number; seg: Seg }>((r) => r, () => RUNOFF + 0.5);
  /** What stood after the last step: slot -> its segment and hp, to know what went and how. */
  private prev = new Map<number, { seg: Seg; hpK: number }>();

  constructor() {
    const mk = (vert: string, frag: string, u: object) => premulMaterial(new THREE.ShaderMaterial({ uniforms: u as Record<string, THREE.IUniform>, vertexShader: vert, fragmentShader: frag, side: THREE.DoubleSide }));
    const seamM = mk(SEAM_VERT, SEAM_FRAG, { uTime: this.U.uTime });
    seamM.polygonOffset = true; seamM.polygonOffsetFactor = -2; seamM.polygonOffsetUnits = -2;
    const meshes: [Dyn, THREE.ShaderMaterial, string, number][] = [
      [this.seam, seamM, 'field.seam', 1],
      [this.pane, this.paneFor([]), 'field.pane', 3],
      [this.shards, mk(SHARD_VERT, SHARD_FRAG, {}), 'field.shards', 4],
    ];
    for (const l of this.looks) this.paneMat([l.id]);
    this.kept.name = 'field.pane.kept';
    for (const [d, m, name, order] of meshes) {
      d.set('position', [], 3); d.draw(0);   // (three's program depends on whether there are positions)
      const mesh = new THREE.Mesh(d.geometry, m);
      mesh.name = name; mesh.frustumCulled = false; mesh.renderOrder = order;   // ?fxoff= (view3d/fx-off.ts)
      if (d === this.pane) this.paneMesh = mesh;
      this.group.add(mesh);
    }
    for (const l of this.looks) if (l.group) this.group.add(l.group);
    for (const l of this.looks) if (l.haze) this.coatHaze.add(l.haze);
    this.group.name = 'force-field';
    // the refraction: the same glass, drawn into the stage's distortion pass while something flexes it
    const bendM = new THREE.ShaderMaterial({ uniforms: { ...this.U, ...FX_U }, vertexShader: BEND_VERT, fragmentShader: BEND_FRAG, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    const bendMesh = new THREE.Mesh(this.pane.geometry, bendM);
    bendMesh.name = 'field.refract'; bendMesh.frustumCulled = false;
    this.haze.add(bendMesh); this.haze.visible = false;
  }

  /** Does this module draw wall k (so the stand-ins don't)? A goblin's glass is view3d/enemy-magic.ts's. */
  static draws(w: World, k: number): boolean { const ty = w.walls.type[k]; return (ty === WALL.barrier && !isEnemyGlass(w, k)) || (ty === WALL.curtain && w.walls.owner[k] >= 0); }

  private segments(w: World): Seg[] {
    const wl = w.walls, out: Seg[] = [];
    for (let k = 0; k < MAX_WALLS; k++) {
      if (!ForceFields.draws(w, k)) continue;
      out.push({ k, owner: wl.owner[k], born: wl.born[k], ax: wl.x1[k], ay: wl.y1[k], bx: wl.x2[k], by: wl.y2[k], endA: true, endB: true, coat: coatOf(w, k), left: coatLeft(w, k), leftA: 1, leftB: 1, len: Math.hypot(wl.x2[k] - wl.x1[k], wl.y2[k] - wl.y1[k]) || 1e-3 });
    }
    // a chain's inner joins aren't edges: an end shared with another segment of the same cast
    for (const s of out) for (const o of out) {
      if (o === s || o.born !== s.born || o.owner !== s.owner) continue;
      const meets = (x: number, y: number): Joint | undefined => near(x, y, o.ax, o.ay) ? { seg: o, end: 'a' } : near(x, y, o.bx, o.by) ? { seg: o, end: 'b' } : undefined;
      s.onA ??= meets(s.ax, s.ay); s.onB ??= meets(s.bx, s.by);
    }
    for (const s of out) { s.endA = !s.onA; s.endB = !s.onB; }
    this.join(out);
    return out;
  }

  /** Meets each segment's coat level with its neighbour's at their joint, so the film has no step in it. */
  private join(segs: Seg[]): void {
    for (const s of segs) {
      s.leftA = s.leftB = s.left;
      if (!s.coat[0]) continue;
      for (const o of segs) {
        if (o === s || o.born !== s.born || o.owner !== s.owner) continue;
        const to = o.coat[0] ? o.left : 0;
        if (near(s.ax, s.ay, o.ax, o.ay) || near(s.ax, s.ay, o.bx, o.by)) s.leftA = Math.min(s.leftA, to);
        if (near(s.bx, s.by, o.ax, o.ay) || near(s.bx, s.by, o.bx, o.by)) s.leftB = Math.min(s.leftB, to);
      }
    }
  }

  /** At time t, puts a just-spent coat back on its plain glass, sinking to the foot. */
  private runOff(segs: Seg[], t: number): void {
    let any = false;
    for (const s of segs) {
      if (s.coat[0]) continue;
      const r = this.spent.items.find((q) => q.seg.k === s.k && q.seg.born === s.born), age = r ? t - r.tick * SEC : -1;
      if (!r || age < 0 || age >= RUNOFF) continue;
      s.coat = r.seg.coat; s.left = r.seg.left * (1 - age / RUNOFF) ** 1.5; any = true;
    }
    if (any) this.join(segs);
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
    for (const s of this.segments(w)) now.set(s.k, { seg: s, hpK: soundOf(w, s) });
    for (const [k, p] of this.prev) {
      const still = now.get(k);
      if (still && still.seg.born === p.seg.born) {
        if (p.seg.coat[0] && !still.seg.coat[0] && !this.spent.some((r) => r.tick === tick && r.seg.k === k)) this.spent.push({ tick, seg: p.seg });
        continue;
      }
      if (this.ends.some((e) => e.tick === tick && e.seg.k === k)) continue;
      const mx = (p.seg.ax + p.seg.bx) / 2, my = (p.seg.ay + p.seg.by) / 2;
      const broke = w.events.some((e) => e.kind === 'burst' && e.ev === EV.wallBreak && e.look === EL.shield && Math.abs((e.x ?? 0) - mx) < 1e-6 && Math.abs((e.y ?? 0) - my) < 1e-6);
      this.ends.push({ tick, seg: p.seg, broke, hpK: p.hpK });
    }
    this.prev = now;
    // forget what's long over
    this.hits = this.hits.filter((h) => tick - h.last < 60 * 30);
    this.ends = this.ends.filter((e) => (tick - e.tick) * SEC < LINGER + 0.5);
    if (this.spent.length) this.spent.prune(tick);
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
        if (!inSeat(w, i) || s.phase[i] !== PHASE.channel) continue;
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
    this.spent.rewind(tick);
    this.prev.clear();
    for (const s of this.segments(w)) this.prev.set(s.k, { seg: s, hpK: soundOf(w, s) });
  }

  hide(): void { this.group.visible = this.haze.visible = this.coatHaze.visible = false; }

  reset(): void { this.foot.clear(); this.lies.clear(); this.hits = []; this.ends = []; this.spent.reset(); this.prev.clear(); this.shots.clear(); this.hide(); for (const l of this.looks) l.reset?.(); }

  private readonly frustum = new THREE.Frustum();
  private readonly clip = new THREE.Matrix4();
  private readonly bounds = new THREE.Box3();

  /**
   * The stretch of a wall of the place that the camera can see, as shares of its length, or null for none of it: the
   * academy's glass is up to 140 u long and stands when the camera is rooms away. Its sim and hit history stay whole.
   */
  private inView(s: Seg, cam: THREE.PerspectiveCamera, heightAt: HeightAt): [number, number] | null {
    const n = Math.max(1, Math.ceil(Math.hypot(s.bx - s.ax, s.by - s.ay) / CHUNK));
    let from = n, to = -1;
    this.frustum.setFromProjectionMatrix(this.clip.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (let i = 0; i < n; i++) if (this.chunkInView(s, i / n, (i + 1) / n, heightAt)) { from = Math.min(from, i); to = i; }
    return to < 0 ? null : [from / n, (to + 1) / n];
  }
  private chunkInView(s: Seg, f0: number, f1: number, heightAt: HeightAt): boolean {
    const at = (f: number): [number, number] => [s.ax + (s.bx - s.ax) * f, s.ay + (s.by - s.ay) * f];
    const [x0, y0] = at(f0), [x1, y1] = at(f1), ground = heightAt((x0 + x1) / 2, (y0 + y1) / 2);
    this.bounds.min.set(Math.min(x0, x1), ground, Math.min(y0, y1));
    this.bounds.max.set(Math.max(x0, x1), ground + FIELD_H, Math.max(y0, y1));
    this.bounds.expandByScalar(8); // include the seam, light spill, ground variation and camera shake
    return this.frustum.intersectsBox(this.bounds);
  }

  /** The foot of the running glass: the ground, but level with the banks over a gorge. */
  private readonly foot = new Map<number, number>();
  private footAt(s: Seg, x: number, heightAt: HeightAt): number {
    const g = heightAt(x, s.ay);
    if (s.owner >= 0 || g > GORGE) return g;
    const key = Math.round(x);
    let v = this.foot.get(key);
    if (v === undefined) {
      const bank = (dir: number) => { for (let d = 1; d < 40; d++) { const h = heightAt(key + dir * d, s.ay); if (h > GORGE) return h; } return g; };
      v = Math.min(bank(1), bank(-1)); this.foot.set(key, v);
    }
    return v;
  }

  /** The ground under a wall at share f of its length; for the place's glass its foot, level over a gorge. */
  private groundAt(s: Seg, f: number, heightAt: HeightAt): number {
    const x = s.ax + (s.bx - s.ax) * f;
    return s.owner < 0 ? this.footAt(s, x, heightAt) : heightAt(x, s.ay + (s.by - s.ay) * f);
  }

  /**
   * The foot of a wizard's glass at share f: a smooth line along the wall and its neighbours, sunk by the steps' own
   * roughness so no tread shows a gap under it. It stops at a ledge, where the glass is cut. On level ground it is the ground.
   * why: code/2026-12-24-smooth-lines-over-the-ground
   */
  private slopeAt(s: Seg, f: number, g: number, heightAt: HeightAt): number {
    const n = Math.round(FOOT_REACH / FOOT_STEP);
    let sum = g, all = 1, rough = 0;
    for (const dir of [-1, 1]) {
      let on = s, way = dir, at = f * s.len, was = g, free = false;
      for (let k = 1; k <= n; k++) {
        at += way * FOOT_STEP;
        while (!free && (at < 0 || at > on.len)) {   // on along the chain, into the next piece from whichever end meets this one
          const past: number = at < 0 ? -at : at - on.len, end: 'a' | 'b' = at < 0 ? 'a' : 'b', next: Joint | undefined = end === 'a' ? on.onA : on.onB;
          if (next) { on = next.seg; way = next.end === 'a' ? 1 : -1; at = next.end === 'a' ? past : on.len - past; } else free = true;
        }
        const h = heightAt(on.ax + ((on.bx - on.ax) * at) / on.len, on.ay + ((on.by - on.ay) * at) / on.len);
        if (Math.abs(h - was) > (free ? STAIR : STOREY)) break;   // past a free end the stair goes on under the line, but a rail or a kerb isn't the glass's ground
        const wt = 0.5 + 0.5 * Math.cos((Math.PI * k) / (n + 1));
        sum += h * wt; all += wt; rough += Math.abs(h - was) * wt; was = h;
      }
    }
    return sum / all - rough / all;
  }

  /** Where between two columns (shares f0..f1 of a wall, ground g0 and g1) the ground steps up: the ledge's face. */
  private stepAt(s: Seg, f0: number, g0: number, f1: number, g1: number, heightAt: HeightAt): [number, number] {
    for (let k = 0; k < 6; k++) {
      const f = (f0 + f1) / 2, g = this.groundAt(s, f, heightAt);
      if (Math.abs(g - g0) < Math.abs(g - g1)) f0 = f; else f1 = f;
    }
    return [f0, f1];
  }

  /** The standing glass's lies, by piece and the joints' lean; one not drawn in a frame is dropped. */
  private lies = new Map<string, Lie>();

  /** The columns of glass on wall s between shares f0 and f1. It runs into the face of a ledge, and starts again on top of it; a wizard's follows a stair as a slope. */
  private columns(s: Seg, f0: number, f1: number, cols: number, heightAt: HeightAt): Lie {
    const at: Lie['at'] = [], cuts: Lie['cuts'] = new Map(), foot = (f: number, g: number): number => s.owner < 0 ? g : this.slopeAt(s, f, g, heightAt);
    let raw = NaN;
    for (let i = 0; i <= cols; i++) {
      const f = f0 + (f1 - f0) * i / cols, g = this.groundAt(s, f, heightAt), was = at[at.length - 1];
      if (was && Math.abs(g - raw) > STOREY) {
        const [a, b] = this.stepAt(s, was.f, raw, f, g, heightAt);
        at.push({ f: a, g: foot(a, raw) }); cuts.set(at.length - 1, a); at.push({ f: b, g: foot(b, g) });
      }
      at.push({ f, g: foot(f, g) }); raw = g;
    }
    return { at, cuts };
  }

  /** The corners of the seam's triangles from share f0 to f1 of a wall L u long: one quad a stretch on level ground (and under the place's glass); over steps, cells small enough to lie on each. */
  private seamOf(f0: number, f1: number, L: number, fine: boolean, at: (f: number, side: number) => SeamPoint): SeamPoint[] {
    const n = Math.max(2, Math.ceil(L * (f1 - f0) / 0.5)), out: SeamPoint[] = [];
    const quads = (rows: SeamPoint[][]) => {
      for (let a = 1; a < rows.length; a++) for (let b = 1; b < rows[a].length; b++) {
        const p = rows[a - 1][b - 1], q = rows[a][b - 1], r = rows[a][b], o = rows[a - 1][b];
        if (fine && Math.max(p.g, q.g, r.g, o.g) - Math.min(p.g, q.g, r.g, o.g) > STOREY) continue;   // the band ends at a ledge, not down its face
        out.push(p, q, r, p, r, o);
      }
    };
    const row = (f: number, cells: number, half = 1): SeamPoint[] => Array.from({ length: cells + 1 }, (_, b) => at(f, half * ((2 * b) / cells - 1)));
    const across = fine ? 4 : 1;
    let last = row(f0, across);
    for (let i = 1; i <= n; i++) {
      const g0 = f0 + (f1 - f0) * (i - 1) / n, g1 = f0 + (f1 - f0) * i / n, next = row(g1, across), g = last[0].g;
      if (!fine || [...last, ...next].every((c) => Math.abs(c.g - g) < 0.02)) quads([[last[0], last[across]], [next[0], next[across]]]);
      else {
        const along = Math.ceil(((g1 - g0) * L) / SEAM_CELL), cells = Math.ceil((2 * SEAM_NEAR) / SEAM_CELL);
        quads(Array.from({ length: along + 1 }, (_, a) => row(g0 + (g1 - g0) * a / along, cells, SEAM_NEAR / SEAM_GEO)));
      }
      last = next;
    }
    return out;
  }

  /** Draw at time t (s, the sim clock). */
  update(w: World, t: number, heightAt: HeightAt, lights: SpellLights | null, cam?: THREE.PerspectiveCamera): void {
    const segs = this.segments(w);
    const seen = new Map<Seg, readonly [number, number]>();   // a wall of the place is drawn only where the camera is
    if (cam) for (let i = segs.length - 1; i >= 0; i--) {
      if (segs[i].owner >= 0) continue;
      const part = this.inView(segs[i], cam, heightAt);
      if (part) seen.set(segs[i], part); else segs.splice(i, 1);
    }
    const front = glassRunning(w) ? glassFront(w) : undefined;   // where the battery's returning glass has got to while it runs
    if (lights) this.frontLight(w, heightAt, lights);
    if (!segs.length && !this.ends.length) { this.lies.clear(); this.hide(); return; }
    if (this.spent.length) this.runOff(segs, t);
    this.coatHaze.visible = true;
    // the pane's triangles, by the coats on them: each set draws with its own material
    const byCoats = new Map<string, { ids: number[]; indices: number[] }>();
    const P: number[] = [], N: number[] = [], W: number[] = [], UV: number[] = [], C: number[] = [], ST: number[] = [], LF: number[] = [];
    const SP: number[] = [], SW: number[] = [], SUV: number[] = [];
    const groups = new Map<string, number>(), lays = layout([...segs, ...this.ends.map((e) => e.seg)], groups);
    const stood = new Map<string, Lie>();
    const add = (s: Seg, hpK: number, rise: number, live: number, seam: number, seamLive: number, intro = 0, seamAge = 9) => {
      const dx = s.bx - s.ax, dy = s.by - s.ay, L = Math.hypot(dx, dy) || 1e-3, nx = -dy / L, ny = dx / L, ly = lays.get(s)!, seed = ly.seed;
      // the normal at f: shared with the neighbour at a joint, its own between
      const nAt = (f: number): [number, number] => (f <= 0 ? [ly.nAx, ly.nAy] : f >= 1 ? [ly.nBx, ly.nBy] : [nx, ny]);
      const [f0, f1] = seen.get(s) ?? [0, 1], L1 = L * (f1 - f0);
      const cols = Math.max(2, Math.ceil(L1 / 0.25)), rows = 20;   // fine enough that a spell's tent through it has a shape
      const torn = s.owner < 0 && front !== undefined;
      const lie = (n: number): Lie => {
        if (s.owner < 0) return this.columns(s, f0, f1, n, heightAt);
        const key = [s.k, s.born, s.ax, s.ay, ly.nAx, ly.nAy, ly.nBx, ly.nBy].join();
        const l = stood.get(key) ?? this.lies.get(key) ?? this.columns(s, f0, f1, n, heightAt);
        stood.set(key, l);
        return l;
      };
      if (live > 0 && rise > 0) {
        const ids = [[s.coat[0], s.coat[1]], [s.coat[2], s.coat[3]]].filter(([id, k]) => id && k > 0).map(([id]) => id), key = ids.join();
        let into = byCoats.get(key);
        if (!into) byCoats.set(key, (into = { ids, indices: [] }));
        const { indices } = into;
        const { at, cuts } = lie(cols);
        // Adjacent quads share vertices. A whole vertical column shares one ground sample.
        for (let i = 0; i < at.length; i++) {
          const { f, g } = at[i], x = s.ax + dx * f, y = s.ay + dy * f, n = nAt(f);
          // the running glass climbs out of its seam behind the front, flaring as it does, in tongues that flicker
          const behind = torn ? x - front! : 99, beat = Math.floor(t * 14);
          const up = behind < FRONT ? rise * Math.min(1, (behind / FRONT) * (0.75 + 0.5 * hash(Math.floor(x * 1.6), beat, 3)) + 0.12) : rise;
          const flare = Math.max(intro, behind < FRONT * 2 ? 1 - behind / (FRONT * 2) : 0);
          let toEnd = Math.min(s.endA ? f * L : 99, s.endB ? (1 - f) * L : 99);
          for (const c of cuts.values()) toEnd = Math.min(toEnd, Math.abs(f - c) * L);
          for (let j = 0; j <= rows; j++) {
            const v = j / rows;
            if (i < at.length - 1 && !cuts.has(i) && j < rows) {
              const a = P.length / 3, b = a + rows + 1;
              indices.push(a, b, b + 1, a, b + 1, a + 1);
            }
            P.push(x, g + v * FIELD_H, y); N.push(n[0], flare, n[1]);
            W.push(hpK, up, live, ly.gid);
            UV.push(ly.u0 + f * L + seed * 10, v, toEnd, seed);
            C.push(s.coat[0], s.coat[1], s.coat[2], s.coat[3]);
            ST.push(strainOf(w, s.owner)); LF.push(s.leftA + (s.leftB - s.leftA) * f);
          }
        }
      }
      if (seam > 0 && seamLive > 0) {
        const [f0s, f1s] = seen.get(s) ?? [0, 1];
        // a point of the band: mitred at a joint (the shared normal, stretched to keep the band's width), so neighbours meet edge to edge
        const point = (f: number, side: number): SeamPoint => {
          const n = nAt(f), m = SEAM_GEO * side / Math.max(0.5, n[0] * nx + n[1] * ny), x = s.ax + dx * f + n[0] * m, y = s.ay + dy * f + n[1] * m;
          return { f, side, x, y, g: heightAt(x, y) };
        };
        const put = ({ f, side, x, y, g }: SeamPoint) => {
          const over = s.owner < 0 && g <= GORGE; // over a gorge there is no ground for the seam to burn into: it thins
          const lit = seamLive * (over ? 0.3 : 1) * (s.owner < 0 && front !== undefined ? Math.min(1, Math.max(0, (x - front) / 3)) : 1);
          SP.push(x, (s.owner < 0 ? Math.max(g, this.footAt(s, x, heightAt)) : g) + 0.02, y); SW.push(seam, lit, seamAge, 0); SUV.push(ly.u0 + f * L, side, ly.len, seed);
        };
        if (s.owner < 0) this.seamOf(f0s, f1s, L, false, point).forEach(put);
        else (lie(cols).seam ??= this.seamOf(f0s, f1s, L, true, point)).forEach(put);
      }
    };
    // the segments wearing each coat (a lead and a lesser coat each), for the coats' own layers off the glass
    const worn = new Map<number, CoatSeg[]>();
    const wear = (s: Seg, rise: number, live: number, age: number, hold: number, broke: number) => {
      if (!s.coat[0]) return;
      const dx = s.bx - s.ax, dy = s.by - s.ay, L = Math.hypot(dx, dy) || 1e-3, ly = lays.get(s)!;
      for (const [id, k] of [[s.coat[0], s.coat[1]], [s.coat[2], s.coat[3]]]) {
        if (!id || k <= 0) continue;
        if (!worn.has(id)) worn.set(id, []);
        worn.get(id)!.push({ key: groupKey(s.owner, s.born), ax: s.ax, ay: s.ay, bx: s.bx, by: s.by, nx: -dy / L, ny: dx / L, len: L, k, rise: Math.min(rise, s.left < 1 ? s.left : rise), live: live * Math.min(1, s.left * 5), age, hold, broke, seed: ly.seed, u0: ly.u0 });
      }
    };
    for (const s of segs) {
      const age = t - s.born * SEC, hpK = soundOf(w, s);
      // it erupts out of the seam, overshoots its height and settles with a wobble
      const up = age - SEAM_IN * 0.6, r = Math.max(0, Math.min(1, up / RISE)), q = r - 1;
      const settle = up > RISE ? 0.05 * Math.sin((up - RISE) * 20) * Math.exp(-(up - RISE) * 5) : 0;
      const seam = Math.min(1, age / SEAM_IN), intro = Math.max(0, Math.min(1, 1 - up / 0.55));
      const rise = r > 0 ? 1 + 2.7 * q * q * q + 1.7 * q * q + settle : 0;
      add(s, hpK, rise, 1, seam, 1, up > 0 ? intro : 0, age);
      wear(s, rise, 1, age, hpK, -1);
    }
    // the ends: a let-go wall sinks into its seam; a broken one is shards; the seam lingers after both
    const SH: number[] = [], SB: number[] = [], SA: number[] = [];
    for (const e of this.ends) {
      const age = t - e.tick * SEC;
      if (age < 0) continue;
      const seamLive = Math.max(0, 1 - age / LINGER) * 0.8;
      const born = t - e.seg.born * SEC;
      if (!e.broke) {
        add(e.seg, e.hpK, Math.max(0, 1 - age / SINK), Math.max(0, 1 - age / SINK) ** 0.5, 1, seamLive);
        wear(e.seg, Math.max(0, 1 - age / SINK), Math.max(0, 1 - age / SINK) ** 0.5, born, e.hpK, -1);
      } else {
        wear(e.seg, 1, age < CRACKLE ? 1 : 0, born, 0, age);
        // a beat fully cracked and bright before it goes, then shards
        add(e.seg, 0, 1, age < CRACKLE ? 1 : 0, 1, seamLive);
        this.shatter(e, age, heightAt, SH, SB, SA);
        if (lights && age < 0.25) lights.add((e.seg.ax + e.seg.bx) / 2, heightAt(e.seg.ax, e.seg.ay) + 1.2, (e.seg.ay + e.seg.by) / 2, 0xffd890, 2.5 * (1 - age / 0.25), 4);
      }
    }
    this.lies = stood;
    // motes of the field's light rising off the seam along its foot, fewer as its hold weakens
    for (const s of segs) {
      const dx = s.bx - s.ax, dy = s.by - s.ay, L = Math.hypot(dx, dy) || 1e-3, nx = -dy / L, ny = dx / L;
      const on = Math.min(1, Math.max(0, (t - s.born * SEC - SEAM_IN) / RISE)), [p0, p1] = seen.get(s) ?? [0, 1], n = Math.round(L * (p1 - p0) * 5 * (0.4 + 0.6 * holdOf(w, s.owner)));
      for (let i = 0; i < n; i++) {
        const r = (c: number) => hash(s.born, s.k * 97 + i, c);
        const ph = (t * (0.35 + r(1) * 0.3) + r(2)) % 1, f = p0 + (p1 - p0) * r(3), side = (r(4) - 0.5) * 0.5;
        const x = s.ax + dx * f + nx * side, y = s.ay + dy * f + ny * side, g = this.footAt(s, x, heightAt) + ph * 1.8;
        const a = Math.sin(ph * Math.PI) * 0.9 * on, sz = 0.035 + r(5) * 0.04;
        if (a <= 0.02) continue;
        SH.push(x - (dx / L) * sz, g, y - (dy / L) * sz, x + (dx / L) * sz, g, y + (dy / L) * sz, x, g + sz * 2.2, y);
        SB.push(1, 0, 0, 0, 1, 0, 0, 0, 1); SA.push(a, a, a);
      }
    }
    if (front !== undefined && !overRavine(w, front)) this.crackle(segs.find((s) => s.owner < 0), front, t, heightAt, SH, SB, SA);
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
    this.pane.set('position', P, 3); this.pane.set('aNormal', N, 3); this.pane.set('aWall', W, 4); this.pane.set('aUV', UV, 4); this.pane.set('aCoat', C, 4); this.pane.set('aStrain', ST, 1); this.pane.set('aLeft', LF, 1);
    const indices: number[] = [], mats: THREE.ShaderMaterial[] = [];
    this.pane.geometry.clearGroups();
    for (const g of byCoats.values()) { this.pane.geometry.addGroup(indices.length, g.indices.length, mats.length); mats.push(this.paneFor(g.ids)); for (const i of g.indices) indices.push(i); }
    this.pane.set('index', indices, 1); this.pane.draw(indices.length);
    if (this.paneMesh) this.paneMesh.material = mats;
    this.seam.set('position', SP, 3); this.seam.set('aWall', SW, 4); this.seam.set('aUV', SUV, 4); this.seam.draw(SP.length / 3);
    this.shards.set('position', SH, 3); this.shards.set('aBary', SB, 3); this.shards.set('aAlpha', SA, 1); this.shards.draw(SH.length / 3);
    // the coats' layers off the glass: every hit and pass on the fields they're worn on
    const coatHits: CoatHit[] = shown.map((h) => ({ key: groupKey(h.owner, h.born), x: h.x, y: h.y, h: h.h, age: t - h.tick * SEC, held: t - h.last * SEC, mode: h.mode, sign: h.sign, amp: h.amp }));
    for (const l of this.looks) l.update?.(worn.get(l.id) ?? [], coatHits, t, heightAt, lights);
    this.group.visible = P.length + SP.length + SH.length > 0 || worn.size > 0;
    if (lights) for (const s of segs) {
      if (s.owner < 0 && front !== undefined) continue;   // its light is the front's (frontLight)
      const [p0, p1] = seen.get(s) ?? [0, 1], mid = (p0 + p1) / 2, mx = s.ax + (s.bx - s.ax) * mid, my = s.ay + (s.by - s.ay) * mid;
      const age = t - s.born * SEC;   // a flash as it erupts
      lights.add(mx, heightAt(mx, my) + 0.4 + (age < 0.6 ? 0.8 : 0), my, 0xffd38a, 0.5 + 3 * Math.exp(-Math.max(0, age - 0.08) * 6), 2.5 + (age < 0.6 ? 2 : 0));
    }
  }

  /**
   * The running glass's front: bolts crackling up its climbing edge and forking out ahead of it, struck anew many times a
   * second, and slivers of light thrown off it.
   */
  private crackle(s: Seg | undefined, front: number, t: number, heightAt: HeightAt, P: number[], B: number[], A: number[]): void {
    if (!s) return;
    const top = FIELD_H - CREST_DROP, tri = (a: number, ...p: number[]) => { P.push(...p); B.push(0, 0, 0, 0, 0, 0, 0, 0, 0); A.push(a, a, a); };
    /** A jagged line through `pts` ([x, height, z]), `wide` u across, thinning to its end. */
    const bolt = (pts: [number, number, number][], wide: number, a: number) => {
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0, z0] = pts[i - 1], [x1, y1, z1] = pts[i], L = Math.hypot(x1 - x0, y1 - y0) || 1e-3;
        const w0 = wide * (1 - 0.7 * (i - 1) / pts.length), w1 = wide * (1 - 0.7 * i / pts.length), nx = -(y1 - y0) / L / 2, ny = (x1 - x0) / L / 2;
        P.push(x0 - nx * w0, y0 - ny * w0, z0, x0 + nx * w0, y0 + ny * w0, z0, x1 + nx * w1, y1 + ny * w1, z1, x0 - nx * w0, y0 - ny * w0, z0, x1 + nx * w1, y1 + ny * w1, z1, x1 - nx * w1, y1 - ny * w1, z1);
        for (const c of [-1, 1, 1, -1, 1, -1]) { B.push(-5, c, 0); A.push(a); }
      }
    };
    const foot = this.footAt(s, front, heightAt);
    for (let b = 0; b < 9; b++) {
      const beat = Math.floor(t * (11 + b * 1.7)), r = (c: number) => hash(beat, b, c), pts: [number, number, number][] = [];
      if (r(0) < 0.2) continue;
      const up = b < 4, n = up ? 9 : 6, from = r(1) * 0.75, len = 1.6 + r(2) * 2.6, rise = (r(3) - 0.35) * 2.2;
      for (let i = 0; i <= n; i++) {
        const k = i / n, jag = i && i < n ? 1 : 0;
        if (up) pts.push([front + k * FRONT + (r(10 + i) - 0.6) * 0.8 * jag, foot + k * top + (r(30 + i) - 0.5) * 0.4 * jag, s.ay + 0.06]);
        else pts.push([front + from * FRONT - k * len, foot + Math.max(0.05, from * top + rise * k + (r(10 + i) - 0.5) * 0.9 * jag), s.ay + (r(30 + i) - 0.3) * 1.2 * k]);
      }
      bolt(pts, up ? 0.95 : 0.7, 0.75 + 0.25 * r(4));
    }
    for (let i = 0; i < 40; i++) {
      const life = 0.22 + hash(i, 0, 21) * 0.4, turn = Math.floor(t / life + hash(i, 0, 22)), age = (t / life + hash(i, 0, 22)) % 1;
      const r = (c: number) => hash(turn, i, c), at = r(1), vx = -(2 + r(2) * 5), vy = 1 + r(4) * 2.4 - 4 * age, L = Math.hypot(vx, vy);
      const x = front + at * FRONT + vx * age * life * 1.6, y = foot + at * top + (1 + r(4) * 2.4) * age - 2 * age * age, z = s.ay + (r(3) - 0.4) * (0.3 + age * 2);
      const long = 0.16 + r(5) * 0.3, thin = 0.05 + r(6) * 0.04, ux = vx / L, uy = vy / L;
      tri((1 - age) * 0.95, x - ux * long, y - uy * long, z, x - uy * thin, y + ux * thin, z, x + uy * thin, y - ux * thin, z);
    }
  }

  /**
   * The running glass's light: hot at the front's foot, and a wide pool that sweeps the ground well south of the wall, so
   * it passes over a party standing where the wall itself is out of view (the battery's well is 23 u from it).
   */
  private frontLight(w: World, heightAt: HeightAt, lights: SpellLights): void {
    const x = glassFront(w);
    if (x === undefined || !glassRunning(w) || overRavine(w, x)) return;
    const y = siteOf(w.def).wallY, h = heightAt(x + 1, y + 6), flick = 0.88 + 0.12 * Math.sin(w.clock[0] * 0.9) * Math.cos(w.clock[0] * 0.37);
    lights.still(x + 0.6, h + 1.6, y + 0.8, GLASS_LIGHT, 90 * flick, 12);
    lights.still(x + 1.5, h + 7, y + 19, GLASS_LIGHT, 900 * flick, 22);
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
    for (const c of this.group.children) if (c instanceof THREE.Mesh) { c.geometry.dispose(); if (c !== this.paneMesh) (c.material as THREE.Material).dispose(); }
    for (const l of this.looks) l.dispose?.();
    for (const m of this.paneMats.values()) (m.material as THREE.Material).dispose();
    for (const c of this.haze.children) ((c as THREE.Mesh).material as THREE.Material).dispose();   // its geometry is the pane's
  }
}
