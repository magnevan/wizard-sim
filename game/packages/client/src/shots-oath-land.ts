/** Places and moments on the land of "The oath", staged for a still (shots.ts `oathLand`, sim oath-land.ts): `landb1...:oath-<part>`. Nobody of the party is hurt. */
import { MAX_SEATS, NO_INPUT, STOPS, STOP_PHASE, bringsDoor, devOath, goesUp, markerOf, step, stopPhase, swornBody, type World } from '@wizard-sim/sim';
import type { View3D } from './view3d/view3d';

interface Part { /** The marker, and where the first of the two stands from it. */ at: string; by: readonly [number, number]; /** s there. */ secs: number; /** Once the king is dead. */ over?: boolean; /** This knight is beaten as soon as he is up, and the still is `secs` from then. */ beats?: number; /** Only once the stop has begun. */ fight?: string; /** The still is of the first moment that one with a door over his head is this near (u), before they have noticed. */ from?: number; /** After that, on until Ingrid and Aksel have walked this long (s) from an end of the street. */ walks?: number; /** The moment that the knight in the camp hurts a goblin. */ hurt?: boolean }
const PARTS = {
  ingrid: { at: 'ingrid-0', by: [-3, 2.6], secs: 3.5 }, cutting: { at: 'cutting-0', by: [-10, 0.4], secs: 1.5 }, closer: { at: 'cutting-0', by: [-4, 0.6], secs: 3 }, kneels: { at: 'cutting-0', by: [-3.6, 1], secs: 1.8, beats: 0 }, carries: { at: 'cutting-0', by: [-3.6, 1], secs: 5.6, beats: 0 },
  row: { at: 'doorbridge', by: [0, 0], secs: 2, fight: 'doorbridge' }, brothers: { at: 'sheepfold-0', by: [0.6, 7], secs: 3 }, both: { at: 'sheepfold-0', by: [0.6, 5], secs: 1.8, beats: 1 }, table: { at: 'stonecamp-0', by: [-1, 8.5], secs: 1 }, bats: { at: 'stonecamp-0', by: [-1, 7], secs: 7 },
  steinar: { at: 'steinar-home', by: [1, 1.5], secs: 1.2 }, counts: { at: 'steinar-0', by: [-3, 2], secs: 3, fight: 'steinar' }, him: { at: 'calm-steinar-0', by: [3, 2], secs: 4, fight: 'steinar' }, levy: { at: 'whitepath', by: [0, 4], secs: 0, from: 9.8 }, lets: { at: 'whitepath', by: [0, 4], secs: 3.1, from: 8 }, drummer: { at: 'smallbarrows-0', by: [0.6, 9], secs: 4 },
  aksel: { at: 'aksel-0', by: [2.6, 2.6], secs: 4 }, berta: { at: 'berta-0', by: [2.6, 2.6], secs: 4 }, doors: { at: 'besieged', by: [-16, -40], secs: 0, from: 11 }, camp: { at: 'stonecamp-0', by: [-4, 8.5], secs: 0, hurt: true }, hill: { at: 'hollow', by: [-5, 40], secs: 1 }, figure: { at: 'figure', by: [-1, 9.4], secs: 1 }, mouth: { at: 'hollow', by: [0, 27], secs: 1 }, count: { at: 'hollow', by: [-2.2, 27.4], secs: 3 }, king: { at: 'hollow', by: [2, 9], secs: 9 },
  wedding: { at: 'wedding', by: [-5.2, 6], secs: 24, over: true, walks: 2.4 }, vows: { at: 'wedding', by: [-5.2, 6], secs: 9, over: true }, rest: { at: 'rest-1', by: [-1, 5], secs: 1, over: true }, left: { at: 'left-smallbarrows-2', by: [2.4, 2], secs: 1, over: true }, late: { at: 'ingrid-0', by: [-3, 2.6], secs: 3, over: true },
} as const satisfies Record<string, Part>;
export type OathPart = keyof typeof PARTS;
export const OATH_PARTS = Object.keys(PARTS) as OathPart[];

export function stageOathLand(w: World, view: View3D, part: OathPart, ticks: number): () => void {
  const p: Part = PARTS[part], b = w.bodies, m = markerOf(w.def, p.at), idle = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
  if (!m) return () => {};
  const put = (s: number, x: number, y: number, look: number): void => { if (!w.seats.active[s]) return; b.x[s] = x; b.y[s] = y; b.face[s] = look; b.vx[s] = b.vy[s] = b.kx[s] = b.ky[s] = 0; };
  const [x, y] = p.by, look = Math.atan2(-y, -x) / (2 * Math.PI), go = (off: number): void => { put(0, m.x + x, m.y + y + off, look); put(1, m.x + x + (Math.abs(x) > Math.abs(y) ? -0.8 : 2.2), m.y + y + (Math.abs(x) > Math.abs(y) ? 2 : 0.7) + off, look); };
  const on = (n: number, off: number): void => { for (let k = 0; k < n; k++) { go(off); view.beforeStep(w); step(w, idle); view.afterStep(w); for (let s = 0; s < MAX_SEATS; s++) b.hp[s] = b.maxHp[s]; } };
  if (p.over) devOath(w, 0b11011);
  else if (part === 'king' || part === 'mouth' || part === 'count') devOath(w, 0b10011, false);
  // (from off screen, so that whoever is here has come)
  const side = part === 'doors' ? -1 : 1; // (down the village's road, and up everywhere else)
  on(p.over ? 240 : 100, 60 * side);
  if (p.over) on(120, 42);
  if (p.from) {
    // (up to them a little at a time, as a party walks, and no nearer than that)
    const with_ = (): number => { let d = Infinity; for (let i = MAX_SEATS; i < b.kind.length; i++) if (bringsDoor(w, i)) d = Math.min(d, Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0])); return d; };
    let off = 40; for (; off > -60 && with_() > p.from; off -= 0.08) on(1, off * side);
    on(Math.round(p.secs * 60), off * side); return () => {};
  }
  on(20, 0);
  if (p.hurt) {
    const he = (): number => swornBody(w, 3), struck = (): boolean => w.events.some((e) => e.kind === 'hit' && e.by === he() && e.who >= MAX_SEATS);
    for (let k = 0; k < 2400 && !struck(); k++) on(1, 0);
    on(3, 0); return () => {};
  }
  if (p.beats !== undefined) { for (let k = 0; k < 600 && !goesUp(w).length; k++) { const i = swornBody(w, p.beats); if (i >= 0 && stopPhase(w, STOPS[w.trip!.stop[i] - 1].id) === STOP_PHASE.fight) { b.hp[i] = 1; w.oath!.land[21] = 9; } on(1, 0); } }
  if (p.fight) { if (p.fight === 'steinar') for (let k = 0; k < 600 && swornBody(w, 4) < 0; k++) on(1, 0); if (part === 'counts') { on(120, 0); for (let i = MAX_SEATS; i < b.kind.length; i++) if (i !== swornBody(w, 4) && w.trip!.stop[i] === w.trip!.stop[swornBody(w, 4)]) b.hp[i] = 0; } }
  on(Math.round(p.secs * 60) + ticks, 0);
  if (p.walks) for (let k = 0; k < 660 && w.clock[0] % 660 !== Math.round(p.walks * 60); k++) on(1, 0);
  return () => on(1, 0);
}
