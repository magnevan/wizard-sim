/**
 * What the goblins with a job (sim jobs.ts) show on the ground and in the air, so you can answer them: the horn blower's call
 * as it swells and is heard, where a fire pot will land, the drum's beat and whom it drives on, and the great crossbow's line.
 * All of it follows from the world as it is, so a rewind draws it right.
 */
import {
  AI, ARCH, ARCHETYPES, JOBS, KIND, MAX_BODIES, MAX_MISSILES, MAX_SEATS, MISSILE, clipRay, driven, drumming, type World,
} from '@wizard-sim/sim';
import * as THREE from 'three';
import { potGone, potHigh } from './fire-pots';
import { inFlight } from './from-sim';
import type { SpellLights } from './lights';
import type { Batch, RGB } from './standins-batch';

const TAU = Math.PI * 2;
const lin = (hex: string): RGB => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const HORN: RGB = lin('#ffae1a'), HORN_DARK: RGB = lin('#5a2c04'), POT: RGB = lin('#ff7a2a'), BOLT: RGB = lin('#ff3a3a'), DRUM: RGB = lin('#7d2fa8');
const FLAME: RGB = lin('#ffc04a'), EMBER: RGB = lin('#ff6a1a');
/** s the ring runs out over the ground once a horn has been heard, and how far, u. */
const HEARD = { secs: 1.1, reach: 14 };
/** Beats a second, as the drummer's clip strikes them. */
const BEATS = 2;

export interface JobsFrame { t: number; alpha: number; lights?: SpellLights | null }

export function drawJobs(B: Batch, w: World, f: JobsFrame, ground: (x: number, y: number) => number, at: (i: number) => [number, number]): void {
  const b = w.bodies, m = w.missiles;
  let drums = false;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.enemy || b.arch[i] < ARCH.hornblower) continue;
    const a = ARCHETYPES[b.arch[i]], [x, y] = at(i), age = (b.aiT[i] + f.alpha) / 60, k = Math.min(1, age / a.windup), up = b.ai[i] === AI.windup;
    if (b.arch[i] === ARCH.hornblower) {
      if (up) {
        // a dial that fills as the call swells, and the call itself going out over the ground
        B.circle(B.tintBuf, x, y, 1.15, 0.36, HORN_DARK, 0.8);
        B.circle(B.tintBuf, x, y, 1.15, 0.22, HORN, 0.95, -Math.PI / 2, -Math.PI / 2 + TAU * k);
        for (let q = 0; q < 2; q++) {
          const p = (f.t * 0.8 + q / 2) % 1;
          const r = 1.2 + p * (2 + 2.6 * k), c = (1 - p) * (0.35 + 0.65 * k);
          B.circle(B.tintBuf, x, y, r, 0.36, HORN_DARK, 0.75 * c); // (a dark edge, or gold is lost on pale stone)
          B.circle(B.tintBuf, x, y, r, 0.2, HORN, c);
        }
        f.lights?.add(x, ground(x, y) + 2, y, new THREE.Color(...HORN), 1.5 + 2 * k, 5);
      } else if (b.ai[i] === AI.cooldown && age < HEARD.secs && b.slamX[i] > 0) {
        const p = age / HEARD.secs;
        B.circle(B.tintBuf, x, y, 1 + HEARD.reach * p, 0.6 + 0.5 * p, HORN_DARK, 0.75 * (1 - p));
        B.circle(B.tintBuf, x, y, 1 + HEARD.reach * p, 0.32 + 0.4 * p, HORN, 0.95 * (1 - p));
        B.circle(B.tintBuf, x, y, 1 + HEARD.reach * p * 0.8, 0.25, HORN, 0.7 * (1 - p));
      }
    } else if (b.arch[i] === ARCH.bees) swarm(B, x, ground(x, y), y, f.t, i, b.hp[i] / b.maxHp[i]);
    else if (b.arch[i] === ARCH.beekeeper && up) for (let q = 0; q < 10 * k; q++) bee(B, x + 0.8 * Math.cos(f.t * 5 + q * 2.4), ground(x, y) + 1 + 0.12 * q, y + 0.8 * Math.sin(f.t * 5 + q * 2.4), 0.08, -Math.sin(f.t * 5 + q * 2.4), Math.cos(f.t * 5 + q * 2.4));
    else if (b.arch[i] === ARCH.firepot && up) mark(B, b.lockX[i], b.lockY[i], a.lob!.radius, 0.35 * k, 0.5 + 0.3 * k);
    else if (b.arch[i] === ARCH.boltcart && up) {
      // where it points: a thin line while it still turns, a broad one once it is fixed
      const dx = Math.cos(b.face[i] * TAU), dy = Math.sin(b.face[i] * TAU), far = clipRay(w, b.x[i], b.y[i], dx, dy, JOBS.greatFlies)[0], set = k >= JOBS.greatTracks;
      B.strip(B.tintBuf, x + dx * 0.5, y + dy * 0.5, x + dx * far, y + dy * far, set ? 0.7 : 0.35, BOLT, set ? 0.65 : 0.2 + 0.3 * k, BOLT, set ? 0.3 : 0.1);
      B.strip(B.glowBuf, x + dx * 0.5, y + dy * 0.5, x + dx * far, y + dy * far, set ? 0.16 : 0.08, BOLT, set ? 0.9 : 0.5, BOLT, 0.2);
    } else if (b.arch[i] === ARCH.drummer && drumming(w, i)) {
      drums = true;
      for (let q = 0; q < 2; q++) {
        const p = ((f.t * BEATS + q) % 2) / 2;
        B.circle(B.tintBuf, x, y, 0.8 + (JOBS.drumReach - 0.8) * p, 0.22, DRUM, 0.6 * (1 - p) ** 1.5);
      }
    }
  }
  if (drums) for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!driven(w, i)) continue;
    const [x, y] = at(i), p = (f.t * BEATS) % 1;
    B.circle(B.tintBuf, x, y, b.r[i] + 0.3, 0.12, DRUM, 0.85 - 0.5 * p);
  }
  for (let j = 0; j < MAX_MISSILES; j++) {
    if (!inFlight(w, j) || m.type[j] !== MISSILE.pot) continue;
    const u = potGone(w, j, f.alpha), x = m.x[j] + (m.vx[j] * f.alpha) / 60, y = m.y[j] + (m.vy[j] * f.alpha) / 60;
    const h = ground(x, y) + potHigh(u), back = Math.max(0, u - 0.14), s = m.arcR[j] / 60;
    mark(B, m.tx[j], m.ty[j], ARCHETYPES[ARCH.firepot].lob!.radius, u, 0.95);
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

/** Where a pot lands: the ring it will burn, filling as it comes down. */
function mark(B: Batch, x: number, y: number, r: number, fill: number, a: number): void {
  B.ring(B.tintBuf, x, y, 0, r * fill, POT, 0.25 * a, POT, 0.5 * a);
  B.circle(B.tintBuf, x, y, r, 0.14, POT, a);
}
