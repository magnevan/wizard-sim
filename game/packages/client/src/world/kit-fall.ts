/**
 * A waterfall for the kit renderer (kit-render.ts): the compiler's `fall.curtain`, wherever water meets lower water
 * across an edge. Built to size from the lip's line and the two water heights, all in code like the water it joins
 * (kit-water.ts), in the chosen look (concept A, docs/reference/waterfall/falls-a-ribbon.jpg), with the
 * shader-art-coding skill's noise and optics (bundled in kit-water-lib.glsl):
 * - the curtain: one ribbon that leaves the upper water level, bends over the lip on a quarter round and drops to the
 *   lower water. Everything on it rides the water in free fall, so the streaks start short at the lip and stretch as
 *   it speeds up; its body is coloured by how thick it is (Beer-Lambert: thin and bright at its ragged, see-through
 *   sides, deep turquoise in the middle), fluted into ropes the light runs down (a bump from the streak field), with a
 *   white crest breaking into drips, a Fresnel sheen, whiter as it falls, and foam climbing a little way up its foot;
 * - the foot: lumpy white puffs that swell and bob where it lands, shaded bluish underneath, and drops hopping out;
 * - the mist: soft spray rising and drifting off the foot, fading as it goes;
 * - the wash: soft foam on the lower water round the foot, riding the water's waves, solid at the curtain and
 *   breaking up outward, with rings rolling away.
 * A river's fall (generated land) is rougher: its lip juts out unevenly past the straight edge it was dealt, its water
 * slides down at a slant that changes along it, and rocks stand in it that the water parts round (`fallStones`).
 * Any width, any height, any line (straight, cornered or curved): nothing here is fitted to one place.
 */
import * as THREE from 'three';
import { U_PER_M, WATER, WATER_GLSL, WATER_LOOK } from './kit-water';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { cullOnceDrawn } from './seen-once';
import type { Scree } from './kit-ground';

/**
 * How a fall is shaped (u): how far it springs out from the lip, how far the wash reaches, how fast it leaves the lip
 * (u a second) and the speed the streaks are laid out at; `gravity`: the share of real gravity it falls with (stylised:
 * slower, so the streaks stay readable); `bump`: how strongly the ropes catch the light; `mist`: how dense the spray is;
 * `back`: how far back over the upper water it fades in; `inset`: how far its sides keep in from the lip's ends.
 */
export const FALL = { spring: 0.9, back: 1.6, wash: 5, lip: 1.0, speed: 6, gravity: 0.35, bump: 1.4, mist: 1, inset: 0.3 };

/** How fast the upper water runs toward a lip (u a second): kit-water.ts's stream (0.06 tiles of 8 u a second). */
const STREAM_SPEED = 0.06 * 8;

/** A fall as the ear needs it: its lip's line in scene u, and how far its water drops (u). */
export interface FallLine { pts: number[][]; drop: number }
let standing: FallLine[] = [];
/** Says which falls the scene just built has, for `fallNear`. */
export const setFalls = (falls: FallLine[]): void => { standing = falls; };
/** The nearest spot of a fall's lip to scene point (x, z), which fall it is and how far that one drops; null in a scene without any. */
export function fallNear(x: number, z: number): { x: number; z: number; which: number; drop: number } | null {
  let best: { x: number; z: number; which: number; drop: number } | null = null, least = Infinity;
  standing.forEach(({ pts, drop }, which) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], ex = pts[i + 1][0] - ax, ez = pts[i + 1][1] - az, along = ex * ex + ez * ez;
      const t = along ? Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / along)) : 0, nx = ax + ex * t, nz = az + ez * t, d = Math.hypot(nx - x, nz - z);
      if (d < least) { least = d; best = { x: nx, z: nz, which, drop }; }
    }
  });
  return best;
}

/** A small seeded generator (mulberry32), so a fall's puffs are the same every build. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** The library's `hash12` of a cell (kit-water-lib.glsl), 0 to 1. */
export function hash12(x: number, y: number): number {
  const pcg = (v: number): number => {
    const st = (Math.imul(v, 747796405) + 2891336453) >>> 0, w = Math.imul(((st >>> ((st >>> 28) + 4)) ^ st) >>> 0, 277803737) >>> 0;
    return ((w >>> 22) ^ w) >>> 0;
  };
  return (pcg((x + pcg(y >>> 0)) >>> 0) >>> 8) / 16777216;
}

/** The table's side, cells: a power of two, since the shader wraps round it. */
const CELLS = 256;
let table: THREE.DataTexture | null = null;
/** The four corners of each cell of the library's value noise (rgba: here, one on in x, in y, in both), for `fNoise`. */
function noiseTable(): THREE.DataTexture {
  if (table) return table;
  const h = new Uint8Array(CELLS * CELLS), px = new Uint8Array(CELLS * CELLS * 4), M = CELLS - 1;
  for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) h[y * CELLS + x] = Math.round(hash12(x, y) * 255);
  for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) {
    const n = ((y + 1) & M) * CELLS, m = y * CELLS, e = (x + 1) & M;
    px.set([h[m + x], h[m + e], h[n + x], h[n + e]], (m + x) * 4);
  }
  table = new THREE.DataTexture(px, CELLS, CELLS); table.needsUpdate = true;
  return table;
}
/** The library's `valueNoise` in the plane, out of the table: one read in place of four hashes. why: code/2026-12-31-falls-read-their-noise */
const NOISE_GLSL = /* glsl */ `
uniform sampler2D fNoiseT;
float fNoise(vec2 p) {
  vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec4 h = texelFetch(fNoiseT, ivec2(i) & ${CELLS - 1}, 0);
  return mix(mix(h.x, h.y, u.x), mix(h.z, h.w, u.x), u.y);
}`;

/** Bound an instanced mesh by the box round everywhere its shader moves its copies, and leave it out of views that don't see it. */
function boundBy(im: THREE.InstancedMesh, box: THREE.Box3): void {
  im.boundingBox = box; im.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  cullOnceDrawn(im);
}

/** The lip's points with, at each, the way out over the lower water (unit, mitred at corners) and the distance along. */
function lipFrame(pts: number[][]) {
  const n = pts.length, segN: number[][] = [];
  for (let i = 0; i + 1 < n; i++) {
    const dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], L = Math.hypot(dx, dy) || 1;
    segN.push([-dy / L, dx / L]);          // the compiler's edges keep the lower side here
  }
  let s = 0;
  return pts.map(([x, y], i) => {
    if (i > 0) s += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]);
    const a = segN[Math.max(0, i - 1)], b = segN[Math.min(segN.length - 1, i)];
    let nx = a[0] + b[0], ny = a[1] + b[1]; const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
    const k = 1 / Math.max(0.5, nx * a[0] + ny * a[1]);      // the mitre: keep the curtain's distance from both faces
    return { x, y, nx: nx * k, ny: ny * k, s };
  });
}

/** Finer points along the lip, so the ragged sides and the streaks have vertices to bend on (about every 0.5 u). */
function refine(pts: number[][]): number[][] {
  const out: number[][] = [pts[0]];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], k = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 0.5));
    for (let j = 1; j <= k; j++) out.push([ax + ((bx - ax) * j) / k, ay + ((by - ay) * j) / k]);
  }
  return out;
}

/** Smooth noise from 0 to 1 along a line. */
const along = (x: number): number => {
  const h = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); }, i = Math.floor(x), f = x - i, w = f * f * (3 - 2 * f);
  return h(i) * (1 - w) + h(i + 1) * w;
};
type Lip = ReturnType<typeof lipFrame>[number] & { /** u from the dealt edge out to where the water starts to fall */ jut: number; /** u from there out to its foot */ reach: number };
/**
 * The lip a fall is drawn with. `river`: the edge's square corners are rounded off, and it juts out over the lower water,
 * never back (the upper water ends at the dealt edge), more and less along it, least at its two ends, where the banks are.
 */
function lipOf(pts: number[][], drop: number, river: boolean): Lip[] {
  const fr = lipFrame(refine(pts)), len = fr[fr.length - 1].s, R = Math.min(FALL.spring, drop * 0.45);
  if (!river) return fr.map((f) => ({ ...f, jut: 0, reach: R }));
  const seed = pts[0][0] * 0.37 + pts[0][1] * 0.91, WIDE = 5;   // (points to either side that round a corner off: 2.5 u)
  return fr.map((f, i) => {
    const k = Math.min(WIDE, i, fr.length - 1 - i), by = fr.slice(i - k, i + k + 1), mean = (of: (q: typeof f) => number) => by.reduce((a, q) => a + of(q), 0) / by.length;
    const nx = mean((q) => q.nx / Math.hypot(q.nx, q.ny)), ny = mean((q) => q.ny / Math.hypot(q.nx, q.ny)), L = Math.hypot(nx, ny) || 1, end = Math.min(1, Math.min(f.s, len - f.s) / 3), in3 = end * end * (3 - 2 * end);
    return {
      ...f, x: mean((q) => q.x), y: mean((q) => q.y), nx: nx / L, ny: ny / L,
      jut: 0.2 + in3 * (0.55 + 1.9 * along(seed + f.s * 0.24) + 0.5 * along(seed * 2 + f.s * 0.8)),
      reach: (0.8 + 0.3 * drop) * (0.6 + 0.8 * in3 * along(seed * 3 + f.s * 0.33)),
    };
  });
}
/** Where rocks stand in a river's fall: on its lip (`s` along it), as wide as `r` u. */
const sills = (fr: readonly Lip[]): { s: number; r: number }[] => {
  const len = fr[fr.length - 1].s, seed = fr[0].x * 0.53 + fr[0].y * 0.29, out: { s: number; r: number }[] = [];
  for (let s = 1.6 + 2 * along(seed), n = 0; s < len - 1.4; n++) { const r = 0.65 + 0.55 * along(seed + n * 7.3); out.push({ s, r }); s += 2.6 + 4.6 * along(seed + n * 3.7 + 20); }
  return out;
};
/** The rocks of a river's fall: some on its lip that the water parts round, a loose heap at each end, and round ones in the foam at its foot. `pts` in u, `top` and `low` in m. */
export function fallStones(pts: number[][], top: number, low: number): Scree[] {
  const drop = (top - low) * U_PER_M;
  if (pts.length < 2 || drop < 0.5) return [];
  const fr = lipOf(pts, drop, true), len = fr[fr.length - 1].s, near = (s: number) => fr.reduce((a, q) => (Math.abs(q.s - s) < Math.abs(a.s - s) ? q : a), fr[0]), out: Scree[] = [];
  const put = (s: number, off: number, up: number, r: number, seed: number, aside = 0) => { const f = near(s); out.push({ x: f.x + f.nx * off + f.ny * aside, y: f.y + f.ny * off - f.nx * aside, h: low + up / U_PER_M, r, seed, wet: low }); };
  for (const { s, r } of sills(fr)) { const f = near(s); put(s, f.jut - 0.2 - 0.45 * r, drop - 0.3 * r, r, along(s * 3.1 + f.x)); }
  // where the bank is cut through at its two ends, a loose heap at the foot and one rock sunk in the brink. Never a pile up a high fall's whole side
  const up = Math.min(drop, 1.6), big = 0.95;
  for (const e of [-1, 1]) {
    for (let n = 0; n < 5; n++) { const a = along(n * 2.7 + e * 3 + fr[0].x), b = along(n * 7.1 + e * 5 + fr[0].y), high = n < 2, r = big * (high ? 0.7 + 0.3 * a : 0.5 + 0.5 * a); put(e < 0 ? 0 : len, high ? 0.3 + 0.4 * b : 1 + 1.3 * b, high ? 0.5 * up - 0.3 * r : -0.2 * r, r, a, e * (high ? 0.1 + 0.9 * n : (n - 3) * 1.3 + 0.8 * b)); }
    const a = along(fr[0].x + e * 9); put(e < 0 ? 0 : len, -0.2, drop - 0.55 * big, big * (0.75 + 0.25 * a), a, e * 0.7);
  }
  for (let s = 0.4, n = 0; s < len; n++) {
    const f = near(s), a = along(n * 4.7 + f.x), r = 0.28 + 0.75 * a * a;
    put(s, f.jut + f.reach + 0.3 + 2.6 * along(n * 2.9 + f.y), -0.25 * r, r, a); s += 0.9 + 2.2 * along(n * 6.1 + f.y);
  }
  return out;
}

// the bump of a height field by screen derivatives (three's perturbNormalArb, which is only built with a bump map)
const BUMP = /* glsl */ `
  vec3 fBump(vec3 surfPos, vec3 surfNorm, vec2 dHdxy, float faceDir) {
    vec3 sx = dFdx(surfPos), sy = dFdy(surfPos);
    vec3 r1 = cross(sy, surfNorm), r2 = cross(surfNorm, sx);
    float det = dot(sx, r1) * faceDir;
    vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
    return normalize(abs(det) * surfNorm - grad);
  }`;

/**
 * The fall over the lip `pts` (world u: x, and the map's y as z; the lower water on the right going along), from the
 * upper water at `top` to the lower at `bottom` (world y). `time` is the renderer's clock (seconds).
 * `river`: it leaves the level water of kit-river.ts, not kit-water.ts's waves.
 */
export function fallMesh(pts: number[][], top: number, bottom: number, time: { value: number }, river = false): THREE.Group {
  const g = new THREE.Group();
  const drop = top - bottom;
  if (pts.length < 2 || drop <= 0.05) return g;
  const fr = lipOf(pts, drop, river), len = fr[fr.length - 1].s, mean = (of: (f: Lip) => number) => fr.reduce((a, f) => a + of(f), 0) / fr.length;
  // how far out from the edge the curtain is at its foot (the puffs, wash and mist gather there), and its usual run out from the brink
  const foot = (f: Lip) => f.jut + f.reach, R = mean((f) => f.reach), jut = mean((f) => f.jut), parts = river ? sills(fr) : [];
  const col = (c: number) => new THREE.Color(c);
  const colours = {
    fShallow: { value: col(WATER.shallow) }, fDeep: { value: col(WATER.deep) }, fLine: { value: col(WATER.lines) },
    fFoam: { value: col(WATER.foam) }, fSky: { value: col(WATER.sky) },
  };
  const fl = (v: number) => v.toFixed(3);

  // ---- the curtain: a profile (out from the lip, height) swept along the lip; uv = (u along the lip, u down the profile) ----
  // the flat run back over the upper water (where it fades in, riding that water's waves), then one free-fall arc: it
  // leaves the lip level and curves out and down as a parabola (out = R * sqrt(fallen / drop)), with no kink anywhere;
  // its points are close at the top, where it bends most
  const lift = 0.03, H = drop + 0.15, N = Math.max(14, Math.ceil(Math.sqrt(H) * 6));
  // (past the edge, `jut`, and then down its arc: as shares of both, since they change along the lip)
  const back = river ? Math.max(FALL.back, Math.min(4, len * 0.22)) : FALL.back;   // (a river's glides into its own water over a longer way, a small pool's over less of it)
  const prof: number[][] = [[-back, 0, top + lift], [-back * 0.5, 0, top + lift], [0, 0, top + lift]];
  if (river) prof.push([0.5, 0, top + lift], [1, 0, top + lift]);
  const brinkK = prof.length - 1, outAt = (p: number[], j: number, reach: number) => (p[0] < 0 ? p[0] : p[0] * j) + p[1] * reach;
  for (let k = 1; k <= N; k++) prof.push([1, k / N, top + lift - H * (k / N) ** 2]);
  const pv: number[] = [0];
  for (let k = 1; k < prof.length; k++) pv.push(pv[k - 1] + Math.hypot(outAt(prof[k], jut, R) - outAt(prof[k - 1], jut, R), prof[k][2] - prof[k - 1][2]));
  // the profile's length, where the lip is along it (the flat run's end) and where the bend is over (it has fallen
  // about as far as the old quarter round's radius: there it is falling more than moving out)
  const bendK = Math.min(N, Math.max(1, Math.ceil(N * Math.sqrt(Math.min(0.9, drop * 0.3) / H))));
  const total = pv[pv.length - 1], lipAt = pv[2], brink = pv[brinkK], crest = pv[brinkK + bendK];
  const pos: number[] = [], uv: number[] = [], out: number[] = [], part: number[] = [], idx: number[] = [];
  for (const f of fr) {
    const L = Math.hypot(f.nx, f.ny) || 1;
    const by = parts.reduce((a, p) => Math.max(a, 1 - Math.abs(p.s - f.s) / (p.r * 1.7)), 0);   // 1 behind a rock on the lip, 0 clear of it
    prof.forEach((q, k) => { const o = outAt(q, f.jut, f.reach); pos.push(f.x + f.nx * o, q[2], f.y + f.ny * o); uv.push(f.s, pv[k]); out.push(f.nx / L, f.ny / L); part.push(by); });
  }
  const P = prof.length;
  for (let i = 0; i + 1 < fr.length; i++) for (let k = 0; k + 1 < P; k++) {
    const a = i * P + k, b = a + P;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aOut', new THREE.Float32BufferAttribute(out, 2)); geo.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  geo.setIndex(idx); geo.computeVertexNormals();
  // see-through only at its ragged sides; drawn after the water (renderOrder), so those sides blend over it
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0, side: THREE.DoubleSide, transparent: true });
  const grav = 9.81 * U_PER_M * FALL.gravity;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, colours, {
      fTime: time, fDim: { value: new THREE.Vector4(len, total, crest, FALL.speed) }, fLip: { value: lipAt }, fBrink: { value: brink }, fRiver: { value: river ? 1 : 0 },
      fExt: { value: new THREE.Vector3(...WATER_LOOK.extinction) }, fNoiseT: { value: noiseTable() },
    });
    const decl = `
uniform float fTime, fLip, fBrink, fRiver;
uniform vec4 fDim;
uniform vec3 fShallow, fDeep, fLine, fFoam, fSky, fExt;
varying vec2 vF;
varying float vPart;`;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>${decl}\nattribute vec2 aOut;\nattribute float aPart;\n${WATER_GLSL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vF = uv; vPart = aPart;
        // over the upper water it rides that water's waves exactly (kit-water's stream: flowing out over the lip at
        // its speed, calm at its banks), letting go of them as it bends over the lip
        vec3 cw = (modelMatrix * vec4(transformed, 1.0)).xyz;
        float wt0 = fTime * ${fl(WATER_LOOK.timeScale)};
        vec2 xm = cw.xz * ${fl(1 / U_PER_M)} - aOut * ${fl(STREAM_SPEED / U_PER_M)} * wt0;
        float wave = wWaves(xm, wt0, aOut, 0.0001, 0.0).x * ${fl(U_PER_M)} * smoothstep(0.0, 1.6, min(uv.x, fDim.x - uv.x));
        // at the lip it never sinks into a trough (the cliff face's top edge would show above it), and over the bend it
        // lets go of the waves altogether
        wave = mix(wave, max(wave, 0.0), smoothstep(fLip * 0.4, fLip, uv.y)) * (1.0 - smoothstep(fLip, fDim.z, uv.y));
        transformed.y += wave * (1.0 - fRiver);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${decl}${WATER_GLSL}${NOISE_GLSL}${BUMP}`)
      .replace('#include <map_fragment>', `
        float t = fTime, x = vF.x, y = vF.y, len = fDim.x, tot = fDim.y, crest = fDim.z, vRef = fDim.w, v0 = ${fl(FALL.lip)};
        // the water comes to the lip at about the stream's own pace and falls from there: what rides on it is laid out
        // by the time it takes to get there, so it is slow and glassy over the lip and stretches as it speeds up
        float fallen = max(y - fBrink, 0.0);
        float vel = sqrt(v0 * v0 + 2.0 * ${fl(grav)} * fallen);
        float tau = min(y, fBrink) / v0 + (vel - v0) / ${fl(grav)};
        float fy = vRef * (tau - t);                                 // u in the water's own frame (at the streaks' speed)
        float down = clamp(max(y - crest, 0.0) / max(tot - crest, 0.1), 0.0, 1.0); // 0 at the crest, 1 at the foot
        float glass = 1.0 - smoothstep(fBrink, crest + 1.4, y);      // 1 on the upper water and over the lip, 0 once falling
        float side = min(x, len - x);
        // the ropes: the streak field, which also bumps the surface (taken before any discard: it uses derivatives)
        float s1 = fNoise(vec2(x * 1.7, fy * 0.035)) * 0.6 + fNoise(vec2(x * 4.4 + 3.0, fy * 0.07)) * 0.28 + fNoise(vec2(x * 11.0 + 7.0, fy * 0.2)) * 0.12;
        float band = fNoise(vec2(x * 0.9, fy * 0.05)) * 0.6 + fNoise(vec2(x * 2.3 + 4.0, fy * 0.09)) * 0.4;
        float fH = s1 + 0.5 * band;
        vec2 fDH = vec2(dFdx(fH), dFdy(fH)) * ${fl(FALL.bump)} * (1.0 - glass);   // the glassy lip stays smooth
        // ragged sides: the ribbon's edge wanders in and out as it falls, widest at the lip, soft and see-through
        float rag = ${fl(FALL.inset)} + 0.3 * fNoise(vec2(step(len * 0.5, x) * 7.0 + 1.3, fy * 0.22)) * smoothstep(fBrink, crest + 1.0, y);
        float edgeA = smoothstep(rag - 0.15, rag + 0.3, side);
        // and it fades in over the upper water from nothing, so the stream runs into it with no seam
        edgeA *= mix(smoothstep(0.0, fLip, y), smoothstep(0.1, 0.75, y / fLip + 0.35 * (fNoise(vec2(x * 1.3, y * 0.35 - t * 0.3)) - 0.5)), fRiver);
        if (edgeA < 0.02) discard;
        // the body by its thickness: thin (the sides, lower down as it thins out) lets the light through, bright and
        // pale; thick (the middle) is the water's own deep colour
        float thick = mix(0.12, 0.9, smoothstep(0.0, 1.3, side)) * mix(1.0, 0.65, down) * (0.75 + 0.5 * band);
        vec3 T = beerTransmittance(fExt, thick * 2.0);
        vec3 c = mix(fShallow, vec3(0.75, 0.95, 0.95), 0.25) * T + fDeep * (1.0 - T);
        // on top it is the stream (kit-water's colour by depth, its banks' distance standing in for depth), turning
        // into the curtain's colour as it bends over
        vec3 Tw = beerTransmittance(fExt, 2.0 * (0.12 + side * ${fl((1 / U_PER_M) * WATER_LOOK.slope)}));
        c = mix(c, fShallow * Tw + fDeep * (1.0 - Tw), glass);
        c = mix(c, mix(fShallow * vec3(0.5, 0.52, 0.5), fDeep * vec3(0.4, 0.27, 0.4), 0.3) * mix(0.55, 0.95, smoothstep(0.25, 0.8, s1 + 0.35 * (band - 0.5))), glass * fRiver);
        // the light lines: thin, long, a little faster than the body
        float l1 = fNoise(vec2(x * 3.1 + 9.0, (fy - v0 * 0.25 * t) * 0.09));
        c = mix(c, fLine, smoothstep(0.70, 0.76, l1) * 0.45 * (1.0 - glass));
        // ---- the brink ----
        // pull lines: the water speeds up toward the edge, so thin light lines stretch out along the flow as it nears
        // the lip and run on over it
        float pull = smoothstep(0.6, 0.74, fNoise(vec2(x * 4.0 + 2.0, fy * 0.25)) * 0.7 + fNoise(vec2(x * 9.0, fy * 0.6)) * 0.3);
        // (a river's: fine threads drawn out along the current, closer together toward the brink)
        float xw = x + 0.7 * fNoise(vec2(x * 0.5, y * 0.45 - t * 0.2)), thread = fNoise(vec2(xw * 5.5 + 2.0, fy * 0.12)) * 0.6 + fNoise(vec2(xw * 13.0, fy * 0.2)) * 0.4;
        pull = mix(pull, 0.5 * smoothstep(mix(0.74, 0.6, smoothstep(fLip * 0.6, fBrink, y)), 0.86, thread), fRiver);
        pull *= smoothstep(0.15 * fLip, fLip, y) * (1.0 - smoothstep(fBrink + 0.2, crest + 0.3, y));
        c = mix(c, fLine, pull * 0.8);
        // (white water piles up against a rock on the lip and trails off both its flanks)
        float flank = smoothstep(0.24, 0.42, vPart + 0.16 * (fNoise(vec2(x * 3.0, fy * 0.5)) - 0.5)) * smoothstep(fBrink - 1.5, fBrink - 1.0, y + 0.5 * fNoise(vec2(x * 2.6, t * 0.7)));
        c = mix(c, fFoam, flank * smoothstep(0.44, 0.56, fNoise(vec2(x * 5.0, fy * 0.45)) + 0.25 * vPart) * glass * fRiver);
        // the rim: where the water curls over the edge it catches the sky in a bright line that shimmers along it
        float rimY = fBrink + 0.12;
        // (broken into glints that run along it and come and go, never one unbroken line)
        float rimN = fNoise(vec2(x * 3.5 - t * 1.3, t * 0.5)) * 0.7 + fNoise(vec2(x * 9.0 + t * 2.1, t * 0.9)) * 0.3;
        float rimD = (y - rimY - 0.05 * (rimN - 0.5)) / 0.14, rim = exp(-rimD * rimD) * smoothstep(0.42, 0.72, rimN);
        c = mix(c, vec3(0.9, 1.0, 1.0), rim * 0.75);
        // the breakup: below the glassy tongue it tears into white fingers; where that starts wobbles along the lip,
        // each finger capped white, then stretching into the falling streaks
        float yOn = fBrink + (crest - fBrink) * 0.5 - 0.7 * vPart + 0.55 * fNoise(vec2(x * 1.6, t * 0.45)) + 0.25 * fNoise(vec2(x * 5.0 + 3.0, t * 1.1));
        float aer = smoothstep(yOn - 0.05, yOn + 0.3, y);
        float cut = mix(0.5, 0.66, smoothstep(yOn, yOn + 2.5, y)) - 0.08 * down - 0.16 * (1.0 - smoothstep(yOn, yOn + 1.4, y)) - 0.22 * vPart;
        float streak = smoothstep(cut, cut + 0.03, s1) * aer;
        float capD = (y - yOn - 0.1) / 0.11, cap = exp(-capD * capD) * smoothstep(0.3, 0.5, fNoise(vec2(x * 3.2, t * 0.6 + fy * 0.02)));
        streak = max(streak, cap);
        // the foot: foam climbing the curtain, solid at the water and patchy above
        float up = tot - y;
        float fn = fNoise(vec2(x * 2.2, up * 1.3 + t * 2.6)) * 0.65 + fNoise(vec2(x * 5.0 + 2.0, up * 2.4 + t * 3.4)) * 0.35;
        float foot = 1.0 - smoothstep(fn * 2.4 - 0.2, fn * 2.4 + 0.1, up - 0.25);
        float fFoamK = max(streak, foot);
        c = mix(c, fFoam, fFoamK);
        float fRim = rim * (1.0 - fFoamK);
        diffuseColor.rgb = c;
        diffuseColor.a = min(edgeA * max(1.0, fFoamK * 2.0), 1.0);   // over 1 it would take away what is behind it: the picture is floats, and they don't stop at 0
        float fRough = mix(0.2, 0.65, fFoamK);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n        roughnessFactor = fRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = fBump(-vViewPosition, normal, fDH, faceDirection);
        // lit like the flat water through the bend, turning to the falling face only below it (no hard change of light at the fold)
        normal = normalize(mix(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0), normal, smoothstep(fLip, crest + 2.5, vF.y)));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // it keeps its colour in the gorge's shade, and the sky glances off its ropes
        float fF = clamp(fresnelDielectric(dot(normal, normalize(vViewPosition)), 1.0, 1.333) * 2.5, 0.0, 1.0);
        totalEmissiveRadiance += diffuseColor.rgb * 0.08 + fSky * fF * 0.35 * (1.0 - fFoamK) + fSky * fRim * 0.35;   // the rim keeps its shine in shade`);
  };
  mat.customProgramCacheKey = () => 'fall-curtain-10';
  const curtain = new THREE.Mesh(geo, mat); curtain.receiveShadow = true; curtain.renderOrder = 1;
  g.add(curtain);

  // ---- the wash: foam on the lower water round the foot (a strip out from the curtain, rounded at its ends) ----
  {
    const W = FALL.wash, wp: number[] = [], wuv: number[] = [], wi: number[] = [], ROWS = 6;
    const ring: { x: number; y: number; nx: number; ny: number }[] = [];
    const fan = (f: Lip, from: number, to: number) => {       // a quarter turn round an end of the foot
      const base = Math.atan2(f.ny, f.nx);
      for (let k = 0; k <= 5; k++) { const a = base + from + ((to - from) * k) / 5; ring.push({ x: f.x + f.nx * foot(f) * 0.6, y: f.y + f.ny * foot(f) * 0.6, nx: Math.cos(a), ny: Math.sin(a) }); }
    };
    fan(fr[0], Math.PI / 2, 0);                  // from back along the lip round to out (the normal is the lip's way turned +90 degrees)
    for (const f of fr) ring.push({ x: f.x + f.nx * foot(f) * 0.6, y: f.y + f.ny * foot(f) * 0.6, nx: f.nx, ny: f.ny });
    fan(fr[fr.length - 1], 0, -Math.PI / 2);     // and from out round to on along it
    ring.forEach((p, i) => { for (let k = 0; k <= ROWS; k++) { const d = (W * k) / ROWS; wp.push(p.x + p.nx * d, bottom + 0.1, p.y + p.ny * d); wuv.push(i * 0.5, d); } });
    for (let i = 0; i + 1 < ring.length; i++) for (let k = 0; k < ROWS; k++) { const a = i * (ROWS + 1) + k, b = a + ROWS + 1; wi.push(a, a + 1, b, a + 1, b + 1, b); }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setAttribute('uv', new THREE.Float32BufferAttribute(wuv, 2));
    wg.setIndex(wi); wg.computeVertexNormals();
    const wm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0, side: THREE.DoubleSide, transparent: true, depthWrite: false });
    wm.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, colours, { fTime: time, fW: { value: W }, fEnd: { value: (ring.length - 1) * 0.5 }, fNoiseT: { value: noiseTable() } });
      const decl = `
uniform float fTime, fW, fEnd;
uniform vec3 fFoam;
varying vec2 vF;
varying vec3 vFW;
${WATER_GLSL}`;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>${decl}`).replace('#include <begin_vertex>', `#include <begin_vertex>
        vF = uv;
        vec3 fw0 = (modelMatrix * vec4(transformed, 1.0)).xyz;
        // ride the water's waves (kit-water's set, off the sea) at half height, lifted by the rest: the water lies calm
        // near a shore (a rock face beside the fall), and foam riding full waves there would sink under it in the troughs
        float wt0 = fTime * ${fl(WATER_LOOK.timeScale)};
        transformed.y += 0.06 + (0.5 * wWaves(fw0.xz * ${fl(1 / U_PER_M)}, wt0, vec2(0.82, 0.57), 0.0001, 0.0).x + 0.06) * ${fl(U_PER_M)};
        vFW = fw0;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${decl}${NOISE_GLSL}`)
        .replace('#include <map_fragment>', `
          float t = fTime, d = vF.y;
          vec2 q = vFW.xz;
          float n = smoothstep(0.22, 0.78, fNoise(q * 1.8 + vec2(t * 0.5, -t * 0.4)) * 0.5 + fNoise(q * 4.2 - vec2(t * 0.7, t * 0.3)) * 0.32 + fNoise(q * 9.0 + vec2(t * 0.9, t * 0.2)) * 0.18);
          float cut = clamp(d / (fW * 0.85), 0.0, 1.0) * 0.78 + 0.04;       // solid at the foot, patches further out
          float foam = smoothstep(cut - 0.08, cut + 0.08, n);
          float ring = smoothstep(0.7, 0.86, 0.5 + 0.5 * sin(d * 2.6 - t * 2.6 + n * 2.5)) * (1.0 - smoothstep(fW * 0.55, fW, d)) * smoothstep(0.25, 0.4, n);
          float a = max(foam, ring * 0.8) * (1.0 - smoothstep(fW * 0.55, fW * 0.95, d))   // gone before the strip ends
            * smoothstep(0.0, 2.5, vF.x) * smoothstep(0.0, 2.5, fEnd - vF.x);     // and soft round its ends
          if (a < 0.02) discard;
          diffuseColor.rgb = fFoam;
          diffuseColor.a = a;`);
    };
    wm.customProgramCacheKey = () => 'fall-wash-3';
    const wash = new THREE.Mesh(wg, wm); wash.receiveShadow = true; wash.renderOrder = 2;
    g.add(wash);
  }

  const v = new THREE.Vector3();
  const rand = rng(Math.round(pts[0][0] * 73 + pts[0][1] * 151 + len * 31 + drop * 7));
  const frameAt = (s: number) => fr.reduce((best, p) => (Math.abs(p.s - s) < Math.abs(best.s - s) ? p : best), fr[0]);

  // ---- the foot: lumpy puffs that swell and bob, and drops hopping out of them ----
  {
    const puffs: { x: number; y: number; z: number; r: number; hop: number }[] = [];
    for (let s = 0; s <= len; s += 0.42) {
      const f = frameAt(s), thick = river ? along(s * 0.7 + pts[0][0]) : 1, big = river ? (rand() < thick * 1.3 ? 1 : 0) : 1 + Math.floor(rand() * 2);
      for (let k = 0; k < big; k++) {
        const r = (0.42 + rand() * 0.55) * (river ? 0.55 + 0.4 * thick : 1), o = foot(f) - 0.15 + rand() * 0.95, j = (rand() - 0.5) * 0.4;
        puffs.push({ x: f.x + f.nx * o - f.ny * j, z: f.y + f.ny * o + f.nx * j, y: bottom + r * (0.25 + rand() * 0.5), r, hop: 0 });
      }
      if (rand() < 0.7) {
        const o = foot(f) + 0.3 + rand() * 1.6, j = (rand() - 0.5) * 0.8;
        puffs.push({ x: f.x + f.nx * o - f.ny * j, z: f.y + f.ny * o + f.nx * j, y: bottom + 0.1, r: 0.09 + rand() * 0.1, hop: 0.7 + rand() * 1.5 });
      }
    }
    // (its corners shared: the shader works each one's lumps out once, not once for every triangle it is in)
    const ball = new THREE.IcosahedronGeometry(1, 3); ball.deleteAttribute('uv');
    const sphere = mergeVertices(ball);
    const pm = new THREE.MeshStandardMaterial({ color: WATER.foam, roughness: 0.85, metalness: 0, emissive: 0x9fb6b4, emissiveIntensity: 0.35 });
    pm.onBeforeCompile = (sh) => {
      sh.uniforms.fTime = time;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float fTime;\nattribute vec2 aPuff;\nvarying float vUp;\n${WATER_GLSL}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float ph = aPuff.x * 6.2831, hop = aPuff.y;
          vUp = normalize(position).y;
          if (hop > 0.0) {            // a drop: thrown up, falling back, gone, again
            float k = fract(fTime * (0.55 + 0.3 * aPuff.x) + aPuff.x * 5.0);
            transformed *= 1.0 - 0.6 * k;
            transformed.y += (4.0 * k * (1.0 - k) * hop) / max(length(instanceMatrix[1].xyz), 1e-3);
          } else {                    // a puff: lumpy like boiling foam, swelling and sinking in place
            vec3 pn = normalize(position);
            transformed += pn * (0.6 * (valueNoise(pn * 2.2 + vec3(aPuff.x * 9.0, fTime * 0.8, 0.0)) - 0.5) + 0.25 * (valueNoise(pn * 5.0 + vec3(0.0, fTime * 1.3, aPuff.x * 5.0)) - 0.5));
            transformed *= 0.82 + 0.18 * sin(fTime * (1.7 + aPuff.x) + ph);
            transformed.y += 0.22 * sin(fTime * (2.3 + 0.9 * aPuff.x) + ph * 1.7);
          }`);
      // bluish where it turns down into the water, white on top
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n          diffuseColor.rgb *= mix(vec3(0.66, 0.82, 0.88), vec3(1.0), smoothstep(-0.6, 0.45, vUp));');
    };
    pm.customProgramCacheKey = () => 'fall-puffs-2';
    const im = new THREE.InstancedMesh(sphere, pm, puffs.length);
    const m4 = new THREE.Matrix4(), ap = new Float32Array(puffs.length * 2), box = new THREE.Box3();
    puffs.forEach((p, i) => {
      m4.makeScale(p.r, p.r * (p.hop ? 1 : 0.85), p.r).setPosition(p.x, p.y, p.z); im.setMatrixAt(i, m4);
      ap[i * 2] = rand(); ap[i * 2 + 1] = p.hop;
      // a puff's lumps and swell reach 1.7 radii from its middle at most; a drop rises by its hop
      box.expandByPoint(v.set(p.x - 1.7 * p.r, p.y - 1.7 * p.r, p.z - 1.7 * p.r)).expandByPoint(v.set(p.x + 1.7 * p.r, p.y + 1.7 * p.r + p.hop, p.z + 1.7 * p.r));
    });
    sphere.setAttribute('aPuff', new THREE.InstancedBufferAttribute(ap, 2));
    im.instanceMatrix.needsUpdate = true; im.receiveShadow = true; boundBy(im, box);
    g.add(im);
  }

  // ---- the spray off the brink: small drops flicked off the lip, arcing out and down, shrinking as they go ----
  {
    const drops: { x: number; z: number; nx: number; nz: number; r: number }[] = [];
    for (let s = FALL.inset; s <= len - FALL.inset; s += 0.22) {
      const f = frameAt(s + (rand() - 0.5) * 0.25), L = Math.hypot(f.nx, f.ny) || 1;
      const sw = (rand() - 0.5) * 0.6;   // a little sideways, so they fan out
      drops.push({ x: f.x + (f.nx / L) * (f.jut + 0.12), z: f.y + (f.ny / L) * (f.jut + 0.12), nx: f.nx / L - (f.ny / L) * sw, nz: f.ny / L + (f.nx / L) * sw, r: 0.05 + rand() * 0.11 });
    }
    if (drops.length) {
      const ball = new THREE.IcosahedronGeometry(1, 1);
      const sm = new THREE.MeshStandardMaterial({ color: WATER.foam, roughness: 0.4, metalness: 0, emissive: 0xbfe8ef, emissiveIntensity: 0.3 });
      sm.onBeforeCompile = (sh) => {
        sh.uniforms.fTime = time;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float fTime;\nattribute vec4 aSpray;\nattribute vec2 aDir;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            // aSpray: phase, rate (a second), speed out, speed up; thrown from the brink, then falling
            float k = fract(fTime * aSpray.y + aSpray.x), tt = k / aSpray.y;
            vec3 off = vec3(aDir.x, 0.0, aDir.y) * aSpray.z * tt + vec3(0.0, aSpray.w * tt - ${fl(0.5 * grav)} * tt * tt, 0.0);
            transformed *= 1.0 - 0.75 * k;
            transformed += off / max(length(instanceMatrix[0].xyz), 1e-3);`);
      };
      sm.customProgramCacheKey = () => 'fall-spray';
      const im = new THREE.InstancedMesh(ball, sm, drops.length);
      const m4 = new THREE.Matrix4(), as = new Float32Array(drops.length * 4), ad = new Float32Array(drops.length * 2), box = new THREE.Box3();
      drops.forEach((d, i) => {
        m4.makeScale(d.r, d.r, d.r).setPosition(d.x, top + 0.05, d.z); im.setMatrixAt(i, m4);
        const phase = rand(), rate = 0.6 + rand() * 1.0, out = 0.6 + rand() * 2.0, up = 0.2 + rand() * 1.6, T = 1 / rate;   // T: its flight, s
        as.set([phase, rate, out, up], i * 4);
        ad.set([d.nx, d.nz], i * 2);
        // from the brink to where it goes out, by way of the top of its arc
        const y = top + 0.05, end = up * T - 0.5 * grav * T * T, at = (x: number, h: number, z: number) => { for (const e of [-d.r, d.r]) box.expandByPoint(v.set(x + e, h + e, z + e)); };
        at(d.x, y, d.z); at(d.x, y + (up * up) / (2 * grav), d.z); at(d.x + d.nx * out * T, y + end, d.z + d.nz * out * T);
      });
      ball.setAttribute('aSpray', new THREE.InstancedBufferAttribute(as, 4));
      ball.setAttribute('aDir', new THREE.InstancedBufferAttribute(ad, 2));
      im.instanceMatrix.needsUpdate = true; boundBy(im, box); im.raycast = () => undefined;
      g.add(im);
    }
  }

  // ---- the mist: soft camera-facing spray rising off the foot and drifting out, fading as it goes ----
  {
    const n = Math.max(4, Math.round((len / 0.5) * 2 * FALL.mist * Math.min(1.5, 0.4 + drop / 10)));
    // (the eight-sided card that just holds the round puff: the corners it lacks would be painted for nothing)
    const quad = new THREE.CircleGeometry(0.5 / Math.cos(Math.PI / 8), 8), rise = Math.min(3.5, 0.8 + drop * 0.25);
    const ma = new Float32Array(n * 4);
    const im = new THREE.InstancedMesh(quad, new THREE.ShaderMaterial({
      uniforms: { fTime: time, fCol: { value: col(WATER.foam) }, fRise: { value: rise }, fNoiseT: { value: noiseTable() } },
      transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float fTime, fRise;
        attribute vec4 aMist;          // phase, size, drift out, rate
        varying vec2 vUv;
        varying float vA, vSeed;
        void main() {
          float k = fract(fTime * aMist.w + aMist.x);
          vec3 base = instanceMatrix[3].xyz, out0 = normalize(instanceMatrix[0].xyz);   // where it starts, and out over the water
          vec3 c = base + out0 * aMist.z * k + vec3(0.0, fRise * k, 0.0);
          vec4 mv = viewMatrix * vec4(c, 1.0);
          mv.xy += position.xy * aMist.y * (0.6 + 1.1 * k);
          gl_Position = projectionMatrix * mv;
          vUv = position.xy + 0.5; vSeed = aMist.x * 17.0;
          vA = smoothstep(0.0, 0.15, k) * (1.0 - smoothstep(0.45, 1.0, k));
        }`,
      fragmentShader: /* glsl */ `
        uniform float fTime;
        uniform vec3 fCol;
        varying vec2 vUv;
        varying float vA, vSeed;
        ${NOISE_GLSL}
        void main() {
          vec2 p = vUv - 0.5;
          float r = length(p) * 2.0;
          float a = (1.0 - smoothstep(0.15, 1.0, r)) * vA * (0.6 + 0.4 * fNoise(p * 4.0 + vec2(vSeed, fTime * 0.3)));
          if (a < 0.005) discard;
          gl_FragColor = vec4(fCol, a * 0.5);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }), n);
    const m4 = new THREE.Matrix4(), box = new THREE.Box3();
    for (let i = 0; i < n; i++) {
      const f = frameAt(rand() * len), o = foot(f) + rand() * 0.8;
      // the instance matrix carries where it starts (translation) and the way out (its x axis); billboarding ignores the rest
      const x = f.x + f.nx * o, y = bottom + 0.2 + rand() * 0.5, z = f.y + f.ny * o;
      m4.set(f.nx, 0, 0, x, 0, 1, 0, y, f.ny, 0, 1, z, 0, 0, 0, 1);
      im.setMatrixAt(i, m4);
      const phase = rand(), size = 1.2 + rand() * 1.4, out = 0.6 + rand() * 2.2;
      ma.set([phase, size, out, 0.12 + rand() * 0.14], i * 4);
      // from the foot to the top of its drift, and round it the corner of its card, which grows to 1.7 of its size
      const L = Math.hypot(f.nx, f.ny) || 1, half = 1.7 * size * Math.SQRT1_2;
      for (const [k, e] of [[0, -half], [0, half], [1, -half], [1, half]]) box.expandByPoint(v.set(x + (f.nx / L) * out * k + e, y + rise * k + e, z + (f.ny / L) * out * k + e));
    }
    quad.setAttribute('aMist', new THREE.InstancedBufferAttribute(ma, 4));
    im.instanceMatrix.needsUpdate = true; boundBy(im, box); im.renderOrder = 3;
    im.raycast = () => undefined;
    g.add(im);
  }
  return g;
}
