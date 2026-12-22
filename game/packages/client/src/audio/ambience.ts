/**
 * What the background should be, from where the local wizard stands: each place's layers (ambience.json) by how far you are
 * from it, with the open air between them. Pure, so it runs in node for the tests; the engine plays the result
 * (engine.ts ambience). A layer two places share is one voice whose level moves, so walking between them never restarts it.
 * Read from the state each time and never from events, so a rollback or a late join can't leave the wrong one playing.
 * why: code/2026-12-22-ambience-layers
 */
import { DRUM_PHASE, DS, markerOf, wellFree, type RoomDef, type World } from '@wizard-sim/sim';
import { repairTime } from '../art/power-down';
import DATA from './ambience.json';

type Mix = Readonly<Record<string, number>>;
interface Place { at: readonly string[]; rooms?: readonly string[]; full: number; gone: number }
interface Line { room: string; through: readonly (readonly number[])[]; near: number; gone: number }
interface MixSet { between: Mix; places: Readonly<Record<PlaceName, { calm: Mix; uneasy: Mix }>>; lines: Readonly<Record<string, Mix>> }

export type PlaceName = keyof typeof DATA.places;
const PLACES = DATA.places as unknown as Readonly<Record<PlaceName, Place>>;
const LINES = Object.entries(DATA.lines) as unknown as readonly (readonly [string, Line])[];
export type SetName = keyof typeof DATA.sets;
export const SETS = Object.keys(DATA.sets) as readonly SetName[];
const MIXES = DATA.sets as unknown as Readonly<Record<SetName, MixSet>>;
/** Which of a place's two mixes: `live` by what is happening there. */
export type Mood = 'live' | 'calm' | 'uneasy';

/** Something is wrong here right now: the yard's drum has broken loose, the infirmary's well is choked, the battery's isn't repaired. The start court and courtyard have no such moment in the sim yet. */
const UNEASY: Partial<Record<PlaceName, (w: World) => boolean>> = {
  yard: (w) => !!w.drum && w.drum.state[DS.phase] > DRUM_PHASE.calm && w.drum.state[DS.phase] < DRUM_PHASE.done,
  infirmary: (w) => !!w.inf && !wellFree(w),
  battery: (w) => !!w.battery && repairTime(w) <= 0,
};

/** Every layer a set's mixes name, as `layer` or `layer@rate`. */
export function layerKeys(set: SetName): string[] {
  const s = MIXES[set];
  return [...new Set([s.between, ...Object.values(s.places).flatMap((p) => [p.calm, p.uneasy]), ...Object.values(s.lines)].flatMap((m) => Object.keys(m)))];
}
/** A key's file and playback rate. */
export function layerOf(key: string): { file: string; rate: number } {
  const [file, rate] = key.split('@');
  return { file, rate: rate ? Number(rate) : 1 };
}

/** How much slower, and so lower, every layer plays after the armillary's silence. */
export const OFF_KEY = 0.94;
export function offKey(mix: ReadonlyMap<string, number>): Map<string, number> {
  return new Map([...mix].map(([key, gain]) => { const l = layerOf(key); return [`${l.file}@${+(l.rate * OFF_KEY).toFixed(3)}`, gain]; }));
}

/** 1 inside `full`, 0 past `gone`, eased between. */
export function reach(d: number, full: number, gone: number): number {
  const t = Math.min(1, Math.max(0, (gone - d) / (gone - full)));
  return t * t * (3 - 2 * t);
}

function toLine(x: number, y: number, pts: Line['through']): number {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], dx = pts[i][0] - ax, dy = pts[i][1] - ay;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t));
  }
  return best;
}

interface Spot { name: PlaceName; place: Place; x: number; y: number }
const spots = new WeakMap<RoomDef, readonly Spot[]>();
/** The places in this room, by their markers (found once a room). */
function spotsOf(def: RoomDef): readonly Spot[] {
  let s = spots.get(def);
  if (!s) {
    s = (Object.entries(PLACES) as [PlaceName, Place][]).flatMap(([name, place]) => {
      const m = place.at.map((id) => markerOf(def, id)).find((v) => v) ?? (place.rooms?.includes(def.id) ? { x: 0, y: 0 } : undefined);
      return m ? [{ name, place, x: m.x, y: m.y }] : [];
    });
    spots.set(def, s);
  }
  return s;
}

/** Each layer's level for ears at (x, y). Empty in a room with none of the places: the test rooms stay silent. */
export function ambienceAt(w: World, x: number, y: number, set: SetName, mood: Mood = 'live'): Map<string, number> {
  const out = new Map<string, number>(), here = spotsOf(w.def), mixes = MIXES[set];
  if (!here.length) return out;
  const add = (mix: Mix, k: number) => { if (k > 0.001) for (const id in mix) out.set(id, (out.get(id) ?? 0) + mix[id] * k); };
  const near = here.map((s) => reach(Math.hypot(x - s.x, y - s.y), s.place.full, s.place.gone));
  const sum = near.reduce((a, v) => a + v, 0), share = Math.max(1, sum);
  here.forEach((s, i) => add(mixes.places[s.name][mood !== 'live' ? mood : UNEASY[s.name]?.(w) ? 'uneasy' : 'calm'], near[i] / share));
  add(mixes.between, 1 - Math.min(1, sum));
  for (const [name, l] of LINES) if (l.room === w.def.id) add(mixes.lines[name], reach(toLine(x, y, l.through), l.near, l.gone));
  return out;
}
