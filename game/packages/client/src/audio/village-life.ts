/**
 * The people of the generated lands about their day (sim villagers.ts, bystanders.ts): a bucket, a basket, two who talk, a word as one
 * turns to you, a door, a breath held as an enemy comes near. One soft thing at a time, with quiet between. Pure: it reads the sim's
 * state against the last shown step. why: design/2026-12-27-fights-and-villages-are-heard
 */
import { FOLK_DOES as DOES, KIND, MAX_SEATS, folkDoes, folkDoors, isCrowded, type World } from '@wizard-sim/sim';
import { composeFolk, type FolkSound } from './recipes';
import type { Beat } from './set-pieces';
import type { Rand } from './variation';

export const VILLAGE = {
  /** u from you that somebody is heard at work, and a door. */
  hears: 17, door: 26,
  /** s from one sound of their day to the next. */
  rest: [3, 7],
  /** u from you at which who speaks speaks to you; s before anybody does so out loud again, and before two are heard talking again (there are few takes of either). */
  yours: 5.5, greets: 20, talks: 14,
  /** The least cosine between where they look and you, for it to be you they speak to. */
  faces: 0.9,
  /** s before a breath is heard held again. */
  hush: 6,
} as const;

/** What is heard of what somebody does: at a home of their own it is the graves and the barrel, in a village a basket and a bucket. */
const JOB = (does: number, village: boolean): FolkSound | undefined => (does === DOES.tends ? (village ? 'basket' : 'graves') : does === DOES.fetches ? (village ? 'bucket' : 'barrel') : does === DOES.speaks ? 'talk' : undefined);

export class VillageLife {
  private was: { does: Int8Array; doors: boolean[] } | null = null;
  private def: World['def'] | null = null;
  private quiet = 1;
  private greeted = 0;
  private hushed = 0;
  private talked = 0;
  private last = -1;

  constructor(private rand: Rand) {}

  reset(): void { this.was = null; this.def = null; this.quiet = 1; this.greeted = this.hushed = this.talked = 0; this.last = -1; }

  /** After each shown step, `dt` s after the last one. `me`: the seat it is heard by, or -1. */
  step(w: World, dt: number, me: number): Beat[] {
    if (!w.trip || !w.folk || me < 0) { this.reset(); return []; }
    if (this.def !== w.def) { this.reset(); this.def = w.def; }
    const b = w.bodies, r = this.rand, was = this.was, out: Beat[] = [], does = new Int8Array(b.kind.length).fill(-1), busy: { i: number; what: FolkSound }[] = [];
    const say = (what: FolkSound, x: number, y: number): void => { out.push({ x, y, make: () => composeFolk(what, r) }); };
    this.quiet -= dt; this.greeted -= dt; this.hushed -= dt; this.talked -= dt;
    for (let i = MAX_SEATS; i < b.kind.length; i++) {
      if (b.kind[i] !== KIND.ally) continue;
      const far = Math.hypot(b.x[i] - b.x[me], b.y[i] - b.y[me]), now = far < VILLAGE.hears ? folkDoes(w, i)?.does : undefined;
      if (now === undefined) continue;
      does[i] = now;
      const fresh = was !== null && was.does[i] >= 0 && was.does[i] !== now;
      if (fresh && (now === DOES.cowers || now === DOES.runs) && this.hushed <= 0) { this.hushed = VILLAGE.hush; say('hush', b.x[i], b.y[i]); }
      const dx = b.x[me] - b.x[i], dy = b.y[me] - b.y[i], a = b.face[i] * 2 * Math.PI, yours = far < VILLAGE.yours && dx * Math.cos(a) + dy * Math.sin(a) > VILLAGE.faces * far && (now === DOES.speaks || now === DOES.points || now === DOES.gives);
      if (yours) { if (fresh && this.greeted <= 0) { this.greeted = VILLAGE.greets; say('greet', b.x[i], b.y[i]); } continue; }
      const what = JOB(now, isCrowded(w, i));
      if (what && (what !== 'talk' || this.talked <= 0)) busy.push({ i, what });
    }
    const doors = folkDoors(w);
    if (was) doors.forEach((d, n) => { if (n < was.doors.length && d.open !== was.doors[n] && Math.hypot(d.x - b.x[me], d.y - b.y[me]) < VILLAGE.door) say(d.open ? 'door-open' : 'door-shut', d.x, d.y); });
    if (this.quiet <= 0) {
      this.quiet = VILLAGE.rest[0] + (VILLAGE.rest[1] - VILLAGE.rest[0]) * r();
      const others = busy.length > 1 ? busy.filter((q) => q.i !== this.last) : busy, one = others[Math.floor(r() * others.length)];
      if (one) { this.last = one.i; if (one.what === 'talk') this.talked = VILLAGE.talks; say(one.what, b.x[one.i], b.y[one.i]); }
    }
    this.was = { does, doors: doors.map((d) => d.open) };
    return out;
  }
}
