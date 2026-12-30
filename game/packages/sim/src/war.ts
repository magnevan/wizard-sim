/**
 * "The war" on its land (land-tales.ts `war`): the last fight of sledge.ts on the slope before the small fort. Whoever the party has beaten
 * elsewhere is missing from the warlord's army. The wagon and its people are laid out only while somebody is near.
 * why: design/2026-12-29-the-war, code/2026-12-29-a-fight-room-on-a-land
 */
import { bucketForgets, bucketRest, newBuckets, tickBuckets, type BucketJob } from './buckets';
import { marker } from './folk';
import { len } from './geom';
import type { Mode, Rest } from './mode';
import { markerOf } from './room';
import { SLEDGE_DEEDS, SLEDGE_PHASE, blowsAtIce, friendPost, isLord, lordShut, lordTakes, newSledge, sledgeAgain, sledgeForgets, sledgeOn, sledgeRest, sledgeSleeps, tickSledge, warNow, type Army, type SledgeSite } from './sledge';
import { SLEDGE_ROOM } from './sledge-room';
import { STOPS, STOP_PHASE, STOP_SLOTS } from './trip-stops';
import { inTarn, tickTarn } from './tarn';
import { EV, MAX_SEATS, alive, type World } from './world';

/** u from the slope's middle that somebody has to be for the wagon to stand there, and for its fight to be theirs. */
export const WAR = { near: 74, fights: 56 } as const;
export const inWar = (w: World): boolean => !!w.sledge && !!w.trip && !!marker(w, 'tale-war');
const beaten = (w: World, id: string): boolean => w.trip!.stops[STOPS.findIndex((s) => s.id === id) * STOP_SLOTS] === STOP_PHASE.won;
/** Is this stop on the land at all? One that isn't there helps nobody. */
const waits = (w: World, id: string): boolean => !!markerOf(w.def, STOPS.find((s) => s.id === id)!.at) && !beaten(w, id);
/** What each place the party has been to changes at the fort. */
export function armyNow(w: World): Army {
  return {
    line: beaten(w, 'drill') ? -2 : 0, archers: beaten(w, 'crossfire') ? -1 : 0, pots: waits(w, 'potmakers') ? 1 : 0, carts: waits(w, 'overlook') ? 1 : 0,
    lot: beaten(w, 'straw') ? -1 : 0, rest: beaten(w, 'callers') ? 1.5 : 1, buckets: beaten(w, 'waterhole') ? 0.5 : 1, friends: (beaten(w, 'patrol') ? 2 : 0) + (beaten(w, 'bridge') ? 2 : 0),
  };
}

let found: { def: World['def']; site: SledgeSite } | null = null;
export function warSite(w: World): SledgeSite {
  if (found?.def !== w.def) {
    const m = (id: string): { x: number; y: number } => markerOf(w.def, id)!;
    found = { def: w.def, site: { top: m('sledge-top'), gate: m('sledge-gate'), holes: [m('hole-0'), m('hole-1')], ways: [0, 1, 2, 3].map((k) => m(`way-in-${k}`)), behind: m('fort-yard'), gateHalf: SLEDGE_ROOM.gateHalf, army: armyNow } };
  }
  return found.site;
}
/** Is somebody within `d` u of the slope's middle? */
function bySlope(w: World, d: number): boolean {
  const { top, gate } = warSite(w), b = w.bodies;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && len(b.x[s] - top.x, b.y[s] - (top.y + gate.y) / 2) < d) return true;
  return false;
}
/** Is this fight, its words and its hints anything to one of these seats? In the test room it is to all. */
export const nearWar = (w: World, seats: readonly number[]): boolean => {
  if (!w.sledge || !w.trip) return !!w.sledge;
  const { top, gate } = warSite(w), b = w.bodies;
  return seats.some((s) => len(b.x[s] - top.x, b.y[s] - (top.y + gate.y) / 2) < WAR.near);
};
/** How the fort's stop stands (STOP_PHASE), by its fight. */
export function fortPhase(w: World): number {
  const p = warNow(w)!.phase;
  return p === SLEDGE_PHASE.won ? STOP_PHASE.won : sledgeOn(w) ? STOP_PHASE.fight : bySlope(w, WAR.near) ? STOP_PHASE.laid : STOP_PHASE.ahead;
}
/** Would somebody at a point be in the wagon's fight? */
export function fortFight(w: World, x: number, y: number): boolean {
  if (!inWar(w) || !sledgeOn(w)) return false;
  const { top, gate } = warSite(w);
  return len(x - top.x, y - (top.y + gate.y) / 2) < WAR.fights;
}
/** Everybody was down there: the round begins again. */
export const warAgain = (w: World): void => { if (inWar(w)) sledgeAgain(w, warSite(w)); };

/** u from a wizard that a goblin at the water hole brings them his bucket; else he fills the tubs on the sled. */
const SOAKS = 13;
let dips: { def: World['def']; job: BucketJob | null } | null = null;
/** The goblins who fetch water for the wagon (stop `waterhole`): out of two holes in the ice, to a tub each, or at whoever comes near. */
function dipJob(w: World): BucketJob | null {
  if (dips?.def !== w.def) {
    const [a, b, t0, t1] = ['waterhole-dip-0', 'waterhole-dip-1', 'waterhole-tub-0', 'waterhole-tub-1'].map((id) => markerOf(w.def, id)), k = STOPS.findIndex((s) => s.id === 'waterhole') + 1;
    dips = { def: w.def, job: a && b && t0 && t1 ? {
      wells: [a, b], mine: (v, i) => v.trip!.stop[i] === k,
      to: (v, i) => {
        const q = v.bodies; let s = -1, d: number = SOAKS;
        for (let n = 0; n < MAX_SEATS; n++) if (v.seats.active[n] && alive(v, n) && !q.downed[n]) { const e = len(q.x[n] - q.x[i], q.y[n] - q.y[i]); if (e < d) { d = e; s = n; } }
        // (at a wizard he throws it before he is there: buckets.ts)
        if (s >= 0) return { x: q.x[s], y: q.y[s], fx: q.x[s], fy: q.y[s] };
        const m = i % 2 ? t0 : t1;
        return { x: m.x, y: m.y + 1.6, fx: m.x, fy: m.y };
      },
      poured: (v, i) => { v.events.push({ tick: v.clock[0], kind: 'note', who: i, x: v.bodies.x[i], y: v.bodies.y[i], ev: EV.bucket, amount: 1 }); },
    } : null };
  }
  return dips.job;
}

const dipRest = (w: World, i: number): Rest | undefined => { const job = dipJob(w); return job ? bucketRest(w, i, job) : undefined; };

/** A road that may have the war on it. */
export function withWar(m: Mode): Mode {
  const here = (w: World): boolean => !!markerOf(w.def, 'tale-war') && !!markerOf(w.def, 'sledge-top');
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (here(w)) { w.sledge = newSledge(); w.buckets = newBuckets(); sledgeSleeps(w, warSite(w)); } },
    director: (w) => { m.director(w); if (w.sledge) { if (sledgeOn(w) || bySlope(w, WAR.near)) tickSledge(w, warSite(w)); else sledgeSleeps(w, warSite(w)); const job = dipJob(w); if (job) tickBuckets(w, job); tickTarn(w); } },
    brittle: (w, c) => (!!w.sledge && inTarn(w, c)) || (m.brittle?.(w, c) ?? false),
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.sledge ? [w.sledge] : []), ...(w.buckets ? [w.buckets] : [])],
    deeds: (w) => [...(m.deeds?.(w) ?? []), ...(w.sledge ? [SLEDGE_DEEDS] : [])],
    share: (w, i, src, els, at, scale, spell) => lordTakes(w, i, src) * (m.share?.(w, i, src, els, at, scale, spell) ?? 1),
    unhurt: (w, i) => (i >= MAX_SEATS && lordShut(w, i)) || (m.unhurt?.(w, i) ?? false),
    struck: (w, src, t, o) => blowsAtIce(w, src, t, o) ?? m.struck?.(w, src, t, o),
    noFreeze: (w, i) => isLord(w, i) || (m.noFreeze?.(w, i) ?? false),
    spares: (w, i) => isLord(w, i) || (m.spares?.(w, i) ?? false),
    planted: (w, i) => isLord(w, i) || (m.planted?.(w, i) ?? false),
    onSpawn: (w, i) => { m.onSpawn?.(w, i); if (w.sledge) { sledgeForgets(w, i); bucketForgets(w, i); } },
    enemies: { ...m.enemies, restAt: (w, i) => (w.sledge ? sledgeRest(w, warSite(w), i) ?? dipRest(w, i) : undefined) ?? m.enemies?.restAt?.(w, i), allyPost: (w, i) => (w.sledge ? friendPost(w, warSite(w), i) : undefined) ?? m.enemies?.allyPost?.(w, i) },
  };
}
