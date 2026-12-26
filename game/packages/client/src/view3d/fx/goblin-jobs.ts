/**
 * What the goblins with a job (sim jobs.ts) show on the ground and in the air, so you can answer them: the horn blower's call
 * as it swells and is heard, where a fire pot will land, the drum's beat and whom it drives on, and the great crossbow's line.
 * All of it follows from the world as it is, so a rewind draws it right.
 */
import {
  AI, ARCH, ARCHETYPES, JOBS, KIND, MAX_BODIES, MAX_MISSILES, MAX_SEATS, MISSILE, clipRay, driven, drumming, type World,
} from '@wizard-sim/sim';
import * as THREE from 'three';
import { inFlight } from './from-sim';
import type { SpellLights } from './lights';
import type { Batch, RGB } from './standins-batch';

const TAU = Math.PI * 2;
const lin = (hex: string): RGB => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const HORN: RGB = lin('#ffae1a'), HORN_DARK: RGB = lin('#5a2c04'), POT: RGB = lin('#ff7a2a'), BOLT: RGB = lin('#ff3a3a'), DRUM: RGB = lin('#7d2fa8'), CLAY: RGB = lin('#8a4a2c');
const FLAME: RGB = lin('#ffc04a'), EMBER: RGB = lin('#ff6a1a');
/** s the ring runs out over the ground once a horn has been heard, and how far, u. */
const HEARD = { secs: 1.1, reach: 14 };
/** Beats a second, as the drummer's clip strikes them; how high the top of a pot's flight is, u. */
const BEATS = 2, POT_TOP = 3.4, HAND = 1.5;

export interface JobsFrame { t: number; alpha: number; lights?: SpellLights | null }

export function drawJobs(B: Batch, w: World, f: JobsFrame, ground: (x: number, y: number) => number, at: (i: number) => [number, number]): void {
  const b = w.bodies, m = w.missiles;
  let drums = false;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.enemy || b.arch[i] < ARCH.hornblower) continue;
    const a = ARCHETYPES[b.arch[i]], [x, y] = at(i), age = (b.aiT[i] + f.alpha) / 60, k = Math.min(1, age / a.windup), up = b.ai[i] === AI.windup;
    if (b.arch[i] === ARCH.hornblower) {
      if (up) {
        // a dial that fills as the call swells, and the call itself going out over the ground and round his head
        B.circle(B.tintBuf, x, y, 1.15, 0.36, HORN_DARK, 0.8);
        B.circle(B.tintBuf, x, y, 1.15, 0.22, HORN, 0.95, -Math.PI / 2, -Math.PI / 2 + TAU * k);
        for (let q = 0; q < 2; q++) {
          const p = (f.t * 0.8 + q / 2) % 1;
          const r = 1.2 + p * (2 + 2.6 * k), c = (1 - p) * (0.35 + 0.65 * k);
          B.circle(B.tintBuf, x, y, r, 0.36, HORN_DARK, 0.75 * c); // (a dark edge, or gold is lost on pale stone)
          B.circle(B.tintBuf, x, y, r, 0.2, HORN, c);
          B.band(B.glowBuf, x, ground(x, y) + 2 + p * 0.9, y, 0.35 + 0.8 * p, ground(x, y) + 2.12 + p * 0.9, HORN, 0.75 * (1 - p), 0.75 * (1 - p));
        }
        f.lights?.add(x, ground(x, y) + 2, y, new THREE.Color(...HORN), 1.5 + 2 * k, 5);
      } else if (b.ai[i] === AI.cooldown && age < HEARD.secs && b.slamX[i] > 0) {
        const p = age / HEARD.secs;
        B.circle(B.tintBuf, x, y, 1 + HEARD.reach * p, 0.6 + 0.5 * p, HORN_DARK, 0.75 * (1 - p));
        B.circle(B.tintBuf, x, y, 1 + HEARD.reach * p, 0.32 + 0.4 * p, HORN, 0.95 * (1 - p));
        B.circle(B.tintBuf, x, y, 1 + HEARD.reach * p * 0.8, 0.25, HORN, 0.7 * (1 - p));
      }
    } else if (b.arch[i] === ARCH.firepot && up) mark(B, b.lockX[i], b.lockY[i], a.lob!.radius, 0.35 * k, 0.5 + 0.3 * k);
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
    const u = Math.min(1, Math.max(0, 1 - (m.life[j] - f.alpha) / m.arcR[j])), x = m.x[j] + (m.vx[j] * f.alpha) / 60, y = m.y[j] + (m.vy[j] * f.alpha) / 60;
    const high = (v: number): number => HAND * (1 - v) + 0.2 + 4 * POT_TOP * v * (1 - v), h = ground(x, y) + high(u), back = Math.max(0, u - 0.14), s = m.arcR[j] / 60;
    mark(B, m.tx[j], m.ty[j], ARCHETYPES[ARCH.firepot].lob!.radius, u, 0.95);
    B.ring(B.tintBuf, x, y, 0, 0.42, HORN_DARK, 0.55, HORN_DARK, 0);
    B.ball(x, h, y, 0.27, CLAY, true, undefined, 1, f.t * 8 + j);
    const bx = x - m.vx[j] * (u - back) * s, by = y - m.vy[j] * (u - back) * s;
    B.ribbon(B.glowBuf, [[x, h + 0.15, y], [(x + bx) / 2, ground(x, y) + high((u + back) / 2) + 0.2, (y + by) / 2], [bx, ground(bx, by) + high(back) + 0.25, by]], 0.3, EMBER, 0.95, EMBER, 0, 0.05);
    B.blob(B.tintBuf, x, h + 0.22, y, 0.34, EMBER, 0.9, 0.2);
    B.blob(B.glowBuf, x, h + 0.24, y, 0.22, FLAME, 1);
    f.lights?.add(x, h, y, new THREE.Color(...EMBER), 3, 5);
  }
}

/** Where a pot lands: the ring it will burn, filling as it comes down. */
function mark(B: Batch, x: number, y: number, r: number, fill: number, a: number): void {
  B.ring(B.tintBuf, x, y, 0, r * fill, POT, 0.25 * a, POT, 0.5 * a);
  B.circle(B.tintBuf, x, y, r, 0.14, POT, a);
}
