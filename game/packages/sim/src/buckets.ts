/**
 * Goblins with buckets ("The war"): one fills his bucket at a hole in the ice, carries it to where it is wanted and pours it out there.
 * He strikes nobody. But whoever stands close to a full bucket gets it in the face: soaked, chilled and pushed back. He is always wet
 * himself, so Lightning jumps to him and Cold freezes him where he stands.
 *
 * What the water is for is the fight's: it says where the holes are, where a full bucket goes, and what happens once it is poured (`BucketJob`).
 * A mode that has them puts newBuckets() on w.buckets in its `state` and in its `pools`, asks bucketRest from `enemies.restAt`, and calls tickBuckets once a tick.
 */
import { ARCH } from './archetypes';
import { T } from './config';
import { EL } from './elements';
import { strike } from './enemies';
import { canAct } from './cast';
import { len } from './geom';
import { addChill, addSoak, drench } from './hit';
import type { Rest } from './mode';
import { atan2Turns } from './trig';
import { EV, KIND, MAX_BODIES, MAX_SEATS, alive, type World } from './world';

export const BUCKET = {
  /** s to fill it, to pour it out, and to throw it in somebody's face. */
  fills: 1.1, pours: 0.9, throws: 0.6,
  /** u between him and a wizard that he throws it from, and how much further the water still reaches. */
  near: 1.6, splash: 0.9,
  /** What that does: damage, push (u/s), and in runes how wet and how cold. */
  hurts: 4, shoves: 7, soaks: 1.6, chills: 0.9,
  /** u from a spot that counts as there, and the share of his pace that he has with a full one. */
  at: 1.1, full: 0.8,
} as const;
export const BUCKET_DOES = { walks: 0, fills: 1, pours: 2, throws: 3 } as const;
interface Spot { readonly x: number; readonly y: number }
export interface BucketJob {
  readonly wells: readonly Spot[];
  /** Is goblin i one of this fight's? Another may have some of its own. */
  mine(w: World, i: number): boolean;
  /** Where goblin i carries his full bucket, and what he turns to there; null: nowhere now, he waits. */
  to(w: World, i: number): { x: number; y: number; fx: number; fy: number } | null;
  poured(w: World, i: number): void;
}
/** Per body: whether his is full, what he does, and for how many ticks. */
const Q = { full: 0, does: 1, t: 2, size: 3 } as const;
export interface Buckets { n: Int32Array }
export const newBuckets = (): Buckets => ({ n: new Int32Array(MAX_BODIES * Q.size) });

export const isBucketer = (w: World, i: number): boolean => i >= MAX_SEATS && w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.bucketer;
export interface BucketNow { full: boolean; does: number; /** 0 to 1. */ t: number }
export function bucketNow(w: World, i: number): BucketNow {
  const n = w.buckets!.n, s = i * Q.size, does = n[s + Q.does], of = does === BUCKET_DOES.fills ? BUCKET.fills : does === BUCKET_DOES.pours ? BUCKET.pours : BUCKET.throws;
  return { full: !!n[s + Q.full], does, t: does ? n[s + Q.t] / T(of) : 0 };
}
/** Body i's slot has somebody new in it. */
export function bucketForgets(w: World, i: number): void { w.buckets?.n.fill(0, i * Q.size, (i + 1) * Q.size); }

/** His hole in the ice: they share them out, so that they come from more than one side. */
const wellFor = (w: World, i: number, job: BucketJob): Spot => { let k = 0; for (let q = MAX_SEATS; q < i; q++) if (isBucketer(w, q) && w.bodies.hp[q] > 0 && job.mine(w, q)) k++; return job.wells[k % job.wells.length]; };
/** Where goblin i goes now. */
export function bucketRest(w: World, i: number, job: BucketJob): Rest | undefined {
  if (!w.buckets || !isBucketer(w, i) || !job.mine(w, i)) return undefined;
  const n = w.buckets.n, s = i * Q.size, b = w.bodies;
  if (n[s + Q.does]) return [b.x[i], b.y[i]];
  if (!n[s + Q.full]) { const p = wellFor(w, i, job); return [p.x + ((i % 3) - 1) * 1, p.y + 0.6]; }
  const to = job.to(w, i);
  return to ? [to.x, to.y, BUCKET.full] : [b.x[i], b.y[i]];
}

/** The nearest wizard on their feet to him within `reach` u of his edge, or -1. */
function closeBy(w: World, i: number, reach: number): number {
  const b = w.bodies;
  let best = -1, bd = reach;
  for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard && alive(w, s) && !b.downed[s]) { const d = len(b.x[s] - b.x[i], b.y[s] - b.y[i]) - b.r[s] - b.r[i]; if (d < bd) { bd = d; best = s; } }
  return best;
}

export function tickBuckets(w: World, job: BucketJob): void {
  const n = w.buckets!.n, b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!isBucketer(w, i) || !job.mine(w, i)) continue;
    const s = i * Q.size;
    if (!b.burn[i]) drench(w, i);
    if (b.hp[i] <= 0) continue;
    if (!canAct(w, i)) { n[s + Q.does] = n[s + Q.t] = 0; continue; }
    const does = n[s + Q.does], face = (x: number, y: number): void => { if (len(x - b.x[i], y - b.y[i]) > 0.05) b.face[i] = atan2Turns(y - b.y[i], x - b.x[i]); };
    if (!does) {
      if (n[s + Q.full]) {
        const by = closeBy(w, i, BUCKET.near), to = job.to(w, i);
        if (by >= 0) { n[s + Q.does] = BUCKET_DOES.throws; n[s + Q.t] = 0; face(b.x[by], b.y[by]); }
        else if (to && len(to.x - b.x[i], to.y - b.y[i]) < BUCKET.at) { n[s + Q.does] = BUCKET_DOES.pours; n[s + Q.t] = 0; face(to.fx, to.fy); }
      } else { const p = wellFor(w, i, job); if (len(p.x - b.x[i], p.y - b.y[i]) < BUCKET.at + 1) { n[s + Q.does] = BUCKET_DOES.fills; n[s + Q.t] = 0; face(p.x, p.y); } }
      continue;
    }
    n[s + Q.t]++;
    if (does === BUCKET_DOES.fills) { if (n[s + Q.t] >= T(BUCKET.fills)) { n[s + Q.full] = 1; n[s + Q.does] = 0; } continue; }
    if (does === BUCKET_DOES.pours) {
      const to = job.to(w, i);
      if (!to || len(to.x - b.x[i], to.y - b.y[i]) > BUCKET.at + 1) { n[s + Q.does] = 0; continue; } // (it has gone from him)
      if (n[s + Q.t] >= T(BUCKET.pours)) { n[s + Q.full] = n[s + Q.does] = 0; job.poured(w, i); }
      continue;
    }
    if (n[s + Q.t] < T(BUCKET.throws)) continue;
    n[s + Q.full] = n[s + Q.does] = 0;
    const by = closeBy(w, i, BUCKET.near + BUCKET.splash);
    w.events.push({ tick: w.clock[0], kind: 'note', who: i, x: b.x[i], y: b.y[i], ev: EV.bucket });
    if (by < 0) continue;
    const dx = b.x[by] - b.x[i], dy = b.y[by] - b.y[i], d = len(dx, dy) || 1;
    strike(w, i, by, BUCKET.hurts, BUCKET.shoves, dx / d, dy / d);
    b.burn[by] = 0; addSoak(w, by, BUCKET.soaks); addChill(w, by, BUCKET.chills);
    w.events.push({ tick: w.clock[0], kind: 'burst', who: i, x: b.x[by], y: b.y[by], amount: 0.9, look: EL.water });
  }
}
