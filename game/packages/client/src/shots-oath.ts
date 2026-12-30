/**
 * The oath, played for a still (shots.ts `oath`, sim oath.ts and oath-king.ts). Which part: `row` (the levy come over the bridge), `walks` (the
 * ring walks), `sword` (the king's blow is about to come down over the doors on seat 0), `inside` (seat 0 is in there with him), `hands` (he
 * has called them under both), `burns` (a door burns, and the next), `open` (the ring is broken, and he comes), `holds` (Yrsa and the
 * knights shove it back at the way out), `yrsa` (the same, with a wizard on each side of her), `mark` and `ward` (seat 0 has a ward ready for her; and has given it), `horn` (the round is won, and everything
 * stands still), `film` (to be stepped on: seat 0 draws his blows and seat 1 burns the doors, half of which catch after a second, and he comes).
 */
import { ARCH, BTN, DOOR_IS, EL, FORM, KIND, MAX_SEATS, NO_INPUT, OATH_PHASE, MOVE, doorsNow, formNow, hitsDoor, kingNow, moment, oathNow, oathSite, quantize, step, type PlayerInput, type World } from '@wizard-sim/sim';
import { LATER, stageLater } from './shots-oath-later';
import type { View3D } from './view3d/view3d';

export function stageOath(world: World, view: View3D, part: string, ticks: number): () => void {
  if (LATER.includes(part)) return stageLater(world, view, part, ticks);
  const b = world.bodies, { mid } = oathSite(world);
  const beside = part === 'yrsa' || part === 'mark' || part === 'ward';
  /** Where each stands round the ring, or before the row: turns, and u from its middle. */
  const spots: readonly (readonly [number, number])[] = part === 'open' ? [[0.12, 5.5], [0.4, 6], [0.62, 5.5], [0.85, 6]] : part === 'sword' ? [[0.2, 6.3], [0.42, 8.5], [0.7, 8.5], [0.9, 8.5]] : part === 'inside' ? [[0.2, 2.6], [0.4, 8], [0.7, 8.4], [0.9, 8]] : part === 'film' ? [[0.2, 6.2], [0.45, 7.6], [0.7, 8.5], [0.9, 8.5]] : part === 'hands' ? [[0.17, 9.5], [0.4, 9.5], [0.7, 9.5], [0.9, 9.5]] : [[0.17, 8], [0.4, 8], [0.66, 8.2], [0.88, 8]];
  /** The film's own ticks, and what each does in them: Fire for a while, then a breath, and away from him as a blow comes; seat 0 casts only once he is out. */
  let shown = -1;
  const plays = (s: number, go: { moveX: number; moveY: number }): PlayerInput => {
    const now = oathNow(world)!, king = kingNow(world)!, k = now.king, open = now.phase === OATH_PHASE.open, me = { x: b.x[s], y: b.y[s] }, beat = (shown + s * 45) % 110, casts = s > 0 || open;
    const door = doorsNow(world).filter((d) => d.form === FORM.ring && d.is === DOOR_IS.up && !d.burnt).sort((p, q) => Math.hypot(p.x - me.x, p.y - me.y) - Math.hypot(q.x - me.x, q.y - me.y))[0], at = open || !door ? { x: b.x[k], y: b.y[k] } : door;
    const dx = me.x - b.x[k], dy = me.y - b.y[k], l = Math.hypot(dx, dy) || 1, flees = king.how && king.t > 0.45 && king.t < king.how.winds && l < king.how.reach + 0.8;
    const move = flees ? { moveX: (dx / l) * 127, moveY: (dy / l) * 127 } : open ? { moveX: 0, moveY: 0 } : go;
    return quantize({ ...NO_INPUT, ...move, aimX: (at.x - me.x) * 32, aimY: (at.y - me.y) * 32, press0: casts && beat === 0 ? EL.fire : 0, buttons: casts && beat > 1 && beat < 80 ? BTN.force : 0 });
  };
  const next = (): void => {
    const f = formNow(world, part === 'row' ? FORM.row : FORM.ring), ready = oathNow(world)!.phase !== OATH_PHASE.waits;
    const inputs = Array.from({ length: MAX_SEATS }, (_, s) => {
      if (!world.seats.active[s]) return NO_INPUT;
      const a = spots[s][0] * Math.PI * 2;
      const to = part === 'row' ? { x: (s - 0.5) * 3.2, y: (f?.y ?? 0) + 7 + s } : beside ? { x: b.x[oathNow(world)!.yrsa] + (s ? 5 : -5), y: b.y[oathNow(world)!.yrsa] - 0.5 } : part === 'holds' ? { x: mid.x - 9 + s * 18, y: (f?.y ?? mid.y) - 3 } : f && ready ? { x: f.x + Math.cos(a) * spots[s][1], y: f.y + Math.sin(a) * spots[s][1] } : { x: b.x[s], y: b.y[s] }, stays = part === 'hands' && kingNow(world)!.hands.length > 0;
      const dx = to.x - b.x[s], dy = to.y - b.y[s], d = Math.hypot(dx, dy), go = d > 0.6 && !stays ? 127 / d : 0;
      if (part === 'film' && shown >= 0) return plays(s, { moveX: dx * go, moveY: dy * go });
      // (the ward: its rune as she stands at the way out, then Self with the cursor on her)
      const i = oathNow(world)!.yrsa, near = beside && part !== 'yrsa' && s === 0 && i >= 0 && Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) < 7;
      if (near) {
        const loaded = world.seats.queueLen[0] > 0, given = world.seats.wardBy.some((q, k) => world.seats.ward[k] > 0 && q === 0);
        return quantize({ ...NO_INPUT, moveX: dx * go, moveY: dy * go, aimX: (b.x[i] - b.x[0]) * 32, aimY: (b.y[i] - b.y[0]) * 32, press0: !loaded && !given && world.clock[0] % 40 === 0 ? EL.shield : 0, buttons: part === 'ward' && loaded && !given && world.clock[0] % 40 === 10 ? BTN.self : 0 });
      }
      return quantize({ ...NO_INPUT, moveX: dx * go, moveY: dy * go, aimX: ((f?.x ?? 0) - b.x[s]) * 32, aimY: ((f?.y ?? 0) - b.y[s]) * 32 });
    });
    // (in to him all at once, as a blink puts them)
    if (part === 'inside' && f && f.y > mid.y - 9 && Math.hypot(b.x[0] - f.x, b.y[0] - f.y) > 4) { b.x[0] = f.x + 1; b.y[0] = f.y + 2.6; }
    if (shown >= 0 && ++shown === 75) burn(Math.ceil((f?.n ?? 0) / 2));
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
    if (part === 'walks' || part === 'film') return !!f && f.y > mid.y - 9;
    const does = kingNow(world)!;
    if (part === 'sword') return !!f && f.y > mid.y - 9 && does.move === MOVE.over && does.t > 0.92;
    if (part === 'inside') return !!f && does.move === MOVE.round && does.t > 0.74;
    if (part === 'hands') return does.hands.some((h) => h.t > 0.6);
    if (part === 'holds' || beside) return now.winds > 0.5 && (part === 'holds' || !does.hands.length); // (before she speaks, so that no words hang over her)
    if (part === 'burns') { if (f && f.y > mid.y - 9) burn(1); return doorsNow(world).filter((d) => d.burnt > 0.1).length > 1; }
    if (f && f.y > mid.y - 7) burn(Math.ceil(f.n / 2));
    if (part === 'horn' && now.phase === OATH_PHASE.open && now.t > 150) b.hp[now.king] = 1; // (as in play: the doors have long come down)
    return part === 'horn' ? !!moment(world) : now.phase === OATH_PHASE.open;
  };
  for (let k = 0; k < 5400 && !reached(); k++) next();
  if (part === 'film') shown = 0;
  for (let k = 0; k < ticks; k++) next();
  return next;
}
