/**
 * What the ground shows of a blow that is on its way. Nothing here is a drawn sign: a great blow gathers a shade and sets grit hopping where it will
 * land, a fire pot throws its light ahead of it, and a charge stirs the earth it will run over. No rims, no fills that tell the time, no warning colour.
 * why: design/2027-01-02-warnings-are-part-of-the-thing
 */
import * as THREE from 'three';
import { hourK, type Batch, type RGB } from './standins-batch';

const TAU = Math.PI * 2;
const lin = (hex: string): RGB => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const SHADE: RGB = lin('#1d130b'), PALE: RGB = lin('#8d8272'), DUST: RGB = lin('#cdb48c'), GRIT: RGB = lin('#8a7358'), FIRE: RGB = lin('#ff8a2e');
/** Stones that hop where a great blow will land. */
const STONES = 11;
const hash = (a: number, b: number): number => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** A shade darkens the ground by day. In the dark it would be lost, so there it is raised dust, a little paler than the ground. */
export const shadeNow = (): RGB => mix(SHADE, PALE, 0.24 * (1 - hourK(0)));
/** Grit as it is lit at this hour. */
const gritNow = (): RGB => mix([0, 0, 0], GRIT, hourK(0.25));

/** A pool's points round it, and its steps outward: how far, and how strong. POINTS is filled anew for each pool: [j * ROUND + k]. */
const ROUND = 26, STEPS = [[0, 1], [0.5, 0.86], [0.85, 0.5], [1.15, 0]] as const;
const POINTS = Array.from({ length: ROUND * STEPS.length }, (): [number, number, number] => [0, 0, 0]);

/** A soft pool on the floor out to about r, strongest in its middle, its edge uneven and gone without a line. */
export function pool(B: Batch, x: number, y: number, r: number, c: RGB, a: number): void {
  if (a < 0.005) return;
  const seed = Math.round(x * 3) + Math.round(y * 3) * 57, mid = B.gy(x, y);
  for (let k = 0; k < ROUND; k++) {
    const t = (k / ROUND) * TAU, q = r * (1 + 0.07 * Math.sin(t * 3 + seed) + 0.05 * Math.sin(t * 5 + seed * 1.7)), dx = Math.cos(t) * q, dy = Math.sin(t) * q;
    for (let j = 0; j < STEPS.length; j++) { const p = POINTS[j * ROUND + k], u = STEPS[j][0]; p[0] = x + dx * u; p[2] = y + dy * u; p[1] = j ? B.gy(p[0], p[2]) : mid; }
  }
  for (let j = 0; j + 1 < STEPS.length; j++) for (let k = 0; k < ROUND; k++) {
    const n = (k + 1) % ROUND, i = j * ROUND, o = i + ROUND;
    B.quad(B.tintBuf, POINTS[i + k], POINTS[i + n], POINTS[o + n], POINTS[o + k], c, a * STEPS[j][1], c, a * STEPS[j + 1][1]);
  }
}

/** A great blow will land within r of (x, y): `k`, how near it is, 0 to 1; `gone`, how far its wave is past, 0 to 1. */
export function heavyBlow(B: Batch, x: number, y: number, r: number, k: number, t: number, gone = 0): void {
  const left = 1 - gone;
  pool(B, x, y, r, shadeNow(), (0.14 + 0.24 * k) * left);
  // grit that hops, higher the nearer it comes
  if (gone <= 0) for (let e = 0; e < STONES; e++) {
    const a = e * 2.399 + x, q = r * (0.3 + 0.7 * Math.sqrt(hash(e, 1))), px = x + Math.cos(a) * q, py = y + Math.sin(a) * q, up = Math.abs(Math.sin(t * (9 + 5 * hash(e, 2)) + e)) * (0.05 + 0.3 * k * k);
    B.ball(px, B.gy(px, py) + up, py, (0.045 + 0.05 * hash(e, 3)) * Math.min(1, 0.3 + 2 * k), gritNow(), true, undefined, 1, e + t * 3);
    if (e % 3 === 0) B.blob(B.tintBuf, px, B.gy(px, py) + 0.12 + 0.2 * k, py, 0.35 + 0.25 * k, DUST, 0.16 * k * hourK(0.15));
  }
}

/** Something thrown will come down within r of (x, y): its shade, drawing together as it falls. `k`: how far it is on its way, 0 to 1. */
export function falling(B: Batch, x: number, y: number, r: number, k: number): void { pool(B, x, y, r * (1.05 - 0.15 * k), shadeNow(), 0.1 + 0.32 * k); }

/** A fire pot will break within r of (x, y): its light comes before it, unsteady, stronger as it nears. */
export function fireComing(B: Batch, x: number, y: number, r: number, k: number, t: number): void {
  const beat = 0.88 + 0.12 * Math.sin(t * 23 + x) * Math.sin(t * 13.7 + y);
  pool(B, x, y, r, FIRE, (0.05 + 0.3 * k * k) * beat * hourK(0.5));
  pool(B, x, y, r * (0.75 - 0.3 * k), shadeNow(), 0.22 * k);
}

/** The earth stirs where somebody is about to run, a to b: dust lifts off it, and grit shakes loose further and further down the way. `k`: how ready he is, 0 to 1. */
export function runningAt(B: Batch, ax: number, ay: number, bx: number, by: number, w: number, k: number, t: number): void {
  const L = Math.hypot(bx - ax, by - ay) || 1, dx = (bx - ax) / L, dy = (by - ay) / L, lit0 = hourK(0.15);
  B.scuff(B.tintBuf, ax, ay, bx, by, w * 1.1, DUST, (0.1 + 0.08 * k) * lit0);
  B.scuff(B.tintBuf, ax, ay, ax + dx * L * (0.15 + 0.85 * k), ay + dy * L * (0.15 + 0.85 * k), w, DUST, 0.26 * k * lit0);
  for (let e = 0, n = Math.ceil(L * 1.3); e < n; e++) {
    const u = (e + hash(e, 4)) / n, o = (hash(e, 5) - 0.5) * w * 0.85, lit = Math.min(1, Math.max(0, (k * 1.2 - u) * 4));
    if (lit <= 0) continue;
    const px = ax + dx * L * u - dy * o, py = ay + dy * L * u + dx * o;
    B.ball(px, B.gy(px, py) + Math.abs(Math.sin(t * (10 + 5 * hash(e, 2)) + e)) * 0.14 * lit, py, (0.06 + 0.05 * hash(e, 3)) * lit, gritNow(), true, undefined, 1, e + t * 3);
    if (e % 2 === 0) B.blob(B.tintBuf, px, B.gy(px, py) + 0.15 + 0.05 * Math.sin(t * 3 + e), py, 0.3 + 0.3 * lit, DUST, 0.2 * lit * lit0);
  }
}

/** What is left of a run that has begun, from who runs to where it ends: the dust that lay there before it. */
export function stillToRun(B: Batch, ax: number, ay: number, bx: number, by: number, w: number): void { B.scuff(B.tintBuf, ax, ay, bx, by, w, DUST, 0.3 * hourK(0.15)); }
