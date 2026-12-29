/**
 * The oath, played for a still (shots.ts `oath`, sim oath.ts and oath-king.ts). Which part: `row` (the levy come over the bridge), `walks` (the
 * square walks, its forks to seat 0), `burns` (a door of it burns, and the next), `open` (it has fallen open), `holds` (Yrsa and the knights
 * shove it back at the way out), `horn` (the round is won, and everything stands still).
 */
import { ARCH, FORM, KIND, MAX_SEATS, NO_INPUT, OATH_PHASE, doorsNow, formNow, hitsDoor, moment, oathNow, oathSite, quantize, step, type World } from '@wizard-sim/sim';
import type { View3D } from './view3d/view3d';

export function stageOath(world: World, view: View3D, part: string, ticks: number): () => void {
  const b = world.bodies, { mid } = oathSite(world);
  /** Where each stands round the square, or before the row: turns off the way its forks point, and u from its middle. */
  const spots: readonly (readonly [number, number])[] = part === 'open' ? [[0.12, 4], [0.4, 4.6], [0.62, 4.2], [0.85, 4.6]] : [[0.02, 6.6], [0.3, 6], [0.58, 6.4], [0.75, 6.2]];
  const next = (): void => {
    const f = formNow(world, part === 'row' ? FORM.row : FORM.square), ready = oathNow(world)!.phase !== OATH_PHASE.waits;
    const inputs = Array.from({ length: MAX_SEATS }, (_, s) => {
      if (!world.seats.active[s]) return NO_INPUT;
      const a = (part === 'open' ? spots[s][0] : (f?.front ?? 0) + spots[s][0]) * Math.PI * 2;
      const to = part === 'row' ? { x: (s - 0.5) * 3.2, y: (f?.y ?? 0) + 7 + s } : part === 'holds' ? { x: mid.x - 9 + s * 18, y: (f?.y ?? mid.y) - 3 } : f && ready ? { x: f.x + Math.cos(a) * spots[s][1], y: f.y + Math.sin(a) * spots[s][1] } : { x: b.x[s], y: b.y[s] };
      const dx = to.x - b.x[s], dy = to.y - b.y[s], d = Math.hypot(dx, dy), go = d > 0.6 ? 127 / d : 0;
      return quantize({ ...NO_INPUT, moveX: dx * go, moveY: dy * go, aimX: ((f?.x ?? 0) - b.x[s]) * 32, aimY: ((f?.y ?? 0) - b.y[s]) * 32 });
    });
    view.beforeStep(world); step(world, inputs); view.afterStep(world);
    for (let s = 0; s < MAX_SEATS; s++) b.hp[s] = b.maxHp[s];
  };
  /** Fire on the `n` doors of the square nearest seat 1, once. */
  let lit = false;
  const burn = (n: number): void => {
    if (lit) return;
    lit = true;
    for (const d of doorsNow(world).filter((q) => q.form === FORM.square).sort((p, q) => Math.hypot(p.x - b.x[1], p.y - b.y[1]) - Math.hypot(q.x - b.x[1], q.y - b.y[1])).slice(0, n)) for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.door && Math.hypot(b.x[i] - d.x, b.y[i] - d.y) < 0.7) { hitsDoor(world, i, 0, 1, 0, 0); break; }
  };
  const reached = (): boolean => {
    const now = oathNow(world)!, f = formNow(world, FORM.square);
    if (part === 'row') return (formNow(world, FORM.row)?.y ?? 99) > 28;
    if (now.phase !== OATH_PHASE.walks && now.phase !== OATH_PHASE.open && now.phase !== OATH_PHASE.won) return false;
    if (part === 'walks') return !!f && f.y > mid.y - 9;
    if (part === 'holds') return now.winds > 0.5; // (before she speaks, so that no words hang over her)
    if (part === 'burns') { if (f && f.y > mid.y - 9) burn(1); return doorsNow(world).filter((d) => d.burnt > 0.1).length > 1; }
    if (f && f.y > mid.y - 7) burn(Math.ceil(f.n / 2));
    if (part === 'horn' && now.phase === OATH_PHASE.open && now.t > 150) b.hp[now.king] = 1; // (as in play: the doors have long come down)
    return part === 'horn' ? !!moment(world) : now.phase === OATH_PHASE.open;
  };
  for (let k = 0; k < 5400 && !reached(); k++) next();
  for (let k = 0; k < ticks; k++) next();
  return next;
}
