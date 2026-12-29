/**
 * The ox who follows a bell, played for a still (shots.ts `ox`, sim ox.ts): seat 0 takes the bell and leads him by the road's markers,
 * seat 1 walks in the furrow behind him and the others beside him, and now and then a goblin near a wizard falls. `to`: the marker seat 0 has come to, then `ticks` on.
 */
import { BTN, KIND, MAX_SEATS, NO_INPUT, THING, markerOf, oxNow, quantize, step, thingOf, type World } from '@wizard-sim/sim';
import type { View3D } from './view3d/view3d';

/** The way he is led: markers of the room, and the gap beside the log fence (sim u). */
const WAY: readonly (string | readonly [number, number])[] = ['bell-0', 'way-0', 'way-1', 'way-2', 'way-3', [50, -29.7], [54, -29.7], 'way-4', 'hook-0'];

export function stageOx(world: World, view: View3D, to: string, ticks: number): () => void {
  const b = world.bodies;
  let leg = 0, use = false;
  const next = (stands = false): void => {
    const spot = WAY[leg], m = typeof spot === 'string' ? markerOf(world.def, spot)! : { x: spot[0], y: spot[1] }, o = oxNow(world)!, bell = thingOf(world, THING.bell)!;
    const waits = stands || (bell.by === 0 && Math.hypot(o.chest[0] - b.x[0], o.chest[1] - b.y[0]) > 13);
    const inputs = Array.from({ length: MAX_SEATS }, (_, s) => {
      if (!world.seats.active[s]) return NO_INPUT;
      const back = [0, 9.5, 1.5, 6][s], a = o.face * Math.PI * 2, side = [0, 0.8, -4.4, 4.4][s];
      const [x, y] = s ? [o.chest[0] - Math.cos(a) * back - Math.sin(a) * side, o.chest[1] - Math.sin(a) * back + Math.cos(a) * side] : [m.x, m.y];
      const dx = x - b.x[s], dy = y - b.y[s], d = Math.hypot(dx, dy), go = d > 0.5 && !(s === 0 && waits) ? 127 / d : 0;
      return quantize({ ...NO_INPUT, moveX: dx * go, moveY: dy * go, buttons: s === 0 && use ? BTN.use : 0 });
    });
    use = false;
    view.beforeStep(world); step(world, inputs); view.afterStep(world);
    for (let s = 0; s < MAX_SEATS; s++) b.hp[s] = b.maxHp[s];
    if (world.clock[0] % 70 === 0) for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) < 2.5) { b.hp[i] = 0; break; }
    if (!stands && Math.hypot(b.x[0] - m.x, b.y[0] - m.y) < 1.2 && leg < WAY.length - 1) { if (leg === 0) use = true; leg++; }
  };
  for (let k = 0; k < 9000 && WAY[leg - 1] !== to; k++) next();
  for (let k = 0; k < ticks; k++) next(true);
  return () => next(true);
}
