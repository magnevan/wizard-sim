/**
 * The lake, played for a still (shots.ts `lake`, sim lake.ts, landlord.ts) until `to` has come about, then `ticks` on: seat 0 stands where it is
 * told, the others beside.
 */
import { AIM_UNIT, BTN, LORD, MAX_SEATS, NO_INPUT, airAt, landlordNow, quantize, safe, setLandlord, squareX, squareY, step, type PlayerInput, type World } from '@wizard-sim/sim';
import type { View3D } from './view3d/view3d';

export type LakeMoment = 'calm' | 'road' | 'tilt' | 'bell' | 'wave' | 'lane' | 'bares' | 'tears' | 'bubbles' | 'climbs' | 'sweeps' | 'slips' | 'sits' | 'runs' | 'charges' | 'beaten' | 'shuts';
const DOES: Partial<Record<LakeMoment, number>> = { bell: LORD.bell, wave: LORD.wave, lane: LORD.wave, bares: LORD.caught, tears: LORD.grips, bubbles: LORD.bubbles, climbs: LORD.climbs, sweeps: LORD.draws, slips: LORD.grips, sits: LORD.sits, runs: LORD.runs, charges: LORD.charges, beaten: LORD.beaten };

/** The round each moment is in, for one asked out of turn. */
const ROUND: Partial<Record<LakeMoment, number>> = { bubbles: 1, climbs: 1, sweeps: 1, slips: 1, sits: 2, runs: 2, charges: 2, beaten: 2 };

/** The moment that is staged now. */
let going = (): void => {};

export function stageLake(w: World, view: View3D, to: LakeMoment, ticks: number): () => void {
  const b = w.bodies, mx = squareX(w), my = squareY(w), atArm = to === 'tilt' || to === 'bares' || to === 'charges' || to === 'beaten' || to === 'shuts';
  let k = 0;
  // (another moment on the same page, from the start of its round: __lakeTo('climbs', 30), then __advance(1))
  (window as unknown as { __lakeTo: unknown }).__lakeTo = (next: LakeMoment, on: number): void => { setLandlord(w, ROUND[next] ?? 0, true); stageLake(w, view, next, on); };
  // (in the second round the square is under water)
  if (ROUND[to] === 1) for (let s = 0; s < MAX_SEATS; s++) [b.x[s], b.y[s]] = safe(w, s);
  const next = (): void => {
    const now = landlordNow(w), i = now?.body ?? -1, inputs: PlayerInput[] = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
    if (to === 'shuts' && k > 150) { b.x[0] = mx + 3; b.y[0] = my + 9; }
    else if (atArm && !w.moment?.n[1]) {
      b.x[0] = mx + 0.4; b.y[0] = my + 1.6; b.vx[0] = b.vy[0] = 0;
      const sweep = 0.12 + 0.0004 * k, tx = to === 'tilt' || to === 'shuts' || i < 0 ? mx + Math.cos(sweep * Math.PI * 2) * 30 : b.x[i], ty = to === 'tilt' || to === 'shuts' || i < 0 ? my + Math.sin(sweep * Math.PI * 2) * 30 : b.y[i];
      inputs[0] = quantize({ ...NO_INPUT, aimX: (tx - b.x[0]) / AIM_UNIT, aimY: (ty - b.y[0]) / AIM_UNIT });
    }
    void BTN; k++;
    view.beforeStep(w); step(w, inputs); view.afterStep(w);
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) b.hp[s] = b.maxHp[s];
  };
  const come = (): boolean => { const now = landlordNow(w); return DOES[to] === undefined || now?.does === DOES[to]; };
  const wounds = to === 'beaten' || to === 'tears' || to === 'slips';
  for (let n = 0; n < 6000 && !come(); n++) { next(); const now = landlordNow(w)!; if (wounds && now.t > 0.5 && airAt(w, b.x[now.body], b.y[now.body]) > 0) b.hp[now.body] = 1; else if (to === 'tears' && now.does === LORD.wades) b.hp[now.body] = 1; }
  for (let n = 0; n < ticks; n++) next();
  going = next;
  return () => going();
}
