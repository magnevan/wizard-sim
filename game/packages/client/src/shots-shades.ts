/** The shades (shots.ts `dark` and `town`, sim shades.ts), played until it comes to one of their moments and `ticks` on. Nobody is hurt; where followers are about the wizard walks a bow. */
import { AI, ARCH, KIND, MAX_SEATS, NO_INPUT, STOPS, armOf, devSpawnEnemy, markerOf, smoky, step, townLamp, townLampFails, townLampLit, type World } from '@wizard-sim/sim';
import type { View3D } from './view3d/view3d';

export const DARK = ['smoke', 'rise', 'solid', 'steps', 'arm', 'sweep'] as const;
export type DarkShot = (typeof DARK)[number];

export function stageDark(w: World, view: View3D, what: DarkShot, ticks: number): () => void {
  const b = w.bodies, x = b.x[0], y = b.y[0], walks = what === 'steps', tall = what === 'arm' || what === 'sweep';
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) b.kind[i] = KIND.none;
  for (let s = 1; s < MAX_SEATS; s++) { b.kind[s] = KIND.none; w.seats.active[s] = 0; }
  w.enc.state[2] = 1; // (the fight is on)
  const put = (arch: number, dx: number, dy: number): number => devSpawnEnemy(w, arch, x + dx, y + dy);
  const who = tall ? [put(ARCH.tallShade, -4, -1)] : walks ? [0, 1, 2, 3].map((k) => put(ARCH.follower, -9 - k * 1.5, 2)) : [0, 1, 2, 3, 4].map((k) => put(ARCH.shade, -9 + k * 4, -7 - (k % 2) * 2));
  let n = 0;
  const next = (): void => {
    const a = (n * 5.5) / 60 / 6;
    view.beforeStep(w); step(w, Array.from({ length: MAX_SEATS }, (_, s) => (s === 0 && walks ? { ...NO_INPUT, moveX: Math.round(Math.sin(a) * 127), moveY: Math.round(-Math.cos(a) * 127) } : NO_INPUT))); view.afterStep(w); n++;
    b.hp[0] = b.maxHp[0]; if (!walks) { b.x[0] = x; b.y[0] = y; }
  };
  const come = (): boolean => (tall ? (armOf(w, who[0])?.u ?? -2) >= (what === 'arm' ? -0.3 : 0.45) : walks ? n > 330 : what === 'smoke' ? n > 55 && who.every((i) => smoky(w, i)) : who.some((i) => b.ai[i] === (what === 'rise' ? AI.windup : AI.cooldown) && b.aiT[i] > 15));
  for (let k = 0; k < 900 && !come(); k++) next();
  for (let k = 0; k < ticks; k++) next();
  return next;
}

export const TOWN_DARK = ['light', 'fails', 'out', 'after'] as const;
export type TownShot = (typeof TOWN_DARK)[number];
/** The dark town (with &at=town), the wizard by its first lamp: shades walking in out of the smoke, the lamp as they have nearly put it out, a tall one's arm as it puts the lamp out, and the street once they are beaten. */
export function stageTown(w: World, view: View3D, what: TownShot, ticks: number): () => void {
  const b = w.bodies, l = townLamp(w, 0)!, town = STOPS.findIndex((s) => s.id === 'town') + 1, mid = markerOf(w.def, 'town')!, [x, y] = what === 'after' ? [mid.x, mid.y] : [l.x + 1.6, l.y + 1];
  for (let s = 1; s < MAX_SEATS; s++) { b.kind[s] = KIND.none; w.seats.active[s] = 0; }
  const next = (): void => { b.hp[0] = b.maxHp[0]; b.x[0] = x; b.y[0] = y; view.beforeStep(w); step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(w); };
  const shades = [ARCH.shade, ARCH.follower, ARCH.tallShade] as readonly number[], gone = (): void => { for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && shades.includes(b.arch[i])) b.hp[i] = 0; };
  for (let k = 0; k < 90; k++) next();
  if (what === 'after') { for (let k = 0; k < 3600 && !townLampLit(w, 4); k++) { gone(); next(); } for (let k = 0; k < ticks; k++) next(); return next; }
  gone(); for (let k = 0; k < 60; k++) next();
  const put = (arch: number, dx: number, dy: number): number => { const i = devSpawnEnemy(w, arch, l.x + dx, l.y + dy); w.trip!.stop[i] = town; return i; };
  const who = what === 'out' ? [put(ARCH.tallShade, -5, 1.5)] : [put(ARCH.shade, -9, 2), put(ARCH.shade, 8, 4.5), put(ARCH.shade, -8, -5), put(ARCH.shade, 13, -3)];
  const come = (): boolean => (what === 'out' ? !townLampLit(w, 0) : what === 'fails' ? townLampFails(w, 0) > 0.85 : !smoky(w, who[0]) && Math.hypot(b.x[who[0]] - l.x, b.y[who[0]] - l.y) < 4.4);
  for (let k = 0; k < 900 && !come(); k++) next();
  for (let k = 0; k < ticks; k++) next();
  return next;
}
