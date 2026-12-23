/**
 * The glass coming back along the opening's battery, once Fire has lit the crystal and the lotuses are lit again: from
 * the shield line's east end it runs west, pane by pane, over the gorge, and stops at the `glass-end` marker, the last
 * pylon its crystal feeds. The next one west belongs to a well that has gone dark. It is one growing segment in the wall pool on each
 * side of the ravine, from the line's east end to the pylon on the near brink and from the one on the far brink on (its
 * front crosses the water at the same pace with nothing standing there). They are the academy's (TERRAIN), so the glass stops enemies and their shots and lets the party's side through, as before the breach.
 *
 * Raiders who slipped in with the last fight and were looting the stores by the west gate see it closing and bolt along
 * it for the bridge. They harm nobody, and are no part of the fight; one that is hit turns and fights like any other goblin.
 *
 * Its clock is the repair's (battery.wellT[2]): where the front is follows from it alone, so nothing else is kept but
 * what each raider is doing (battery.raid).
 * why: code/2026-12-22-glass-returns
 */
import { ARCH } from './archetypes';
import { siteOf } from './battery';
import { WALL } from './compile';
import { T } from './config';
import { EL, N_EL } from './elements';
import { len } from './geom';
import type { RoomDef } from './room';
import { spawnEnemy } from './spawn';
import { EV, KIND, MAX_SEATS, MAX_WALLS, TERRAIN, alive, type World } from './world';

export const GLASS = {
  /** s after Fire lights the crystal: the lotuses have lit (WELL.relit), and a beat. */
  from: 5.2,
  /** u/s along the battery, about twice a walk, so a party coming up from the well still sees it pass; then u/s away over the gorge. */
  pace: 8, away: 12,
  /** The share of each pane's run that comes as a rush at the start of it (0: an even pace). */
  rush: 0.6,
  /** u between two pylons, about: the panes (view3d/shield-line.ts spaces the pylons the same way). */
  pane: 10,
} as const;

export const RAID = {
  /** Raiders for one or two wizards, and for more. */
  few: 3, many: 4,
  /** How many times a goblin's pace they run. */
  haste: 2.1,
  /** u: how near the glass's front comes before they all bolt; or a wizard, once it runs. */
  startle: 13, shy: 7,
  /** u: how far from every wizard one that has got away vanishes; how near one that has followed it all the way is when it turns and fights. */
  gone: 32, cornered: 12,
  hpMult: 0.65,
} as const;

/** battery.raid: no raider; LOOT to RUN - 1, at loot spot raid - LOOT; from RUN on, running to waypoint raid - RUN. */
const NONE = 0, LOOT = 1, RUN = LOOT + RAID.many;

/** Panes along the battery's own line (the view's pylons stand at their ends). */
export const panesOf = (def: RoomDef): number => { const [l, r] = siteOf(def).gate; return Math.round((r - l) / GLASS.pane); };

/** Where the glass stops, or undefined in a battery whose glass never comes back (its own room). */
const endOf = (def: RoomDef) => (siteOf(def).lotus ? siteOf(def).end : undefined);

/** How far west of the line's east end the front is, `t` ticks after the crystal is lit; 0 before it starts. */
function runAt(def: RoomDef, t: number): number {
  const end = endOf(def), s = (t - T(GLASS.from)) / 60;
  if (!end || s <= 0) return 0;
  const [l, r] = siteOf(def).gate, line = r - l, n = panesOf(def), pane = line / n, along = (s * GLASS.pace) / pane, k = Math.floor(along);
  if (k >= n) return Math.min(r - end[0], line + (s - line / GLASS.pace) * GLASS.away);
  const f = along - k, eased = 1 - (1 - f) * (1 - f);
  return (k + f + (eased - f) * GLASS.rush) * pane;
}

/** Ticks after the crystal is lit at which the glass has stopped, in a battery where it comes back. */
export function glassEndAt(def: RoomDef): number {
  const end = endOf(def), [l, r] = siteOf(def).gate;
  return end ? T(GLASS.from) + T((r - l) / GLASS.pace + (l - end[0]) / GLASS.away) : Infinity;
}

/** World x of the glass's front, or undefined until it has started. */
export function glassFront(w: World): number | undefined {
  const t = w.battery ? w.battery.wellT[2] : 0;
  return t > T(GLASS.from) && endOf(w.def) ? siteOf(w.def).gate[1] - runAt(w.def, t) : undefined;
}
/** Is the glass still running west? */
export const glassRunning = (w: World): boolean => { const x = glassFront(w); return x !== undefined && x > endOf(w.def)![0] + 1e-6; };
/** Has it started, or would it have by now (in a battery with none)? The battery's fight is behind the party then. */
export const glassBack = (w: World): boolean => !!w.battery && w.battery.wellT[2] > T(GLASS.from);

const isGlass = (w: World, k: number): boolean => w.walls.type[k] === WALL.barrier && w.walls.owner[k] === TERRAIN;

/** Raises a stretch of the glass at `x`, its east end, in the first free wall slot (a party that already has Shield may hold some). */
function raise(w: World, x: number): void {
  const wl = w.walls, { wallY } = siteOf(w.def);
  const free = wl.type.indexOf(WALL.none), k = free < 0 ? MAX_WALLS - 1 : free;
  wl.type[k] = WALL.barrier; wl.owner[k] = TERRAIN; wl.born[k] = w.clock[0];
  wl.x1[k] = wl.x2[k] = x; wl.y1[k] = wl.y2[k] = wallY;
  wl.hp[k] = wl.maxHp[k] = 100; wl.charge[k] = 0;
  wl.els.fill(0, k * N_EL, (k + 1) * N_EL);
  wl.els[k * N_EL + EL.shield - 1] = 1;
}

/** One tick of the repair: the glass raised and run, the raiders off. */
export function tickGlass(w: World): void {
  const end = endOf(w.def), t = w.battery!.wellT[2], wl = w.walls;
  if (!end) return;
  if (t === T(GLASS.from)) raise(w, siteOf(w.def).gate[1]);
  const was = runAt(w.def, t - 1), now = runAt(w.def, t);
  if (now > was) {
    const { gate, wallY, brink } = siteOf(w.def), n = panesOf(w.def), pane = (gate[1] - gate[0]) / n;
    const x = gate[1] - now;
    if (brink && x < brink[0] && gate[1] - was >= brink[0]) raise(w, brink[0]);
    // each stretch runs with the front, the first no further than its brink
    for (let k = 0; k < MAX_WALLS; k++) if (isGlass(w, k)) wl.x2[k] = brink && wl.x1[k] > brink[1] ? Math.max(x, brink[1]) : x;
    const p = Math.floor(now / pane + 1e-9);
    if (p > Math.floor(was / pane + 1e-9) && p <= n) w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x: gate[1] - p * pane, y: wallY, ev: EV.glassPane });
    if (now >= gate[1] - end[0]) w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x: end[0], y: wallY, ev: EV.glassEnd });
  }
}

/**
 * The raiders: out of the westernmost gap in the treeline, making for the stores by the west gate (the `loot-spot`
 * markers) while the party fights at the well. `there`: at them already.
 */
export function sendRaiders(w: World, there = false): void {
  const { loot: spots, gaps } = siteOf(w.def), gap = gaps[0], n = w.seats.active.reduce((s, a) => s + (a ? 1 : 0), 0);
  for (let k = 0; k < Math.min(spots.length, n > 2 ? RAID.many : RAID.few); k++) {
    const [x, y] = there ? spots[k] : [gap[0] + (k - 1) * 1.6, gap[1]];
    const i = spawnEnemy(w, ARCH.swarmer, x, y, { hpMult: RAID.hpMult, face: 0.25 });
    if (i >= 0) w.battery!.raid[i] = LOOT + k;
  }
}

/** The way out: the west gate, the gorge bridge, west along the dark line, and out over the gully by the log road. */
function wayOut(def: RoomDef, k: number): [number, number] | undefined {
  const { west: gate, logs } = siteOf(def), end = endOf(def);
  if (!gate || !end || !logs) return undefined;
  return ([[gate[0] + 3, gate[1]], [end[0] + 20, gate[1]], [end[0] - 2, gate[1] - 1], [end[0] - 9, end[1] + 5], [logs[0], logs[1] + 5], [logs[0], logs[1] - 24]] as [number, number][])[k];
}

/** Which place (0 to 3) raider i holds: by its slot, so they don't run in one file. */
const abreast = (i: number): number => (i % 4) - 1.5;

/** Where raider i runs to now, or undefined when it is none or still looting (EnemyRules.restAt). */
export function raidRun(w: World, i: number): [number, number] | undefined {
  const r = w.battery ? w.battery.raid[i] : NONE;
  if (r < RUN) return undefined;
  const at = wayOut(w.def, r - RUN);
  return at && [at[0], at[1] + abreast(i) * 0.9];
}

/** The loot spot raider i rummages at, or undefined (EnemyRules.holdAt: harmless blows at the crates). */
export function raidLoot(w: World, i: number): [number, number] | undefined {
  const r = w.battery ? w.battery.raid[i] : NONE;
  if (r < LOOT || r >= RUN) return undefined;
  const [x, y] = siteOf(w.def).loot[r - LOOT];
  return [x, y];
}

/** How near the nearest wizard is to (x, y). */
function nearestWizard(w: World, x: number, y: number): number {
  let d = Infinity;
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && alive(w, i)) d = Math.min(d, len(w.bodies.x[i] - x, w.bodies.y[i] - y));
  return d;
}

/** One tick of the raiders: hit, bolting, on to the next waypoint, or gone. */
export function tickRaiders(w: World): void {
  const b = w.bodies, raid = w.battery!.raid, front = glassFront(w);
  let bolt = false;
  for (let i = MAX_SEATS; i < raid.length; i++) {
    if (!raid[i]) continue;
    if (b.kind[i] !== KIND.enemy || b.hp[i] < b.maxHp[i]) { raid[i] = NONE; b.speedMult[i] = 1; continue; } // hit: it turns and fights
    if (raid[i] < RUN) {
      if (front !== undefined && (front - b.x[i] < RAID.startle || nearestWizard(w, b.x[i], b.y[i]) < RAID.shy)) bolt = true;
      continue;
    }
    const [x, y] = raidRun(w, i)!, there = len(x - b.x[i], y - b.y[i]) < 1.2;
    if (!there) continue;
    if (wayOut(w.def, raid[i] - RUN + 1)) raid[i]++;
    else {
      const near = nearestWizard(w, b.x[i], b.y[i]);
      if (near > RAID.gone) { b.kind[i] = KIND.none; raid[i] = NONE; } else if (near < RAID.cornered) { raid[i] = NONE; b.speedMult[i] = 1; }
    }
  }
  if (bolt) for (let i = MAX_SEATS; i < raid.length; i++) if (raid[i] && raid[i] < RUN) { raid[i] = RUN; b.speedMult[i] = RAID.haste; }
}
