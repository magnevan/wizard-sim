/**
 * The oath's second and third rounds, played for a still (shots-oath.ts; sim oath-march.ts, oath-door.ts), with &at=king-2 or king-3. Which part:
 * `army` (the ranks come through, and the wizards stand between the files), `stone` (one of his is on its way), `drum` (seat 0 burns a drummer),
 * `down` (both drums are silent, and he is among the levy), `tears` (he throws the horn away and takes his door), `door` (he hammers at Yrsa),
 * `turns` (he swings round at whoever hurt him), `goes` (he has broken through, on his way to the small barrows), `home` (Yrsa sends them home).
 */
import { BTN, EL, MARCH, MAX_SEATS, NO_INPUT, OATH_PHASE, SLAB, SLAB_MOVE, marchNow, moment, oathNow, oathSite, quantize, slabNow, step, type PlayerInput, type World } from '@wizard-sim/sim';
import type { View3D } from './view3d/view3d';

export const LATER = ['army', 'stone', 'drum', 'down', 'tears', 'door', 'turns', 'goes', 'home'];

export function stageLater(world: World, view: View3D, part: string, ticks: number): () => void {
  const b = world.bodies, P = OATH_PHASE, { mid } = oathSite(world);
  /** Clear of the files that come at him: to the middle of the nearest lane. */
  const lane = (x: number, y: number): number => {
    let best = x, room = 99;
    for (const q of marchNow(world)?.blocks ?? []) for (const i of q.members) if (Math.abs(b.y[i] - y) < 7 && Math.abs(b.x[i] - x) < room) { room = Math.abs(b.x[i] - x); best = b.x[i] + (x >= b.x[i] ? 1 : -1) * MARCH.files * 0.5; }
    return room < 1.6 ? best : x;
  };
  const input = (s: number): PlayerInput => {
    const now = oathNow(world)!, k = now.king, m = marchNow(world), slab = slabNow(world), x = b.x[s], y = b.y[s], drummer = m?.blocks[s % 2]?.drummer ?? -1;
    let gx = mid.x + (s ? 5.2 : -5.2), gy = mid.y + 1, at = k, burns = false;
    if (now.phase === P.march || now.phase === P.climbs) {
      if (part !== 'army' && part !== 'stone' && drummer >= 0) { gx = b.x[drummer] + (s % 2 ? -1 : 1); gy = b.y[drummer] + 5; at = drummer; burns = true; }
      gx = lane(gx, y);
    } else if (now.phase === P.down && k >= 0) { const far = part === 'down' ? 8 : 5; gx = b.x[k] + (s ? far : -far); gy = b.y[k] + 2.6; burns = now.stage === 1; }
    else if (slab && k >= 0) { const a = (b.face[k] + 0.5 + (s ? 0.09 : -0.09)) * Math.PI * 2, far = slab.move === SLAB_MOVE.swing ? 6.6 : 5.2; gx = b.x[k] + Math.cos(a) * far; gy = b.y[k] + Math.sin(a) * far; burns = part === 'turns'; }
    const dx = gx - x, dy = gy - y, d = Math.hypot(dx, dy), go = d > 0.5 ? 127 / d : 0, beat = (world.clock[0] + s * 50) % 110;
    burns &&= at >= 0 && Math.hypot(b.x[at] - x, b.y[at] - y) < 7;
    return quantize({ ...NO_INPUT, moveX: dx * go, moveY: dy * go, aimX: ((at < 0 ? mid.x : b.x[at]) - x) * 32, aimY: ((at < 0 ? mid.y : b.y[at]) - y) * 32, press0: burns && beat === 0 ? EL.fire : 0, buttons: burns && beat > 1 && beat < 85 ? BTN.force : 0 });
  };
  const next = (): void => {
    view.beforeStep(world); step(world, Array.from({ length: MAX_SEATS }, (_, s) => (world.seats.active[s] ? input(s) : NO_INPUT))); view.afterStep(world);
    for (let s = 0; s < MAX_SEATS; s++) b.hp[s] = b.maxHp[s];
  };
  const reached = (): boolean => {
    const now = oathNow(world)!, m = marchNow(world), slab = slabNow(world), k = now.king, on = moment(world)?.name;
    if (part === 'army') return !!m?.blocks[0].on && m.blocks[0].goes > 0 && m.blocks[0].y > mid.y - 2;
    if (part === 'stone') return !!m?.stones.some((q) => q.k > 0.45);
    if (part === 'drum') return !!m && m.blocks[0].drummer >= 0 && b.hp[m.blocks[0].drummer] < b.maxHp[m.blocks[0].drummer] * 0.6;
    if (now.phase === P.march && now.t > 240) for (const q of m!.blocks) if (q.drummer >= 0) b.hp[q.drummer] = 0;
    if (part === 'down') return now.shoving > 0.4;
    if (part === 'tears' && now.phase === P.down && now.stage === 1) b.hp[k] = 1;
    if (part === 'tears') return on === 'tears';
    if (part === 'door') return now.phase === P.door && !!slab && slab.blows > 0 && slab.move === SLAB_MOVE.hammer && slab.t > SLAB.hammer.winds;
    if (part === 'turns') return !!slab && slab.move === SLAB_MOVE.swing && slab.t > SLAB.swing.winds - 0.05;
    if (part === 'goes') return now.phase === P.goes && now.t > 200;
    if (now.phase === P.door && now.t > 90) b.hp[k] = 1;
    return on === 'dismissed';
  };
  for (let k = 0; k < 5400 && !reached(); k++) next();
  for (let k = 0; k < ticks; k++) next();
  return next;
}
