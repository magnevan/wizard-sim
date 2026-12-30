/** The last fight of "The spare sun", played for a still (shots.ts `sun`, sim sun.ts) until it has come to `to`, then `ticks` on. Nobody of the party is hurt. The later parts begin at their own checkpoints (&at=). */
import { ARCH, HOLDS, KIND, MAX_BODIES, MAX_SEATS, NO_INPUT, SUN_PHASE, hoodless, landSun, markerOf, moment, setSun, step, sunNow, type World } from '@wizard-sim/sim';
import type { View3D } from './view3d/view3d';

export type SunMoment = 'place' | 'lit' | 'light' | 'mark' | 'broken' | 'hood' | 'down' | 'edge' | 'warns' | 'holds' | 'kneels' | 'lid' | 'shut' | SunPlace;
/** Places on the story's land (only there): the marker, and where the two stand from it; `far` s of stepping from further off first, so that they come up to it; `over`: once the lid is on; `rages`: with the last fight going on; `ends`: from its last blow on. */
const PLACES = {
  arvid: { at: 'calm-arvid-0', by: [3.4, 3.2], secs: 4 }, spade: { at: 'pickets', by: [-3, 3], secs: 4 }, wagon: { at: 'wagon-mirror', by: [1.5, 6], secs: 2 }, pond: { at: 'pond', by: [3, 6.5], secs: 1 }, ragna: { at: 'calm-ragna-0', by: [-2.6, 2.8], secs: 5 },
  calls: { at: 'calm-ragna-0', by: [-2.6, 2.8], secs: 2, rages: true }, ends: { at: 'calm-ragna-0', by: [-2.6, 2.8], secs: 3, ends: true },
  letter: { at: 'letter', by: [-1, 2.2], secs: 1, over: true }, asleep: { at: 'taken', by: [2, 4], secs: 3, over: true }, supper: { at: 'arvid-table', by: [-5, 6.6], secs: 5, over: true }, hill: { at: 'calm-hill-1', by: [3.6, 3.6], secs: 5, over: true }, sunrise: { at: 'calm-hill-1', by: [3.6, 3.6], secs: 40, over: true },
} as const;
export type SunPlace = keyof typeof PLACES;

export function stageSun(w: World, view: View3D, to: SunMoment, ticks: number): () => void {
  const b = w.bodies, now = () => sunNow(w)!, pit = markerOf(w.def, 'pit')!;
  const put = (s: number, x: number, y: number, look: number): void => { if (!w.seats.active[s]) return; b.x[s] = x; b.y[s] = y; b.face[s] = look; b.vx[s] = b.vy[s] = b.kx[s] = b.ky[s] = 0; };
  if (to in PLACES) {
    const p: { at: string; by: readonly [number, number]; secs: number; over?: boolean; rages?: boolean; ends?: boolean } = PLACES[to as SunPlace], m = markerOf(w.def, p.at);
    if (!m) return () => {};
    const go = (off: number): void => { put(0, m.x + p.by[0], m.y + p.by[1] + off, 0.6); put(1, m.x + p.by[0] + 2.2, m.y + p.by[1] + 0.6 + off, 0.65); }, on = (n: number, off: number): void => { for (let k = 0; k < n; k++) { go(off); view.beforeStep(w); step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(w); for (let s = 0; s < MAX_SEATS; s++) b.hp[s] = b.maxHp[s]; } };
    if (p.over) { for (let k = 0; k < 200; k++) { put(0, pit.x - 3.5, pit.y + 15.5, 0.75); put(1, pit.x + 6.5, pit.y + 14.5, 0.7); if (k === 100) setSun(w, landSun(w), SUN_PHASE.won); step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); } }
    on(150, 45); if (p.rages) { on(120, 0); setSun(w, landSun(w), SUN_PHASE.light); while (w.clock[0] % 720) on(1, 0); }
    if (p.ends) { on(120, 0); setSun(w, landSun(w), SUN_PHASE.edge); while (moment(w) || now().t < 60) on(1, 0); b.hp[now().priest] = 1; }
    on(p.secs * 60 + ticks, 0);
    return () => on(1, 0);
  }
  const next = (): void => {
    const q = now();
    // the light and its marks from beside the pit, where he and one of his mirrors are in the picture; else from below it
    if (to === 'light' || to === 'mark' || to === 'hood') { put(0, pit.x + 6.5, pit.y + 6.5, Math.PI); put(1, pit.x + 10.5, pit.y + 3, Math.PI); }
    else if (q.phase === SUN_PHASE.edge) { // (outwards from the pit, before him and a little to one side)
      const a = Math.atan2(b.y[q.priest] - pit.y, b.x[q.priest] - pit.x), at = (s: number, r: number, turn: number): void => put(s, pit.x + Math.cos(a + turn) * r, pit.y + Math.sin(a + turn) * r, a + turn + Math.PI);
      at(0, 14, 0.25); at(1, 12.5, -0.45); }
    else if (to !== 'place') { put(0, pit.x - 3.5, pit.y + 15.5, 0.75); put(1, pit.x + 6.5, pit.y + 14.5, 0.7); }
    if (to === 'down' && q.phase === SUN_PHASE.light && !moment(w) && q.t > 5) for (const m of q.mirrors) if (m.body >= 0) b.hp[m.body] = 0;
    if (to === 'broken' && q.phase === SUN_PHASE.light && q.t > 5 && q.mirrors[2].body >= 0) b.hp[q.mirrors[2].body] = 0;
    if (to === 'hood' && q.phase === SUN_PHASE.light) for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.cultist && Math.hypot(b.x[i] - pit.x, b.y[i] - pit.y) < 13) b.hp[i] = 0;
    if ((to === 'lid' || to === 'kneels' || to === 'shut') && q.phase === SUN_PHASE.edge && !moment(w) && q.t > 5) b.hp[q.priest] = 1;
    view.beforeStep(w); step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(w);
    for (let s = 0; s < MAX_SEATS; s++) b.hp[s] = b.maxHp[s];
  };
  const come = (): boolean => {
    const q = now();
    switch (to) {
      case 'place': return true;
      case 'lit': return moment(w)?.name === 'sunLit';
      case 'down': return moment(w)?.name === 'sunDown';
      case 'kneels': return moment(w)?.name === 'sunLid';
      case 'light': return q.phase === SUN_PHASE.light && !moment(w) && q.t > 5;
      case 'mark': return q.marks.some((m) => m.k > 0.5);
      case 'broken': return q.phase === SUN_PHASE.light && q.mirrors[2].body < 0;
      case 'hood': return Array.from(b.kind, (_, i) => i).some((i) => (hoodless(w, i)?.t ?? 9) < 1);
      case 'edge': return q.phase === SUN_PHASE.edge && !moment(w) && q.t > 5;
      case 'warns': return q.holds === HOLDS.warns;
      case 'holds': return q.holds === HOLDS.on;
      case 'lid': return q.phase === SUN_PHASE.won && q.lid > 0;
      default: return q.phase === SUN_PHASE.won && q.lid >= 1;
    }
  };
  for (let k = 0; k < 6000 && !come(); k++) next();
  for (let k = 0; k < ticks; k++) next();
  return () => next();
}
