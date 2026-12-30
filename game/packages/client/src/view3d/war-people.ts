/**
 * The warlord, the goblin who reads the letters, those with the buckets and the brutes at the ropes, as "The war" has them move
 * (sim sledge.ts, buckets.ts). A clip a model hasn't got is left out, and it stands as it would.
 */
import { ARCH, BUCKET_DOES, SLEDGE_DOES, SLEDGE_PHASE, bucketNow, isBucketer, moment, warNow, type WarNow, type World } from '@wizard-sim/sim';
import type { BodyFx } from './fx/infusion';

/** u: how high the wagon's bed is. */
export const BED = 0.7;
/** u: the beam at its back that the reader stands on. */
const BEAM = 1.66;
export const WAR_MODELS = { lord: 'war-lord', reader: 'war-reader' } as const;
/** s of their one-shot clips; `takes`: s into the moment of the third letter that he grabs it. */
const LASTS = { swing: 2, reach: 1.5, daze: 2.2, snatch: 2.6, sits: 1.2, pot: 2, reads: 4, stops: 2.4, home: 6 } as const, TAKES = 2.2;
/** s after it is won that he sits down, and that he is given his pot. */
export const SITS = 0.9, POT = 7.2;
/** He sits turned this far towards his reader (radians): straight on, his legs hide behind his boots and he seems to stand. */
export const ASIDE = 0.7;
const SOUTH = Math.PI / 2, TAU = Math.PI * 2;

const still = { lift: 0, lean: 0, away: [1, 0] as [number, number], flash: 0 };
/** Turned to the camera, from the way body i faces. */
const south = (w: World, i: number): number => ((SOUTH - w.bodies.face[i] * TAU) % TAU + TAU * 1.5) % TAU - TAU / 2;

/** What he does with his hands, and s into it: the prop on `held` goes by it (war-wagon.ts). */
export function lordDoes(w: World, more: number, q: WarNow): { move: 'swing' | 'reach' | 'daze' | 'snatch' | 'sits' | 'sat' | 'pot' | 'idle'; t: number } {
  const m = moment(w), clock = (w.clock[0] + more) / 60;
  if (m?.name === 'letterNot') { const t = m.t + more / 60 - TAKES; return t >= 0 && t < LASTS.snatch ? { move: 'snatch', t } : { move: 'idle', t: clock % 2 }; }
  if (q.phase === SLEDGE_PHASE.won) {
    // (the moment stops the fight's clock, and he sits down in it)
    const t = (q.t + more) / 60 + (m ? m.t : LASTS.home) - SITS;
    if (t < 0) return { move: 'idle', t: clock % 2 };
    if (t < LASTS.sits) return { move: 'sits', t };
    return t > POT && t < POT + LASTS.pot ? { move: 'pot', t: t - POT } : { move: 'sat', t: clock % 2 };
  }
  if (q.dazed >= 0) return { move: 'daze', t: Math.min(LASTS.daze - 1e-3, q.dazed + more / 60) };
  const move = q.phase === SLEDGE_PHASE.foot ? 'swing' : 'reach';
  return q.blow >= 0 && q.blow < LASTS[move] ? { move, t: q.blow + more / 60 } : { move: 'idle', t: clock % 2 };
}

export function warBodyFx(w: World, i: number, more: number): BodyFx | null {
  const a = w.bodies.arch[i];
  if (!w.sledge || (a !== ARCH.warlord && a !== ARCH.reader && a !== ARCH.bucketer && a !== ARCH.brute)) return null;
  const q = warNow(w)!;
  const clock = (w.clock[0] + more) / 60, m = moment(w), on = q.does !== SLEDGE_DOES.wreck ? BED : 0;
  if (i === q.lord) {
    const d = lordDoes(w, more, q);
    return { ...still, lift: on, move: d.move, t: d.t, ...(d.move === 'idle' && !on ? { walk: 'whole' as const } : {}), ...(q.phase === SLEDGE_PHASE.won || d.move === 'snatch' ? { turn: south(w, i) + (d.move === 'snatch' ? 0 : ASIDE) } : {}) };
  }
  if (i === q.reader) {
    const t = m ? m.t + more / 60 : 0, turn = m ? south(w, i) : 0;
    if (m?.name === 'letterLines' || m?.name === 'letterWagon') return { ...still, lift: on && BEAM, turn, move: 'reads', t: Math.min(t, LASTS.reads) };
    if (m?.name === 'letterNot') return t < LASTS.stops ? { ...still, turn, move: 'stops', t } : { ...still, turn, move: 'idle', t: clock % 2 };
    if (m?.name === 'letterHome') return { ...still, turn, move: 'home', t: Math.min(t, LASTS.home - 1e-3) };
    if (on && q.does === SLEDGE_DOES.slides) return { ...still, lift: on && BEAM, move: 'clings', t: clock % 1 };
    return { ...still, lift: on && BEAM, move: 'idle', t: clock % 2, walk: 'whole' };
  }
  if (isBucketer(w, i)) {
    const k = bucketNow(w, i), pours = k.does === BUCKET_DOES.pours || k.does === BUCKET_DOES.throws;
    if (k.does === BUCKET_DOES.fills) return { ...still, stoop: 0.75 * Math.sin(Math.min(1, k.t * 1.3) * Math.PI), reach: [1, 1, -0.7, 0.25], props: [] };
    // (full, he carries it before him in both hands; empty, it hangs from one)
    return k.full ? { ...still, lean: 0, stoop: pours ? 0.25 : -0.08, reach: [1, 1, pours ? 0.25 + 0.45 * Math.sin(k.t * Math.PI) : -0.25, 0.25], props: [] } : { ...still, props: [] };
  }
  // the brutes lean into the rope
  if (w.bodies.arch[i] === ARCH.brute && q.does === SLEDGE_DOES.hauled && q.haulers.includes(i)) return { ...still, stoop: 0.3, reach: [0.85, 0.85, -0.35, 0.2] };
  return null;
}
