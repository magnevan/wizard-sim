// Scripted play of the practice drum (drum.ts) for its tests: real inputs, wizards placed where a player would stand.
import {
  AIM_UNIT, BTN, DA, DRUM, DRUM_PHASE, DS, EL, NO_INPUT, T, createWorld, drumAt, quantize, step, strawPos,
  type PlayerInput, type World,
} from '../src';

export const drum = (players = 1): World => { const w = createWorld(7, players, { room: 'drum' }); step(w, inputs({})); return w; };
export const phase = (w: World): number => w.drum!.state[DS.phase];
export const inputs = (by: Record<number, Partial<PlayerInput>>): PlayerInput[] => [0, 1, 2, 3].map((s) => (by[s] ? { ...NO_INPUT, ...by[s] } : NO_INPUT));
export const run = (w: World, ticks: number, by: Record<number, Partial<PlayerInput>> = {}): void => { for (let i = 0; i < ticks; i++) step(w, inputs(by)); };

export const put = (w: World, i: number, x: number, y: number): void => {
  const b = w.bodies;
  b.x[i] = x; b.y[i] = y; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
};
/** Seat i at `r` u from the drum's middle, at bearing `a` (turns; 0.25 is south). */
export const stand = (w: World, i: number, r: number, a = 0.25): void => {
  const [cx, cy] = drumAt(w);
  put(w, i, cx + r * Math.cos(a * 2 * Math.PI), cy + r * Math.sin(a * 2 * Math.PI));
};
export const aimAt = (w: World, i: number, x: number, y: number): Partial<PlayerInput> => {
  const q = quantize({ ...NO_INPUT, aimX: (x - w.bodies.x[i]) / AIM_UNIT, aimY: (y - w.bodies.y[i]) / AIM_UNIT });
  return { aimX: q.aimX, aimY: q.aimY };
};
export const aimDrum = (w: World, i: number): Partial<PlayerInput> => aimAt(w, i, ...drumAt(w));

/** Sigil, then Shift+RMB: the plain blade, for every seat named. */
export function conjure(w: World, seats: number[] = [0]): void {
  run(w, 1, Object.fromEntries(seats.map((s) => [s, { press0: EL.sigil }])));
  run(w, 2, Object.fromEntries(seats.map((s) => [s, { buttons: BTN.weapon }])));
  run(w, 40);
}

export const strike = (w: World, i: number, at: readonly [number, number]): void => {
  run(w, 2, { [i]: { buttons: BTN.force, ...aimAt(w, i, at[0], at[1]) } });
  run(w, 45, { [i]: aimAt(w, i, at[0], at[1]) });
};
export const sweep = (w: World, i: number, at: readonly [number, number], after = 45): void => {
  run(w, 2, { [i]: { buttons: BTN.area, ...aimAt(w, i, at[0], at[1]) } });
  run(w, after, { [i]: aimAt(w, i, at[0], at[1]) });
};
/** A full Heavy at the drum from where each seat stands: held, then released. */
export function heavy(w: World, seats: number[] = [0], after = 12): void {
  const by = () => Object.fromEntries(seats.map((s) => [s, { buttons: BTN.force, ...aimDrum(w, s) }]));
  for (let t = 0; t < 80; t++) step(w, inputs(by()));
  run(w, after, Object.fromEntries(seats.map((s) => [s, aimDrum(w, s)])));
}

/** The arm nearest bearing `a` (turns). */
export const armNear = (w: World, a: number): number => {
  const d = (k: number) => { const x = (((w.drum!.arm[DA.angle] + k * 0.25 - a) % 1) + 1.5) % 1 - 0.5; return Math.abs(x); };
  return [0, 1, 2, 3].sort((p, q) => d(p) - d(q))[0];
};
/** The middle of arm k's pair. */
export const pairMid = (w: World, arm: number): [number, number] => {
  const [x0, y0] = strawPos(w, arm * 2, w.drum!.arm[DA.angle]), [x1, y1] = strawPos(w, arm * 2 + 1, w.drum!.arm[DA.angle]);
  return [(x0 + x1) / 2, (y0 + y1) / 2];
};

/** Fold each seat's arm with a Sweep from just outside the ring (calm), which is also what breaks it loose. */
export function foldCalm(w: World, i: number): void {
  const arm = armNear(w, 0.25 + i * 0.25), [cx, cy] = drumAt(w), [mx, my] = pairMid(w, arm);
  const a = Math.atan2(my - cy, mx - cx) / (2 * Math.PI);
  stand(w, i, 7.3, a + 0.004);
  sweep(w, i, [mx, my], 40);
  put(w, i, cx + (i - 1.5) * 1.5, cy + 10);
}

/** From calm with blades lit to the arms running wild, every seat in `seats` holding a relit blade. */
export function goWild(w: World, seats: number[] = [0]): void {
  conjure(w, seats);
  for (const i of seats) foldCalm(w, i);
  run(w, T(DRUM.looseAfter) + 2);
  if (phase(w) === DRUM_PHASE.calm) throw new Error('it did not break loose');
  seats.forEach((i, k) => stand(w, i, 2.6, 0.2 + k * 0.08));
  run(w, T(DRUM.stillMin) - 30);
  conjure(w, seats);
  while (phase(w) === DRUM_PHASE.still) run(w, 1);
}
