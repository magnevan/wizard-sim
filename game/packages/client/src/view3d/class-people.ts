/** Vidar and his class, as "The evening class" has them move (sim class.ts). A clip a model hasn't got is left out, and it stands as it would. */
import { ARCH, CLASS, CLASS_PHASE, KNOWS, ROW, castNow, classNow, isVidar, moment, rodNow, rowOf, type ClassNow, type World } from '@wizard-sim/sim';
import type { BodyFx } from './fx/infusion';

export const CLASS_MODELS = { vidar: 'vidar', pupil: 'raider-hooded~pupil' } as const;
/** s of his one-shot clips, and s into them that the spell leaves him. */
const LASTS = { places: 1.3, throws: 1.3, staggers: 1, letsGo: 0.8, looks: 4.5, shouts: 3.5, breaks: 3.5 } as const, LEAVES = 0.9;
const SOUTH = Math.PI / 2, TAU = Math.PI * 2;
const still = { lift: 0, lean: 0, away: [1, 0] as [number, number], flash: 0 };
/** Turned to the camera, from the way body i faces. */
const south = (w: World, i: number): number => ((SOUTH - w.bodies.face[i] * TAU) % TAU + TAU * 1.5) % TAU - TAU / 2;

type Move = 'saws' | 'idle' | 'places' | 'throws' | 'sprays' | 'glows' | 'lets-go' | 'spent' | 'staggers' | 'looks' | 'shouts' | 'breaks' | 'kneels' | 'walk';
/** What Vidar does, and s into it: what he holds goes by it too (class-view.ts). */
export function vidarDoes(w: World, q: ClassNow, more: number): { move: Move; t: number } {
  const m = moment(w), clock = (w.clock[0] + more) / 60, extra = more / 60;
  if (m?.name === 'slides') return { move: 'looks', t: Math.min(LASTS.looks, m.t + extra) };
  if (m?.name === 'runs') return { move: 'shouts', t: Math.min(LASTS.shouts, m.t + extra) };
  if (m?.name === 'staffBreaks') return { move: 'breaks', t: Math.min(LASTS.breaks, m.t + extra) };
  if (q.phase === CLASS_PHASE.won) return { move: 'kneels', t: clock % 2 };
  if (q.phase === CLASS_PHASE.all) {
    if (q.does === KNOWS.rocks) return { move: 'throws', t: Math.max(0, (q.doesT % CLASS.all.every) + LEAVES - CLASS.all.every + extra) };
    if (q.does === KNOWS.chalk) return { move: 'places', t: Math.min(LASTS.places, q.doesT + extra) };
    if (q.does === KNOWS.glow) return { move: 'glows', t: q.doesT + extra };
    if (q.does === KNOWS.spent) return q.doesT < LASTS.letsGo ? { move: 'lets-go', t: q.doesT + extra } : { move: 'spent', t: clock % 2 };
    return { move: 'idle', t: clock % 2 };
  }
  if (q.shield) return { move: 'saws', t: clock % 2 };
  if (!q.self) return { move: 'idle', t: clock % 2 };
  if (q.self === ROW.cold) return { move: 'sprays', t: clock % 1 };
  return { move: q.self === ROW.water ? 'places' : 'throws', t: Math.max(0, q.selfT + LEAVES - CLASS.himself.winds + extra) };
}

export function classBodyFx(w: World, i: number, more: number): BodyFx | null {
  if (!w.klass) return null;
  if (isVidar(w, i)) { const q = classNow(w)!, d = vidarDoes(w, q, more); return { ...still, move: d.move, t: d.t, soft: 0.06, ...(d.move === 'idle' ? { walk: 'whole' as const } : {}), ...(q.phase === CLASS_PHASE.won ? { turn: south(w, i) } : {}) }; }
  const rod = rodNow(w, i), row = rod?.row ?? rowOf(w, i);
  if (!row || w.bodies.arch[i] !== ARCH.pupil) return null;
  // (they look round at the village, all of them, and then at him)
  const m = moment(w);
  if (rod?.fills) return { ...still, props: [], reach: [0, 1, 0.15 + 0.12 * Math.sin(w.clock[0] / 9 + i), 0.3], stoop: 0.12 };
  if (m?.name === 'slides' && !rod) return { ...still, props: [], reach: [0, 1, -0.15, 0.2], glance: 0.9 * Math.min(1, Math.max(0, m.t - 0.5) * 2) * (i % 2 ? 1 : 0.7) };
  if (row === ROW.bell) return { ...still, props: [], reach: [0, 1, 0.9, 0] };
  if (row === ROW.late) return { ...still, props: [] };
  const c = castNow(w, i);
  // the rod up over the shoulder, and down at what they mark
  const up = c ? (c.winds < 0.75 ? Math.min(1, c.winds * 2.4) : 1 - (c.winds - 0.75) * 5) : 0;
  return { ...still, props: [], reach: [0, 1, -0.1 + 0.95 * up, 0.2], stoop: c && c.winds > 0.75 ? 0.25 : 0 };
}
