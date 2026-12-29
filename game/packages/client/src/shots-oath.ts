/**
 * The oath, played for a still (shots.ts `oath`, sim oath.ts and oath-king.ts). Which part: `row` (the levy come over the bridge), `walks` (the
 * ring walks), `sword` (the king's blow is about to come down over the doors on seat 0), `inside` (seat 0 is in there with him), `hands` (he
 * has called them under both), `burns` (a door burns, and the next), `open` (the ring is broken, and he comes), `holds` (Yrsa and the
 * knights shove it back at the way out), `horn` (the round is won, and everything stands still).
 */
import { ARCH, FORM, KIND, MAX_SEATS, NO_INPUT, OATH_PHASE, MOVE, doorsNow, formNow, hitsDoor, kingNow, moment, oathNow, oathSite, quantize, step, type World } from '@wizard-sim/sim';
import type { View3D } from './view3d/view3d';

export function stageOath(world: World, view: View3D, part: string, ticks: number): () => void {
  const b = world.bodies, { mid } = oathSite(world);
  /** Where each stands round the ring, or before the row: turns, and u from its middle. */
  const spots: readonly (readonly [number, number])[] = part === 'open' ? [[0.12, 5.5], [0.4, 6], [0.62, 5.5], [0.85, 6]] : part === 'sword' ? [[0.2, 6.3], [0.42, 8.5], [0.7, 8.5], [0.9, 8.5]] : part === 'inside' ? [[0.2, 2.6], [0.4, 8], [0.7, 8.4], [0.9, 8]] : part === 'hands' ? [[0.17, 9.5], [0.4, 9.5], [0.7, 9.5], [0.9, 9.5]] : [[0.17, 8], [0.4, 8], [0.66, 8.2], [0.88, 8]];
  const next = (): void => {
    const f = formNow(world, part === 'row' ? FORM.row : FORM.ring), ready = oathNow(world)!.phase !== OATH_PHASE.waits;
    const inputs = Array.from({ length: MAX_SEATS }, (_, s) => {
      if (!world.seats.active[s]) return NO_INPUT;
      const a = spots[s][0] * Math.PI * 2;
      const to = part === 'row' ? { x: (s - 0.5) * 3.2, y: (f?.y ?? 0) + 7 + s } : part === 'holds' ? { x: mid.x - 9 + s * 18, y: (f?.y ?? mid.y) - 3 } : f && ready ? { x: f.x + Math.cos(a) * spots[s][1], y: f.y + Math.sin(a) * spots[s][1] } : { x: b.x[s], y: b.y[s] }, stays = part === 'hands' && kingNow(world)!.hands.length > 0;
      const dx = to.x - b.x[s], dy = to.y - b.y[s], d = Math.hypot(dx, dy), go = d > 0.6 && !stays ? 127 / d : 0;
      return quantize({ ...NO_INPUT, moveX: dx * go, moveY: dy * go, aimX: ((f?.x ?? 0) - b.x[s]) * 32, aimY: ((f?.y ?? 0) - b.y[s]) * 32 });
    });
    // (in to him all at once, as a blink puts them)
    if (part === 'inside' && f && f.y > mid.y - 9 && Math.hypot(b.x[0] - f.x, b.y[0] - f.y) > 4) { b.x[0] = f.x + 1; b.y[0] = f.y + 2.6; }
    view.beforeStep(world); step(world, inputs); view.afterStep(world);
    for (let s = 0; s < MAX_SEATS; s++) b.hp[s] = b.maxHp[s];
  };
  /** Fire on the `n` doors of the ring nearest seat 1, once. */
  let lit = false;
  const burn = (n: number): void => {
    if (lit) return;
    lit = true;
    for (const d of doorsNow(world).filter((q) => q.form === FORM.ring).sort((p, q) => Math.hypot(p.x - b.x[1], p.y - b.y[1]) - Math.hypot(q.x - b.x[1], q.y - b.y[1])).slice(0, n)) for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.door && Math.hypot(b.x[i] - d.x, b.y[i] - d.y) < 0.7) { hitsDoor(world, i, 0, 1, 0, 0); break; }
  };
  const reached = (): boolean => {
    const now = oathNow(world)!, f = formNow(world, FORM.ring);
    if (part === 'row') return (formNow(world, FORM.row)?.y ?? 99) > 28;
    if (now.phase !== OATH_PHASE.walks && now.phase !== OATH_PHASE.open && now.phase !== OATH_PHASE.won) return false;
    if (part === 'walks') return !!f && f.y > mid.y - 9;
    const does = kingNow(world)!;
    if (part === 'sword') return !!f && f.y > mid.y - 9 && does.move === MOVE.over && does.t > 0.78;
    if (part === 'inside') return !!f && does.move === MOVE.round && does.t > 0.72;
    if (part === 'hands') return does.hands.some((h) => h.t > 0.6);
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
