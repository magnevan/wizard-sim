/**
 * The fight for the yoke, played for a still (shots.ts `yoke`, sim furrow-yard.ts). Seat 0 takes the bell to where he should pull to and puts it
 * down; the others stand by. Which part: `slack` (the start of a round), `taut` (he pulls at a root), `open` (no root holds him), `hung`
 * (round 3 with the bell on its hook), `ferns` (three of them on his legs), `tears` (the round is won, and the world stands still), `end` (he lies at his door).
 */
import { BTN, KIND, MAX_SEATS, NO_INPUT, OX_DOES, THING, markerOf, moment, oxNow, quantize, step, thingOf, yokeNow, yokeSite, type World } from '@wizard-sim/sim';
import type { View3D } from './view3d/view3d';

export function stageYoke(world: World, view: View3D, part: string, ticks: number): () => void {
  const b = world.bodies, site = yokeSite(world)!, hook = markerOf(world.def, 'hook-0')!, hangs = part !== 'slack' && part !== 'taut' && part !== 'open' && part !== 'tears';
  let used = 0, since = 0;
  for (let s = 0; s < MAX_SEATS; s++) if (world.seats.active[s]) { b.x[s] = site.mid.x - 10 - s; b.y[s] = site.mid.y + 5 + s * 1.5; }
  const next = (): void => {
    const o = oxNow(world)!, y = yokeNow(world)!, bell = thingOf(world, THING.bell)!, has = bell.by === 0;
    if (bell.by >= MAX_SEATS) b.hp[bell.by] = 0;
    // (he has come to it and nothing pulls him tight: it is fetched for the next one)
    if (since && !hangs && o.does === OX_DOES.stands && o.t > 30 && !y.open) since = 0;
    // (across the yard from the first root, or to the hook)
    const r = y.roots[0], away = r ? Math.atan2(site.mid.y - r.y, site.mid.x - r.x) : -0.4;
    const to = part === 'slack' ? { x: b.x[0], y: b.y[0] } : hangs ? { x: hook.x, y: hook.y + 1.6 } : { x: site.mid.x + Math.cos(away) * 13, y: site.mid.y + Math.sin(away) * 13 };
    const goal = has || bell.fixed || since ? to : bell, there = Math.hypot(goal.x - b.x[0], goal.y - b.y[0]) < 1;
    const presses = there && part !== 'slack' && world.clock[0] - used > 20 && (!has ? !since && !bell.fixed : true);
    if (presses) { used = world.clock[0]; if (has) since = used; }
    const inputs = Array.from({ length: MAX_SEATS }, (_, s) => {
      if (!world.seats.active[s]) return NO_INPUT;
      const a = o.face * Math.PI * 2 + 2.2 + s, spot = s ? { x: o.chest[0] + Math.cos(a) * 6.5, y: o.chest[1] + Math.sin(a) * 6.5 } : goal;
      const dx = spot.x - b.x[s], dy = spot.y - b.y[s], d = Math.hypot(dx, dy), go = d > 0.7 ? 127 / d : 0;
      return quantize({ ...NO_INPUT, moveX: dx * go, moveY: dy * go, buttons: s === 0 && presses ? BTN.use : 0 });
    });
    view.beforeStep(world); step(world, inputs); view.afterStep(world);
    for (let s = 0; s < MAX_SEATS; s++) b.hp[s] = b.maxHp[s];
  };
  /** What his friends strike, done for them: the taut roots, or the yoke. */
  const cut = (): void => { const y = yokeNow(world)!; for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && y.roots.some((r) => r.taut && Math.hypot(r.x - b.x[i], r.y - b.y[i]) < r.long) && b.r[i] < 0.7 && i !== y.body) b.hp[i] = 0; };
  const reached = (): boolean => {
    const y = yokeNow(world)!, o = oxNow(world)!;
    if (part === 'slack') return true;
    if (part === 'taut') return y.roots.some((r) => r.taut);
    if (part === 'ferns') return y.ferns.filter((f) => f.on).length > 2;
    if (part === 'open') { cut(); return y.open; }
    if (part === 'tears') { cut(); if (y.open && y.body >= 0) b.hp[y.body] = 0; return !!moment(world); }
    if (part === 'hung') return y.open;
    if (y.open && y.body >= 0) b.hp[y.body] = 0;
    return o.t > 20 && y.phase === 5;
  };
  for (let k = 0; k < 5400 && !reached(); k++) next();
  for (let k = 0; k < ticks; k++) next();
  return next;
}
