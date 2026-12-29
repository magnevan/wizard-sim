/**
 * What the goblins with a job (sim jobs.ts) show on the ground and in the air, so you can answer them: the horn blower's call
 * as it swells and is heard, a war drum's beat and how near it is to calling, where a fire pot will land, the drum's beat, and the great crossbow's line.
 * All of it follows from the world as it is, so a rewind draws it right.
 */
import {
  AI, ARCH, ARCHETYPES, JOBS, KIND, MAX_BODIES, MAX_MISSILES, MAX_SEATS, MISSILE, WAR_DRUM, beater, clipRay, drumCall, drumming, hiveOf, type World, bowAt, bowFace,
  CHAIR, chairNow,
} from '@wizard-sim/sim';
import * as THREE from 'three';
import { potGone, potHigh } from './fire-pots';
import { inFlight } from './from-sim';
import type { SpellLights } from './lights';
import { BEAT_WAVE, sinceBeat } from '../war-beat';
import { hourK, type Batch, type RGB } from './standins-batch';

const TAU = Math.PI * 2;
const lin = (hex: string): RGB => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const HORN: RGB = lin('#ffae1a'), HORN_PALE: RGB = lin('#ffd58a'), HORN_DARK: RGB = lin('#5a2c04'), POT: RGB = lin('#cf4f12'), HAM: RGB = lin('#3a2416'), BOLT: RGB = lin('#b5362a'), SOUND: RGB = lin('#fff0cc');
const FLAME: RGB = lin('#ffc04a'), EMBER: RGB = lin('#ff6a1a');
/** s the ring runs out over the ground once a horn has been heard, and how far, u. */
const HEARD = { secs: 1.1, reach: 14 };
/** Beats a second, as the drummer's clip strikes them. */
const BEATS = 2;

export interface JobsFrame { t: number; alpha: number; lights?: SpellLights | null }

export function drawJobs(B: Batch, w: World, f: JobsFrame, ground: (x: number, y: number) => number, at: (i: number) => [number, number]): void {
  const b = w.bodies, m = w.missiles;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.enemy || b.arch[i] < ARCH.hornblower) continue;
    const a = ARCHETYPES[b.arch[i]], [x, y] = at(i), age = (b.aiT[i] + f.alpha) / 60, k = Math.min(1, age / a.windup), up = b.ai[i] === AI.windup;
    if (b.arch[i] === ARCH.hornblower) {
      if (up) {
        // a dial that fills as the call swells, and the call itself going out over the ground
        B.circle(B.tintBuf, x, y, 1.05, 0.2, HORN_DARK, 0.3);
        B.circle(B.tintBuf, x, y, 1.05, 0.14, HORN, 0.7 * (0.4 + 0.6 * hourK()), -Math.PI / 2, -Math.PI / 2 + TAU * k);
        for (let q = 0; q < 2; q++) {
          const p = (f.t * 0.8 + q / 2) % 1;
          B.wave(B.tintBuf, x, y, 1.2 + p * (2 + 2.6 * k), 0.7, SOUND, (1 - p) * (0.06 + 0.13 * k));
        }
        f.lights?.add(x, ground(x, y) + 2, y, new THREE.Color(...HORN), 0.6 + 0.9 * k, 5);
      } else if (b.ai[i] === AI.cooldown && age < HEARD.secs && b.slamX[i] > 0) {
        const p = age / HEARD.secs;
        B.wave(B.tintBuf, x, y, 1 + HEARD.reach * p, 0.6, SOUND, 0.15 * (1 - p));
        B.wave(B.tintBuf, x, y, 1 + HEARD.reach * p * 0.8, 0.4, SOUND, 0.1 * (1 - p));
      }
    } else if (b.arch[i] === ARCH.bees) {
      const hive = hiveOf(w, i), out = hive ? smooth((hive.age + f.alpha) / 60 / HIVE.out) : 1, t = b.target[i];
      const from: Cloud = out < 1 ? mixed(aboutKeeper(at(hive!.keeper)), swarmAt([x, y]), out) : swarmAt([x, y]);
      const [tx, ty] = t >= 0 ? at(t) : [x, y], near = t >= 0 ? 1 - smooth((Math.hypot(tx - x, ty - y) - ROUND_YOU.at) / (ROUND_YOU.from - ROUND_YOU.at)) : 0;
      swarm(B, near > 0 ? mixed(from, { ...ROUND_YOU, x: tx, y: ty }, near) : from, ground, f.t, hive ? hiveSeed(hive.keeper, hive.nth) : i, BEES * Math.max(0.3, b.hp[i] / b.maxHp[i]));
    } else if (b.arch[i] === ARCH.beekeeper) swarm(B, aboutKeeper([x, y]), ground, f.t, hiveSeed(i, b.slamX[i] + 1), up ? HIVE.idle + (BEES - HIVE.idle) * k : HIVE.idle);
    else if (b.arch[i] === ARCH.firepot && up) B.shade(B.tintBuf, b.lockX[i], b.lockY[i], a.lob!.radius, POT, 0.75 * k);
    else if (b.arch[i] === ARCH.boltcart && up) {
      // where it points: a thin line while it still turns, a broad one once it is fixed
      const [px, py] = bowAt(w, i), ox = x + px - b.x[i], oy = y + py - b.y[i], way = bowFace(w, i) * TAU, dx = Math.cos(way), dy = Math.sin(way), far = clipRay(w, px, py, dx, dy, JOBS.greatFlies)[0], set = k >= JOBS.greatTracks;
      B.strip(B.tintBuf, ox + dx * 0.5, oy + dy * 0.5, ox + dx * far, oy + dy * far, set ? 0.5 : 0.25, BOLT, (set ? 0.42 : 0.1 + 0.16 * k) * hourK(0.4), BOLT, 0.04);
    } else if (b.arch[i] === ARCH.wardrum) {
      // while it is beaten, a dial round it that fills up to the call, and a wave with each blow; a wide one once it has called
      const k = drumCall(w, i);
      if (beater(w, i) >= 0) {
        B.circle(B.tintBuf, x, y, 1.45, 0.1, HORN_DARK, 0.18);
        B.circle(B.tintBuf, x, y, 1.45, 0.08, HORN_PALE, 0.5 * (0.4 + 0.6 * hourK()), -Math.PI / 2, -Math.PI / 2 + TAU * k);
        const p = (sinceBeat(w, i) + f.alpha / 60) / BEAT_WAVE;
        if (p < 1) B.wave(B.tintBuf, x, y, 1.3 + p * (3 + 4 * k), 0.4, SOUND, Math.min(1, p * 8) * (1 - p) ** 1.5 * (0.12 + 0.12 * k));
      }
      const since = b.slamX[i] > 0 && b.ai[i] === AI.approach ? WAR_DRUM.rests - (b.aiT[i] - f.alpha) / 60 : Infinity;
      if (since >= 0 && since < HEARD.secs) B.wave(B.tintBuf, x, y, 1 + HEARD.reach * (since / HEARD.secs), 0.6, SOUND, 0.15 * (1 - since / HEARD.secs));
    } else if (b.arch[i] === ARCH.drummer && drumming(w, i)) {
      // each beat goes out over the ground, and is gone by where it stops being heard
      for (let q = 0; q < 2; q++) {
        const p = ((f.t * BEATS + q) % 2) / 2;
        B.wave(B.tintBuf, x, y, 0.6 + (JOBS.drumReach - 0.6) * p, 0.6, SOUND, 0.13 * Math.min(1, p * 8) * (1 - p) ** 1.5);
      }
    }
  }
  // a ham: the shade where it will come down, from when he reaches back for it
  const chair = chairNow(w);
  if (chair && chair.aim >= 0) B.shade(B.tintBuf, chair.aimX, chair.aimY, CHAIR.wide, HAM, 0.5 * chair.aim);
  for (let j = 0; j < MAX_MISSILES; j++) if (inFlight(w, j) && m.type[j] === MISSILE.ham) B.shade(B.tintBuf, m.tx[j], m.ty[j], CHAIR.wide, HAM, 0.5 + 0.4 * potGone(w, j, f.alpha));
  for (let j = 0; j < MAX_MISSILES; j++) {
    if (!inFlight(w, j) || m.type[j] !== MISSILE.pot) continue;
    const u = potGone(w, j, f.alpha), x = m.x[j] + (m.vx[j] * f.alpha) / 60, y = m.y[j] + (m.vy[j] * f.alpha) / 60;
    const h = ground(x, y) + potHigh(u), back = Math.max(0, u - 0.14), s = m.arcR[j] / 60;
    B.shade(B.tintBuf, m.tx[j], m.ty[j], ARCHETYPES[ARCH.firepot].lob!.radius, POT, 0.6 + 0.4 * u);
    B.ring(B.tintBuf, x, y, 0, 0.42, HORN_DARK, 0.55, HORN_DARK, 0);
    const bx = x - m.vx[j] * (u - back) * s, by = y - m.vy[j] * (u - back) * s;
    B.ribbon(B.glowBuf, [[x, h + 0.15, y], [(x + bx) / 2, ground(x, y) + potHigh((u + back) / 2) + 0.2, (y + by) / 2], [bx, ground(bx, by) + potHigh(back) + 0.25, by]], 0.3, EMBER, 0.95, EMBER, 0, 0.05);
    B.blob(B.tintBuf, x, h + 0.22, y, 0.34, EMBER, 0.9, 0.2);
    B.blob(B.glowBuf, x, h + 0.24, y, 0.22, FLAME, 1);
    f.lights?.add(x, h, y, new THREE.Color(...EMBER), 3, 5);
  }
}

/** Where some bees are: the middle, the nearest and furthest they fly from it, how low and high off the ground, u, and how dark their shadow is. */
interface Cloud { x: number; y: number; in: number; wide: number; low: number; high: number; dark: number }
/** Bees in a whole swarm. */
const BEES = 26;
const swarmAt = ([x, y]: readonly [number, number]): Cloud => ({ x, y, in: 0.24, wide: 0.68, low: 0.55, high: 1.55, dark: 0.6 });
/** Round the beekeeper, clear of his body. */
const aboutKeeper = ([x, y]: readonly [number, number]): Cloud => ({ x, y, in: 0.6, wide: 0.95, low: 0.8, high: 2, dark: 0 });
/** All round whoever they are at: they begin to spread `from` u off, and are all about them `at` u off. */
const ROUND_YOU = { from: 2.6, at: 1.3, in: 0.5, wide: 1.2, low: 0.45, high: 2.2, dark: 0.3 };
/** The beekeeper always has `idle` bees about him; a swarm takes `out` s to leave him and draw together. */
const HIVE = { idle: 4, out: 0.8 };
/** Keeps a beekeeper's bees on the paths they fly round him once they are a swarm: his `nth`. */
const hiveSeed = (keeper: number, nth: number): number => keeper + nth * 0.7;
const smooth = (u: number): number => { const c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c); };
function mixed(a: Cloud, b: Cloud, k: number): Cloud {
  const m = (p: number, q: number) => p + (q - p) * k;
  return { x: m(a.x, b.x), y: m(a.y, b.y), in: m(a.in, b.in), wide: m(a.wide, b.wide), low: m(a.low, b.low), high: m(a.high, b.high), dark: m(a.dark, b.dark) };
}
const BEE: RGB = lin('#ffb81f'), BEE_DARK: RGB = lin('#2a1606'), WING: RGB = lin('#fffbe8');
/** One bee, flying along (dx, dy): a yellow body with a dark band and tail, and a pale wing to either side. */
function bee(B: Batch, x: number, h: number, y: number, r: number, dx: number, dy: number): void {
  B.ball(x, h, y, r, BEE, false, [dx, dy], 1.5);
  B.ball(x - dx * r * 0.25, h, y - dy * r * 0.25, r * 1.06, BEE_DARK, false, [dx, dy], 0.4);
  B.ball(x - dx * r * 1.25, h, y - dy * r * 1.25, r * 0.7, BEE_DARK);
  for (const side of [-1, 1]) B.blob(B.tintBuf, x - dy * r * side, h + r * 1.05, y + dx * r * side, r * 0.75, WING, 0.6, 0.1);
}
/** `count` bees, each on a wandering path of its own in the cloud, over its shadow; the last of them is still growing as `count` does. */
function swarm(B: Batch, c: Cloud, ground: (x: number, y: number) => number, t: number, seed: number, count: number): void {
  const mid = ground(c.x, c.y) + (c.low + c.high) / 2, tall = (c.high - c.low) / 2;
  if (c.dark > 0) B.ring(B.tintBuf, c.x, c.y, 0, c.wide * 1.4, BEE_DARK, c.dark, BEE_DARK, 0);
  for (let k = 0; k < count; k++) {
    const p = k * 2.399 + seed, way = k % 2 ? 1 : -1, a = p + t * (3.2 + (k % 5) * 0.7) * way, r = c.in + (c.wide - c.in) * Math.abs(Math.sin(t * (1.1 + (k % 7) * 0.13) + p * 3));
    bee(B, c.x + Math.cos(a) * r, mid + tall * Math.sin(t * (2.1 + (k % 4) * 0.5) + p * 5), c.y + Math.sin(a) * r, 0.1 * Math.min(1, count - k), -Math.sin(a) * way, Math.cos(a) * way);
  }
}
