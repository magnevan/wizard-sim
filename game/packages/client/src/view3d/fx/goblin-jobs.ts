/**
 * What the goblins with a job (sim jobs.ts) show on the ground and in the air, so you can answer them: the horn blower's call
 * as it swells and is heard, where a fire pot will land, the drum's beat, and the great crossbow's line.
 * All of it follows from the world as it is, so a rewind draws it right.
 */
import {
  AI, ARCH, ARCHETYPES, JOBS, KIND, MAX_BODIES, MAX_MISSILES, MAX_SEATS, MISSILE, clipRay, drumming, type World,
} from '@wizard-sim/sim';
import * as THREE from 'three';
import { potGone, potHigh } from './fire-pots';
import { inFlight } from './from-sim';
import type { SpellLights } from './lights';
import { hourK, type Batch, type RGB } from './standins-batch';

const TAU = Math.PI * 2;
const lin = (hex: string): RGB => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const HORN: RGB = lin('#ffae1a'), HORN_DARK: RGB = lin('#5a2c04'), POT: RGB = lin('#cf4f12'), BOLT: RGB = lin('#b5362a'), SOUND: RGB = lin('#fff0cc');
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
        B.wave(B.tintBuf, x, y, 1 + HEARD.reach * p, 1.6, SOUND, 0.35 * (1 - p));
        B.wave(B.tintBuf, x, y, 1 + HEARD.reach * p * 0.8, 1, SOUND, 0.18 * (1 - p));
      }
    } else if (b.arch[i] === ARCH.bees) swarm(B, x, ground(x, y), y, f.t, i, b.hp[i] / b.maxHp[i]);
    else if (b.arch[i] === ARCH.beekeeper && up) for (let q = 0; q < 10 * k; q++) bee(B, x + 0.8 * Math.cos(f.t * 5 + q * 2.4), ground(x, y) + 1 + 0.12 * q, y + 0.8 * Math.sin(f.t * 5 + q * 2.4), 0.08, -Math.sin(f.t * 5 + q * 2.4), Math.cos(f.t * 5 + q * 2.4));
    else if (b.arch[i] === ARCH.firepot && up) B.shade(B.tintBuf, b.lockX[i], b.lockY[i], a.lob!.radius, POT, 0.75 * k);
    else if (b.arch[i] === ARCH.boltcart && up) {
      // where it points: a thin line while it still turns, a broad one once it is fixed
      const dx = Math.cos(b.face[i] * TAU), dy = Math.sin(b.face[i] * TAU), far = clipRay(w, b.x[i], b.y[i], dx, dy, JOBS.greatFlies)[0], set = k >= JOBS.greatTracks;
      B.strip(B.tintBuf, x + dx * 0.5, y + dy * 0.5, x + dx * far, y + dy * far, set ? 0.5 : 0.25, BOLT, (set ? 0.42 : 0.1 + 0.16 * k) * hourK(0.4), BOLT, 0.04);
    } else if (b.arch[i] === ARCH.drummer && drumming(w, i)) {
      // each beat goes out over the ground, and is gone by where it stops being heard
      for (let q = 0; q < 2; q++) {
        const p = ((f.t * BEATS + q) % 2) / 2;
        B.wave(B.tintBuf, x, y, 0.6 + (JOBS.drumReach - 0.6) * p, 0.6, SOUND, 0.13 * Math.min(1, p * 8) * (1 - p) ** 1.5);
      }
    }
  }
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

/** Bees in a swarm; how wide and how high off the ground it is, u. */
const BEES = 26, SWARM = { wide: 0.68, low: 0.55, high: 1.55 };
const BEE: RGB = lin('#ffb81f'), BEE_DARK: RGB = lin('#2a1606'), WING: RGB = lin('#fffbe8');
/** One bee, flying along (dx, dy): a yellow body with a dark band and tail, and a pale wing to either side. */
function bee(B: Batch, x: number, h: number, y: number, r: number, dx: number, dy: number): void {
  B.ball(x, h, y, r, BEE, false, [dx, dy], 1.5);
  B.ball(x - dx * r * 0.25, h, y - dy * r * 0.25, r * 1.06, BEE_DARK, false, [dx, dy], 0.4);
  B.ball(x - dx * r * 1.25, h, y - dy * r * 1.25, r * 0.7, BEE_DARK);
  for (const side of [-1, 1]) B.blob(B.tintBuf, x - dy * r * side, h + r * 1.05, y + dx * r * side, r * 0.75, WING, 0.6, 0.1);
}
/** A swarm: each bee on a wandering path of its own round the middle, over its shadow; fewer as it is worn down. */
function swarm(B: Batch, x: number, g: number, y: number, t: number, seed: number, left: number): void {
  const mid = (SWARM.low + SWARM.high) / 2;
  B.ring(B.tintBuf, x, y, 0, 0.95, BEE_DARK, 0.6, BEE_DARK, 0);
  for (let k = 0; k < Math.ceil(BEES * Math.max(0.3, left)); k++) {
    const p = k * 2.399 + seed, a = p + t * (3.2 + (k % 5) * 0.7) * (k % 2 ? 1 : -1), r = SWARM.wide * (0.35 + 0.65 * Math.abs(Math.sin(t * (1.1 + (k % 7) * 0.13) + p * 3)));
    const way = k % 2 ? 1 : -1;
    bee(B, x + Math.cos(a) * r, g + mid + ((SWARM.high - SWARM.low) / 2) * Math.sin(t * (2.1 + (k % 4) * 0.5) + p * 5), y + Math.sin(a) * r, 0.1, -Math.sin(a) * way, Math.cos(a) * way);
  }
}
