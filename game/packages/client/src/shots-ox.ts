/**
 * The ox who follows a bell, played for a still (shots.ts `ox`, sim ox.ts): seat 0 takes the bell and leads him by the road's markers,
 * seat 1 walks in the furrow behind him and the others beside him, and now and then a goblin near a wizard falls. `to`: the marker seat 0 has come to, then `ticks` on.
 */
import { AI, ARCH, ARCHETYPES, BTN, EL, KIND, MAX_SEATS, NO_INPUT, THING, YOKE_GIFT, charging, farmSite, floorDisc, layOx, markerOf, moveThing, oxNow, quantize, startYoke, step, thingOf, yokeNow, type World } from '@wizard-sim/sim';
import { stageYoke } from './shots-yoke';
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

/** What there is to see on a land of the long furrow: the start; the furrow to the knee and over their heads; the camp, the field being loaded; the bell carried with the ox after it; the road home, and the farm as he comes there, each round of the fight for his yoke, his sleep at his door, and the land after it. */
export type FurrowLandMoment = 'start' | 'knee' | 'tall' | 'camp' | 'shifts' | 'loading' | 'fire' | 'burnt' | 'field' | 'well' | 'wallow' | 'charge' | 'runner' | 'road' | 'farm' | 'round-1' | 'round-2' | 'round-3' | 'end' | 'stone' | 'gift' | 'after';

/** Two wizards set down there, on whatever land it is (sim furrow-land.ts), then `ticks` on. */
export function stageFurrowLand(world: World, view: View3D, what: FurrowLandMoment, ticks: number): () => void {
  const b = world.bodies, at = (id: string): { x: number; y: number } => markerOf(world.def, id)!, bell = () => thingOf(world, THING.bell)!;
  const put = (x: number, y: number): void => { for (let s = 0; s < MAX_SEATS; s++) if (world.seats.active[s]) { b.x[s] = x + s * 2; b.y[s] = y + s * 0.8; b.vx[s] = b.vy[s] = 0; b.wet[s] = b.soak[s] = b.chill[s] = 0; } }; // (dry, though it be a stream they were put in on the way)
  const go = (n: number, x: number, y: number, still = true): void => {
    for (let k = 0; k < n; k++) {
      if (still || !k) put(x, y);
      view.beforeStep(world); step(world, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(world);
      for (let s = 0; s < MAX_SEATS; s++) b.hp[s] = b.maxHp[s];
    }
  };
  /** Seat 0 with the bell at furrow marker `n`, and the ox on his way to it some markers back, towards where the bell was. */
  const leads = (n: number): void => {
    const p = at(`furrow-${n}`), from = at(`furrow-${n + 3}`);
    moveThing(world, bell().k, p.x, p.y); put(p.x, p.y);
    layOx(world, from.x, from.y, Math.atan2(p.y - from.y, p.x - from.x) / (Math.PI * 2));
    view.beforeStep(world); step(world, [quantize({ ...NO_INPUT, buttons: BTN.use }), ...Array.from({ length: MAX_SEATS - 1 }, () => NO_INPUT)]); view.afterStep(world);
  };
  let last = 0; while (markerOf(world.def, `furrow-${last + 1}`)) last++;
  const nearest = (m: { x: number; y: number }): number => Array.from({ length: last + 1 }, (_, n) => n).reduce((best, n) => (Math.hypot(at(`furrow-${n}`).x - m.x, at(`furrow-${n}`).y - m.y) < Math.hypot(at(`furrow-${best}`).x - m.x, at(`furrow-${best}`).y - m.y) ? n : best), 0);
  const place = (id: string, dy: number, secs: number): void => { const m = at(id); go(100, m.x, m.y + 45); go(Math.round(secs * 60), m.x, m.y + dy); };
  if (what === 'start') place('turid-0', 3.4, 2.2);
  else if (what === 'knee' || what === 'tall') { const m = at(`furrow-${Math.round(last * (what === 'knee' ? 0.68 : 0.22))}`); go(40, m.x, m.y); }
  else if (what === 'camp') place('fire', 11, 0.6);
  else if (what === 'loading') place('loading', 8, 0.6);
  else if (what === 'shifts') { const m = at('shifts-0'); go(30, m.x - 1, m.y + 4); }
  else if (what === 'fire' || what === 'burnt') { const m = at('loading-load'); place('loading-load', 12, 0.4); floorDisc(world, m.x, m.y, 2.6, EL.fire, 2, 0); go(what === 'fire' ? 360 : 1300, m.x, m.y + 12); }
  else if (what === 'field') place('oatfield-0', 9, 0.8);
  else if (what === 'well') place('springwell-at-0', 9.5, 5);
  else if (what === 'wallow') place('wallow-0', 8, 0.8);
  else if (what === 'stone') { const m = at('stone-came'); go(40, m.x - 1.5, m.y + 4.5); }
  else if (what === 'charge') {
    // (they wake as somebody comes near; then the great one at its line, just before it runs)
    const m = at('wallow-0'), ready = (): boolean => b.ai.some((ai, i) => ai === AI.windup && b.arch[i] === ARCH.greatBoar && b.kind[i] === KIND.enemy && charging(world, i) && b.aiT[i] > 0.9 * 60 * ARCHETYPES[b.arch[i]].charge!.windup);
    place('wallow-0', 12, 0.4); go(36, m.x, m.y + 7);
    for (let n = 0; n < 1500 && !ready(); n++) go(1, m.x, m.y + 11);
  }
  else if (what === 'runner') { const m = bell(); go(240, m.x, m.y + 32); const n = bell(); go(12, n.x - 3, n.y + 6.5); }
  else if (what === 'road') { const n = nearest(at('roadhome')) + 2; leads(n); const p = at(`furrow-${n - 1}`); go(110, p.x, p.y); }
  else {
    leads(1); const p = at('furrow-0'), y = farmSite(world);
    if (what === 'farm') { go(300, p.x, p.y); go(100, y.mid.x + 4, y.mid.y - 2); }
    else {
      const round = { 'round-1': 0, 'round-2': 1 }[what as string] ?? 2;
      layOx(world, y.mid.x, y.mid.y, 0.75); startYoke(world, y, round);
      const on = stageYoke(world, view, round < 2 ? 'taut' : what === 'round-3' ? 'hung' : 'end', what === 'after' ? 60 : ticks + (what === 'end' ? 260 : 90));
      if (what !== 'after' && what !== 'gift') return on;
      // (as she begins to say it: the card only shows for what is given while the page looks on, so window.__advance(200) runs into it)
      if (what === 'gift') { for (let n = 0; n < 1800 && yokeNow(world)?.line !== YOKE_GIFT; n++) go(1, y.turid.x - 2, y.turid.y + 3); return () => go(1, y.turid.x - 2, y.turid.y + 3, false); }
      go(1200, y.turid.x - 2, y.turid.y + 3);
    }
  }
  const x = b.x[0], y = b.y[0];
  go(ticks, x, y);
  return () => go(1, x, y, false);
}
