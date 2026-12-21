/**
 * Zones on the floor (Place spells, fields, fuses): spawning them and their per-tick update.
 */
import { ARMS, SHAPES, T } from './config';
import { EL, N_EL } from './elements';
import { len } from './geom';
import { drench, tryFreeze } from './hit';
import { MAX_ZONES, ZONE, alive, type World } from './world';
import { flagsOf, hit, hitOpts, modId, type Payload, stored } from './payload';
import { burstEvent, disc } from './effects';
import { floorDisc } from './surfaces';
import { workAdd } from './work';

export function spawnZone(w: World, type: number, src: number, p: Payload, x: number, y: number, r: number, life: number, timer: number): number {
  const z = w.zones;
  for (let k = 0; k < MAX_ZONES; k++) {
    if (z.type[k]) continue;
    z.type[k] = type; z.owner[k] = src; z.x[k] = x; z.y[k] = y; z.r[k] = r; z.life[k] = life; z.timer[k] = timer; z.scale[k] = 1;
    z.flags[k] = flagsOf(p); z.mod[k] = modId(p.mod); z.look[k] = p.look;
    z.els.set(p.counts.subarray(p.at * N_EL, p.at * N_EL + N_EL), k * N_EL);
    return k;
  }
  return -1;
}

export function tickZones(w: World): void {
  const z = w.zones, b = w.bodies;
  workAdd('zone slots', MAX_ZONES);
  for (let k = 0; k < MAX_ZONES; k++) {
    if (!z.type[k]) continue;
    const p = stored(z.els, k, z.flags[k], z.mod[k], z.look[k]);
    if (z.type[k] === ZONE.blast || z.type[k] === ZONE.geyser) {
      if (--z.timer[k] <= 0) {
        disc(w, p, z.owner[k], z.x[k], z.y[k], z.r[k], z.scale[k] * (z.type[k] === ZONE.geyser ? SHAPES.geyserPower : 1), -1);
        burstEvent(w, z.owner[k], z.x[k], z.y[k], z.r[k], p.look);
        z.type[k] = ZONE.none;
      }
      continue;
    }
    // Hail (the Ice bow's Special): its circle shows for the fuse, then icicles fall on everyone in it in pulses.
    if (z.type[k] === ZONE.hail) {
      if (z.timer[k] > 0) { z.timer[k]--; continue; }
      const every = Math.max(1, Math.round(T(ARMS.hailFall) / ARMS.hailPulses));
      if (z.life[k] % every === 0) disc(w, p, z.owner[k], z.x[k], z.y[k], z.r[k], z.scale[k], -1);
      if (--z.life[k] <= 0) z.type[k] = ZONE.none;
      continue;
    }
    if (z.type[k] === ZONE.rain) {
      // Rain soaks through and douses whoever is under it every tick, without damage (the spell's other elements and
      // Water's own hit land once, when it falls), finishes a freeze on the chilled, and keeps the puddle topped up.
      for (let i = 0; i < b.kind.length; i++) {
        if (!alive(w, i) || len(b.x[i] - z.x[k], b.y[i] - z.y[k]) > z.r[k] + b.r[i]) continue;
        b.burn[i] = 0; drench(w, i); tryFreeze(w, i);
      }
      if (z.life[k] % 30 === 0) floorDisc(w, z.x[k], z.y[k], z.r[k], EL.water);
      if (--z.life[k] <= 0) z.type[k] = ZONE.none;
      continue;
    }
    // Caltrops stab whoever walks through them, by how far they walked (every 0.1 s, from their walking speed).
    if (z.type[k] === ZONE.caltrops) {
      if (z.life[k] % 6 === 0) for (let i = 0; i < b.kind.length; i++) {
        if (!alive(w, i) || len(b.x[i] - z.x[k], b.y[i] - z.y[k]) > z.r[k] + b.r[i]) continue;
        const walked = len(b.vx[i], b.vy[i]) * 0.1;
        if (walked > 0.02) hit(w, i, p, hitOpts(p, z.owner[k], SHAPES.caltropPerU * walked));
      }
      if (--z.life[k] <= 0) z.type[k] = ZONE.none;
      continue;
    }
    // Lingering zones (springs, steam, frost fog) work every half second.
    if (z.life[k] % 30 === 0) {
      for (let i = 0; i < b.kind.length; i++) {
        if (!alive(w, i) || len(b.x[i] - z.x[k], b.y[i] - z.y[k]) > z.r[k] + b.r[i]) continue;
        hit(w, i, p, hitOpts(p, z.owner[k], z.type[k] === ZONE.spring ? 0.35 : 0.25));
      }
    }
    if (--z.life[k] <= 0) z.type[k] = ZONE.none;
  }
}
