/**
 * Steam hides you from anything that aims. Gas is Water's state of cover: an enemy outside a steam cloud can't pick a
 * target inside it, and fires (or walks) at the last spot it saw them. Your team still sees you.
 *
 * What hides a body: a fog over the fight (weather.ts), the Steam veil (Steam aura) round a wizard, a steam cloud (ZONE.steam) it stands in, and a Steam-coated
 * field between it and the enemy. Per enemy there is only a memory: who it last saw (`seenT`) and where (`seenX/Y`).
 * why: code/2026-12-21-water-states
 */
import { auraReach, auraRunes, aurasOn, wearsAura } from './auras';
import { STATUS, STRUCT } from './config';
import { EL, N_EL } from './elements';
import { len } from './geom';
import { rayHitsSeg } from './walls';
import { WALL } from './compile';
import { KIND, MAX_WALLS, MAX_ZONES, ZONE, wearers, type World } from './world';
import { workAdd } from './work';
import { fogSight, foggy } from './weather';

/** Does body t wear the Steam veil (an aura of Water and Fire runes)? */
export const steamVeil = (w: World, t: number): boolean => veilLeft(w, t) > 0;

/** Ticks left of the longest Steam veil body t wears; 0 for none. A veil is one cast: Mist and Fire from two are not steam. */
export function veilLeft(w: World, t: number): number {
  let left = 0;
  if (!wearsAura(w, t)) return left; // asked for every enemy and wizard: most wear none
  for (const k of aurasOn(w, t)) if (w.seats.aura[k] > left && auraRunes(w, k, EL.water) && auraRunes(w, k, EL.fire)) left = w.seats.aura[k];
  return left;
}

/** How far the cloud of body t's Steam veil reaches (u): it scalds that far, but an enemy has to come within the one-rune reach to see its wearer. */
export function veilReach(w: World, t: number): number {
  let r = 0;
  for (const k of aurasOn(w, t)) if (auraRunes(w, k, EL.water) && auraRunes(w, k, EL.fire)) r = Math.max(r, auraReach(w, k));
  return r;
}

/** Is wall k a Steam-coated field (a wizard's curtain of Water and Fire runes)? */
const steamField = (w: World, k: number): boolean =>
  w.walls.type[k] === WALL.curtain && w.walls.owner[k] >= 0 && w.walls.els[k * N_EL + EL.water - 1] > 0 && w.walls.els[k * N_EL + EL.fire - 1] > 0;

/** Is there any steam to hide in: a cloud, a worn Steam veil or a Steam-coated field? A view asks once a frame, before it asks about each enemy. */
export function steamAbout(w: World): boolean {
  if (foggy(w)) return true;
  for (const s of wearers(w)) if (steamVeil(w, s)) return true;
  for (let k = 0; k < MAX_ZONES; k++) if (w.zones.type[k] === ZONE.steam) return true;
  for (let k = 0; k < MAX_WALLS; k++) if (steamField(w, k)) return true;
  return false;
}

/** Can enemy i not pick out body t: t is in mist that i is outside of? Only enemies are blinded; an ally or wizard always sees. */
export function hiddenFrom(w: World, i: number, t: number): boolean {
  const b = w.bodies;
  if (b.kind[i] !== KIND.enemy || b.team[i] === b.team[t]) return false;
  const dist = len(b.x[t] - b.x[i], b.y[t] - b.y[i]);
  if (dist > fogSight(w, t) + b.r[i]) return true;
  // the veil is a cloud round the wearer: an enemy close to them sees, however wide more runes make the cloud
  if (steamVeil(w, t) && dist > STRUCT.auraRadius + b.r[i]) return true;
  const z = w.zones, zones = z.type;
  for (let k = 0; k < MAX_ZONES; k++) {
    if (zones[k] !== ZONE.steam) continue;
    if (len(b.x[t] - z.x[k], b.y[t] - z.y[k]) <= z.r[k] && len(b.x[i] - z.x[k], b.y[i] - z.y[k]) > z.r[k]) return true;
  }
  // a Steam-coated field of t's team between them
  if (dist > 1e-6) {
    const wl = w.walls, type = wl.type, dx = (b.x[t] - b.x[i]) / dist, dy = (b.y[t] - b.y[i]) / dist;
    for (let k = 0; k < MAX_WALLS; k++) {
      if (type[k] !== WALL.curtain || !steamField(w, k) || b.team[wl.owner[k]] !== b.team[t]) continue;
      const d = rayHitsSeg(b.x[i], b.y[i], dx, dy, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
      if (d >= 0 && d <= dist) return true;
    }
  }
  return false;
}

/** Counts one tick's veil checks (enemies x their candidate targets x the zone and wall slots), once per tick. */
export const veilWork = (w: World): void => workAdd('veil slots', MAX_ZONES + MAX_WALLS);

/**
 * Enemy i's view of target t this tick: the spot it aims at (and whether it sees them there), or null when it has nothing to go on. A target in sight is where it
 * is (and remembered); a hidden one the enemy saw before is where it was last seen, until the enemy is there and still blind.
 */
export function aimSpot(w: World, i: number, t: number): [number, number, boolean] | null {
  const b = w.bodies;
  if (!hiddenFrom(w, i, t)) { b.seenT[i] = t; b.seenX[i] = b.x[t]; b.seenY[i] = b.y[t]; return [b.x[t], b.y[t], true]; }
  if (b.seenT[i] !== t) return null;
  if (len(b.seenX[i] - b.x[i], b.seenY[i] - b.y[i]) <= STATUS.veilForget) { b.seenT[i] = -1; return null; } // it has been there: nobody
  return [b.seenX[i], b.seenY[i], false];
}
