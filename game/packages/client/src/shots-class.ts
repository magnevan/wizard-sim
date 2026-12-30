/** Vidar and his class in the mine, played for a still (shots.ts `klass`, sim class.ts) until it has come to `to`, then `ticks` on. The party stands beside him, and nobody of them is hurt. */
import { CLASS_PHASE, KNOWS, MAX_SEATS, NO_INPUT, ROW, WALL, castNow, classNow, classSite, damageWall, markerOf, moment, rowOf, setClass, step, type World } from '@wizard-sim/sim';
import type { View3D } from './view3d/view3d';

/** The places on the way to the mine that have a still of their own, by their marker. */
const ROAD = ['waterclass', 'coldclass', 'cliff', 'overlook', 'solfrid', 'poles', 'vidar-home-0'];
export type ClassMoment = 'waterclass' | 'coldclass' | 'cliff' | 'overlook' | 'solfrid' | 'poles' | 'vidar-home-0' | 'place' | 'saws' | 'water' | 'cold' | 'earth' | 'himself' | 'slides' | 'prepared' | 'worn' | 'broken' | 'runs' | 'rocks' | 'chalk' | 'glow' | 'blast' | 'spent' | 'end';

export function stageClass(w: World, view: View3D, to: ClassMoment, ticks: number): () => void {
  const b = w.bodies, now = () => classNow(w)!, c = markerOf(w.def, 'crystal-0')!;
  const put = (s: number, x: number, y: number): void => { if (!w.seats.active[s]) return; b.x[s] = x; b.y[s] = y; b.face[s] = there ? 0.75 : Math.atan2(c.y - y, c.x - x) / (2 * Math.PI); b.vx[s] = b.vy[s] = b.kx[s] = b.ky[s] = 0; };
  const round: number = ['prepared', 'worn', 'broken', 'runs'].includes(to) ? CLASS_PHASE.place : ['rocks', 'chalk', 'glow', 'blast', 'spent', 'end'].includes(to) ? CLASS_PHASE.all : CLASS_PHASE.lesson;
  const there = ROAD.includes(to) ? markerOf(w.def, to) : undefined; let waited = 0;
  const next = (): void => {
    const q = now();
    // (whoever is there comes while nobody is near)
    if (there) { const far = waited++ < 150 ? 45 : 0, by = there.id.endsWith('class') || there.id === 'cliff' ? 2 : 3; put(0, there.x, there.y + by + far); put(1, there.x + 2.6, there.y + by + 0.8 + far); }
    else if (to !== 'place') { put(0, c.x - 5, c.y + 6.5); put(1, c.x + 5.5, c.y + 5.5); }
    if (to === 'himself' && q.phase === CLASS_PHASE.lesson) for (let i = MAX_SEATS; i < b.kind.length; i++) if (rowOf(w, i) === ROW.water && castNow(w, i)) b.hp[i] = 0;
    if ((to === 'worn' || to === 'broken' || to === 'runs') && q.shield && q.phase === CLASS_PHASE.place && (to !== 'worn' || q.pool > 0.35)) for (let k = 0; k < w.walls.type.length; k++) if (w.walls.type[k] === WALL.barrier && w.walls.owner[k] === q.vidar) { damageWall(w, k, 2); break; }
    if ((to === 'slides' && q.phase === CLASS_PHASE.lesson) || (to === 'runs' && q.phase === CLASS_PHASE.place) || (to === 'end' && q.phase === CLASS_PHASE.all)) { w.klass!.at[0] = 1; b.hp[q.vidar] = 1; }
    view.beforeStep(w); step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(w);
    for (let s = 0; s < MAX_SEATS; s++) { b.hp[s] = b.maxHp[s]; b.frozen[s] = 0; }
  };
  const casts = (row: number): boolean => b.kind.some((_, i) => rowOf(w, i) === row && (castNow(w, i)?.winds ?? 0) > 0.6);
  const come = (): boolean => {
    if (there) return waited > 155;
    const q = now(), knows = (k: number): boolean => q.phase === CLASS_PHASE.all && q.does === k && !moment(w);
    switch (to) {
      case 'place': return true;
      case 'saws': return q.phase === CLASS_PHASE.lesson;
      case 'water': return casts(ROW.water);
      case 'cold': return casts(ROW.cold);
      case 'earth': return casts(ROW.earth);
      case 'himself': return q.self > 0;
      case 'slides': case 'runs': return moment(w)?.name === to;
      case 'prepared': return q.phase === CLASS_PHASE.place;
      case 'worn': return q.phase === CLASS_PHASE.place && q.pool <= 0.4;
      case 'broken': return q.phase === CLASS_PHASE.place && !q.shield;
      case 'rocks': return knows(KNOWS.rocks);
      case 'chalk': return knows(KNOWS.chalk);
      case 'glow': return knows(KNOWS.glow);
      case 'blast': case 'spent': return knows(KNOWS.spent);
      default: return q.phase === CLASS_PHASE.won;
    }
  };
  if (w.trip && round > CLASS_PHASE.lesson) { for (let k = 0; k < 600 && now().phase !== CLASS_PHASE.lesson; k++) next(); setClass(w, classSite(w), round); }
  else if (round > CLASS_PHASE.lesson) w.mode.checkpoints!.find((k) => k.id === (round === CLASS_PHASE.place ? 'place' : 'all'))!.apply(w);
  for (let k = 0; k < 3000 && !come(); k++) next();
  for (let k = 0; k < ticks; k++) next();
  return () => next();
}
