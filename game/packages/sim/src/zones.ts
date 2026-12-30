/**
 * Zones on the floor (Place spells, fields, fuses): spawning them and their per-tick update.
 */
import { ARMS, SHAPES, SURFACE, T } from './config';
import { compile } from './compile';
import { EL, N_EL } from './elements';
import { len } from './geom';
import { douse, drench, tryFreeze } from './hit';
import { EV, MAX_ZONES, ZONE, alive, type World } from './world';
import { flagsOf, hit, hitOpts, modId, type Payload, spellPayload, stored } from './payload';
import { burstEvent, disc } from './effects';
import { FLASH, kindle } from './blazes';
import { castOnCore } from './ice';
import { walledOff } from './indoors';
import { floorDisc, putsOut, quenchRing } from './surfaces';
import { isTear } from './enemy-magic';
import { segLen } from './walls';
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

/**
 * A puddle boils: a steam cloud at (x, y) for SURFACE.steamLife, or the cloud already there kept up. Fire on water is how steam
 * comes without a Steam rune. `wet`: the disc of water that went, for the view (EV.boil). why: code/2026-12-21-water-states
 */
export function boilPuddle(w: World, src: number, x: number, y: number, r: number, wet: { x: number; y: number; r: number }): void {
  const z = w.zones, life = T(SURFACE.steamLife);
  for (let k = 0; k < MAX_ZONES; k++) {
    if (z.type[k] === ZONE.steam && len(z.x[k] - x, z.y[k] - y) <= SURFACE.steamRadius * 0.5) { z.life[k] = Math.max(z.life[k], life); return; }
  }
  if (spawnZone(w, ZONE.steam, src, spellPayload(compile(['water', 'fire'], 'place')), x, y, r, life, 0) >= 0) {
    w.events.push({ tick: w.clock[0], kind: 'burst', ev: EV.boil, who: src, x, y, amount: r, look: EL.water, x2: wet.x, y2: wet.y, r2: wet.r });
  }
}

/** Steam condenses where Cold reaches it: the cloud becomes a short drizzle (a rain zone) in place. */
function condense(w: World, k: number): void {
  const z = w.zones;
  z.type[k] = ZONE.rain; z.life[k] = T(SURFACE.drizzleLife);
  burstEvent(w, z.owner[k], z.x[k], z.y[k], z.r[k], EL.water);
}

/** Cold or Ice landing at (x, y) with radius r condenses any steam cloud it touches into drizzle. */
export function coolSteam(w: World, x: number, y: number, r: number): void {
  const z = w.zones;
  for (let k = 0; k < MAX_ZONES; k++) if (z.type[k] === ZONE.steam && len(z.x[k] - x, z.y[k] - y) <= z.r[k] + r) condense(w, k);
}

/** Cold or Ice passing along a ray (unit d, `reach` long) condenses any steam cloud it crosses into drizzle. */
export function coolSteamAlong(w: World, ox: number, oy: number, dx: number, dy: number, reach: number): void {
  const z = w.zones;
  for (let k = 0; k < MAX_ZONES; k++) {
    if (z.type[k] === ZONE.steam && segLen(z.x[k], z.y[k], ox, oy, ox + dx * reach, oy + dy * reach) <= z.r[k]) condense(w, k);
  }
}

/** Does body i touch the zone in slot k, with no wall between? */
const inZone = (w: World, k: number, i: number): boolean => len(w.bodies.x[i] - w.zones.x[k], w.bodies.y[i] - w.zones.y[k]) <= w.zones.r[k] + w.bodies.r[i] && !walledOff(w, w.zones.x[k], w.zones.y[k], w.bodies.x[i], w.bodies.y[i]);

export function tickZones(w: World): void {
  const z = w.zones, b = w.bodies;
  workAdd('zone slots', MAX_ZONES);
  for (let k = 0; k < MAX_ZONES; k++) {
    if (!z.type[k]) continue;
    const p = stored(z.els, k, z.flags[k], z.mod[k], z.look[k]);
    if (z.type[k] === ZONE.blast || z.type[k] === ZONE.geyser) {
      if (--z.timer[k] <= 0) {
        disc(w, p, z.owner[k], z.x[k], z.y[k], z.r[k], z.scale[k], -1);
        if (z.els[k * N_EL + EL.fire - 1] && !p.heal && !p.scald) kindle(w, z.x[k], z.y[k], 1, FLASH);
        castOnCore(w, z.els, k, (px, py) => len(px - z.x[k], py - z.y[k]) <= z.r[k]);
        if (putsOut(z.els, k) && !p.scald) quenchRing(w, z.owner[k], z.x[k], z.y[k], z.r[k]);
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
        if (!alive(w, i) || isTear(w, i) || !inZone(w, k, i)) continue;
        douse(w, i); drench(w, i); tryFreeze(w, i);
      }
      if (z.life[k] % 30 === 0) floorDisc(w, z.x[k], z.y[k], z.r[k], EL.water);
      if (--z.life[k] <= 0) z.type[k] = ZONE.none;
      continue;
    }
    // Caltrops stab whoever walks through them, by how far they walked (every 0.1 s, from their walking speed).
    if (z.type[k] === ZONE.caltrops) {
      if (z.life[k] % 6 === 0) for (let i = 0; i < b.kind.length; i++) {
        if (!alive(w, i) || !inZone(w, k, i)) continue;
        const walked = len(b.vx[i], b.vy[i]) * 0.1;
        if (walked > 0.02) hit(w, i, p, hitOpts(p, z.owner[k], SHAPES.caltropPerU * walked));
      }
      if (--z.life[k] <= 0) z.type[k] = ZONE.none;
      continue;
    }
    // Lingering zones (springs, frost fog) work every half second. A steam cloud only hides (veil.ts).
    if (z.type[k] !== ZONE.steam && z.life[k] % 30 === 0) {
      for (let i = 0; i < b.kind.length; i++) {
        if (!alive(w, i) || (!inZone(w, k, i) && !w.mode.zoneReaches?.(w, k, i))) continue;
        hit(w, i, p, hitOpts(p, z.owner[k], z.type[k] === ZONE.spring ? 0.35 : 0.25));
      }
      if (z.type[k] === ZONE.frost) quenchRing(w, z.owner[k], z.x[k], z.y[k], z.r[k]); // (nothing burns in a freezing fog)
    }
    if (--z.life[k] <= 0) z.type[k] = ZONE.none;
  }
}
