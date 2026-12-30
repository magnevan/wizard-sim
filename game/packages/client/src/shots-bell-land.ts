/** Places and moments on the land of "The supper bell", staged for a still (shots.ts `bellLand`, sim bell-land.ts): `landb1...:bell-<part>`. Nobody of the party is hurt. */
import { BELL_SPOT, KIND, MAX_SEATS, NO_INPUT, POT, STOPS, STOP_PHASE, archesAll, devBell, markerOf, potNow, step, stopPhase, trollNow, type World } from '@wizard-sim/sim';
import type { View3D } from './view3d/view3d';

interface Part { /** The marker, and where the first of the two stands from it. */ at: string; by: readonly [number, number]; /** s there. */ secs: number; /** Once the Cook is beaten; or only with the troll fed. */ over?: boolean; fed?: boolean; /** Those of these stops are beaten first. */ won?: readonly string[]; /** The first of them knocks at this place's hammer, till the troll is `near` u from it and `secs` more. */ knocks?: string; near?: number; /** Till the supper has begun. */ eats?: boolean }
const PARTS = {
  kaja: { at: 'kaja-0', by: [-3, 2.6], secs: 3.5 }, quilt: { at: 'quilt-arch-0', by: [1, 9], secs: 3.4 }, pull: { at: 'quilt-arch-0', by: [2, 7], secs: 5.5 }, goats: { at: 'goatroad-walk-1', by: [3, 7], secs: 1 }, sledge: { at: 'goatroad-walk-1', by: [0, 14], secs: 0.2 }, loose: { at: 'goatroad-walk-1', by: [3, 7], secs: 3, won: ['goatroad'] },
  bridge: { at: 'chainbridge-0', by: [0, 7], secs: 2 }, across: { at: 'chainbridge-arch-0', by: [2, 7], secs: 1 }, store: { at: 'village-store', by: [3, 9], secs: 1.4 }, call: { at: 'village-arch-0', by: [0.9, 1.7], secs: 0.5, knocks: 'village', near: 9 }, village: { at: 'village-arch-0', by: [2, 8], secs: 1 },
  fold: { at: 'lastfold', by: [0, 1], secs: 1.5 }, fleeces: { at: 'fleeces', by: [0, -3], secs: 1 }, pot: { at: 'trollpot-walk-1', by: [3, 7], secs: 1 }, hollow: { at: 'trollhollow-pot', by: [0, 6], secs: 1 }, bowls: { at: 'trollhollow-bowl-1', by: [1, 5], secs: 1 }, supper: { at: 'trollhollow-pot', by: [-1, 5], secs: 3.5, won: ['trollpot'], knocks: 'trollhollow', eats: true }, bed: { at: 'trollhollow-bed', by: [-1, 7], secs: 4, fed: true },
  dugin: { at: 'dugin', by: [-6, 7], secs: 1 }, graves: { at: 'watchgraves-arch-0', by: [0, 6], secs: 2 }, stones: { at: 'watchgraves-stone-1', by: [4, 4.6], secs: 0.5 }, gate: { at: 'cook-gate', by: [0, 15], secs: 2 }, chain: { at: 'chain-5-14', by: [0, 5], secs: 0.5 },
  thursday: { at: 'thursday', by: [-2, 5], secs: 4, over: true }, after: { at: 'cook-gate', by: [0, 14], secs: 1, over: true }, gunvor: { at: 'gunvor-0', by: [-2.6, 2.6], secs: 4 }, anders: { at: 'anders-0', by: [-2.6, 2.6], secs: 4 }, sigurd: { at: 'sigurd-0', by: [-2.6, 2.6], secs: 4 }, torleif: { at: 'torleif-0', by: [-2.6, 2.6], secs: 4 },
} as const satisfies Record<string, Part>;
export type BellPart = keyof typeof PARTS;
export const BELL_PARTS = Object.keys(PARTS) as BellPart[];

export function stageBellLand(w: World, view: View3D, part: BellPart, ticks: number): () => void {
  const p: Part = PARTS[part], b = w.bodies, m = markerOf(w.def, p.at), idle = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
  if (!m) return () => {};
  const put = (s: number, x: number, y: number, look: number): void => { if (!w.seats.active[s]) return; b.x[s] = x; b.y[s] = y; b.face[s] = look; b.vx[s] = b.vy[s] = b.kx[s] = b.ky[s] = 0; };
  const [x, y] = p.by, look = Math.atan2(-y, -x) / (2 * Math.PI), a = p.knocks && archesAll(w).find((q) => q.id === p.knocks);
  const go = (off: number): void => { if (a) put(0, a.x + BELL_SPOT.x, a.y + BELL_SPOT.y + off, 0.75); else put(0, m.x + x, m.y + y + off, look); put(1, m.x + x + (Math.abs(x) > Math.abs(y) ? -0.8 : 2.2), m.y + y + (Math.abs(x) > Math.abs(y) ? 2 : 0.7) + off, look); };
  const on = (n: number, off: number): void => { for (let k = 0; k < n; k++) { go(off); view.beforeStep(w); step(w, idle); view.afterStep(w); for (let s = 0; s < MAX_SEATS; s++) b.hp[s] = b.maxHp[s]; } };
  if (p.over || p.fed) devBell(w, true, !!p.over);
  for (const id of p.won ?? []) {
    const k = STOPS.findIndex((s) => s.id === id), at = markerOf(w.def, STOPS[k].at)!, to = (): void => { for (let s = 0; s < 2; s++) put(s, at.x + s, at.y + 6, 0.75); };
    for (let n = 0; n < 900 && stopPhase(w, id) !== STOP_PHASE.won; n++) { to(); view.beforeStep(w); step(w, idle); view.afterStep(w); if (n > 90 && stopPhase(w, id) === STOP_PHASE.fight) for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && w.trip!.stop[i] === k + 1) b.hp[i] = 0; }
  }
  // (from off screen, so that whoever is here has come)
  on(p.over ? 200 : 100, 60); on(20, 0);
  if (a) for (let n = 0; n < 60 * 40; n++) { const him = trollNow(w); if (p.eats ? potNow(w)?.is === POT.eaten && him && Math.hypot(b.x[him.i] - m.x, b.y[him.i] - m.y) < 4.5 : him && Math.hypot(b.x[him.i] - a.x, b.y[him.i] - a.y) < (p.near ?? 6) && him.does !== 18) break; on(1, 0); }
  on(Math.round(p.secs * 60) + ticks, 0);
  return () => on(1, 0);
}
