/**
 * The oath's land away from the king's hollow, as it is heard (sim oath-land.ts): the gravestone that takes your spells for the knight in
 * the cutting, his knee before he gets up once more, a beaten knight as he takes his stone up and his steps to the hill, and the levy in
 * file with people's doors over their heads until they throw them down.
 * Pure, like the set pieces: it reads the sim's state against the last shown step. why: design/2026-12-29-the-land-stories-are-heard
 */
import { KIND, MAX_BODIES, MAX_SEATS, behindStone, bringsDoor, goesUp, inOath, oathKneels, swornBody, type World } from '@wizard-sim/sim';
import { composeDoor, composeDoorsWalk, composeKing, composeSworn } from './recipes';
import type { Beat, Hum } from './set-pieces';
import type { Listener, Rand } from './variation';

export const OATH_LAND_SOUNDS = {
  /** s at least between two blows on the gravestone, and between two doors thrown down. */
  guards: 0.3, falls: 0.12,
  /** u a knight goes between two steps, and u in one tick that is no walking. */
  stride: 1.2, jump: 1,
  /** u/s from which a file is heard walking, and u from you that it is. */
  walks: 0.3, near: 30,
} as const;
const O = OATH_LAND_SOUNDS;

interface File { x: number; y: number; n: number; pace: number }

export class OathLandSounds {
  private kneels = false;
  /** Whether each beaten knight had his stone, where he was, and u since his last step. */
  private up = new Map<number, { stone: boolean; x: number; y: number; far: number }>();
  /** Who had a door over his head, and where. */
  private doors = new Map<number, { x: number; y: number }>();
  /** Those of each stop who carry doors: their middle, how many, and how fast they have gone lately. */
  private files = new Map<number, File>();
  private rest = { guards: 0, falls: 0 };

  constructor(private rand: Rand) {}

  reset(): void { this.kneels = false; this.up.clear(); this.doors.clear(); this.files.clear(); this.rest = { guards: 0, falls: 0 }; }

  /** After each shown step, `dt` s after the last one. */
  step(w: World, dt: number): Beat[] {
    if (!inOath(w)) return [];
    const r = this.rand, b = w.bodies, out: Beat[] = [], rest = this.rest;
    rest.guards -= dt; rest.falls -= dt;
    const first = swornBody(w, 0);
    if (first >= 0 && rest.guards <= 0 && behindStone(w, first) && w.events.some((e) => e.kind === 'hit' && !e.dot && e.who === first)) { rest.guards = O.guards; out.push({ x: b.x[first], y: b.y[first], group: 'attack', make: () => composeSworn('guards', r) }); }
    const kneels = first >= 0 && oathKneels(w, first);
    if (kneels && !this.kneels) out.push({ x: b.x[first], y: b.y[first], make: () => composeKing('sets', r) });
    this.kneels = kneels;
    this.knights(w, out);
    this.levy(w, dt, out);
    return out;
  }

  private knights(w: World, out: Beat[]): void {
    const now = goesUp(w), b = w.bodies, r = this.rand;
    for (const k of this.up.keys()) if (!now.some((g) => g.k === k)) this.up.delete(k);
    for (const { k, i, carries } of now) {
      const x = b.x[i], y = b.y[i], was = this.up.get(k), d = was ? Math.hypot(x - was.x, y - was.y) : 0;
      let far = (was?.far ?? 0) + (d < O.jump ? d : 0);
      if (was && carries && !was.stone) out.push({ x, y, make: () => composeSworn('takes', r) });
      if (far > O.stride) { far = 0; out.push({ x, y, group: 'foot', make: () => composeSworn('steps', r) }); }
      this.up.set(k, { stone: carries, x, y, far });
    }
  }

  private levy(w: World, dt: number, out: Beat[]): void {
    const b = w.bodies, r = this.rand, files = new Map<number, File>();
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      const had = this.doors.get(i);
      if (!bringsDoor(w, i)) {
        if (!had) continue;
        this.doors.delete(i);
        // (one who is gone because nobody is near took his door with him)
        if ((b.kind[i] !== KIND.enemy && b.hp[i] > 0) || this.rest.falls > 0) continue;
        this.rest.falls = O.falls; out.push({ x: had.x, y: had.y, make: () => composeDoor('falls', r) });
        continue;
      }
      const x = b.x[i], y = b.y[i], k = w.trip!.stop[i], f = files.get(k) ?? { x: 0, y: 0, n: 0, pace: 0 };
      const d = had ? Math.hypot(x - had.x, y - had.y) : 0;
      f.x += x; f.y += y; f.n++; f.pace += d < O.jump ? d / dt : 0;
      files.set(k, f); this.doors.set(i, { x, y });
    }
    for (const [k, f] of files) { const was = this.files.get(k)?.pace ?? 0; f.x /= f.n; f.y /= f.n; f.pace = was + (f.pace / f.n - was) * 0.1; }
    this.files = files;
  }

  /** The files on their way, one sound for each. */
  hums(l: Listener): Hum[] {
    return [...this.files].flatMap(([k, f]): Hum[] => (f.pace > O.walks && Math.hypot(f.x - l.cx, f.y - l.cy) < O.near ? [{ id: `levy:${k}|walk`, x: f.x, y: f.y, gain: 0.7, plan: () => composeDoorsWalk(this.rand) }] : []));
  }
}
