// X answers wherever somebody would think to press it: 1.2 u or more past where a wizard stands who has walked up to the
// thing from any side (design/2026-12-25-x-reaches-past-the-touch).
import { describe, expect, it } from 'vitest';
import { BASIN, BASIN_PHASE, BAY, FLAME, KIND, LAMP, MAX_SEATS, QUARRY, T, createWorld, markerOf, step, type World } from '../src';
import { BA, byWell } from '../src/basin';
import { flameSite } from '../src/flame';
import { byStore } from '../src/harbor';
import { lampAt } from '../src/lighthouse';
import { WORKS, machineNear, workOf } from '../src/mending-at';
import { goTo, inputs } from './ice-play';

/** u past the touch that X must reach, and u from the middle past which a wizard who stopped was stopped by something else. */
const SPARE = 1.2, OTHER = 5.5;

interface Place { checkpoint: string; middle: (w: World) => [number, number]; reach: number }
/** One for each of mending-at.ts's WORKS, by name. */
const PLACES: Record<string, Place> = {
  flameWork: { checkpoint: 'shield', middle: (w) => { const o = flameSite(w.def)!; return [o.x + o.well[0], o.y + o.well[1]]; }, reach: FLAME.wellReach },
  basinWork: { checkpoint: 'water', middle: (w) => byWell(w, [0, 0]), reach: BASIN.reach },
  doorsWork: { checkpoint: 'harbor', middle: (w) => byStore(w, [0, 0]), reach: BAY.haul },
  lampWork: { checkpoint: 'lighthouse', middle: lampAt, reach: LAMP.reach },
  quarryWork: { checkpoint: 'quarry', middle: (w) => { const m = markerOf(w.def, 'earth-well')!; return [m.x, m.y]; }, reach: QUARRY.reach },
};

/** A wizard set down at `from` of the middle who walks at it until they are stopped: where they end, u from the middle. */
function walkIn(w: World, [cx, cy]: [number, number], a: number, from: number): number {
  const b = w.bodies;
  b.x[0] = cx + Math.cos(a) * from; b.y[0] = cy + Math.sin(a) * from; b.vx[0] = b.vy[0] = b.kx[0] = b.ky[0] = 0;
  for (let t = 0; t < 150; t++) {
    for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) b.kind[i] = KIND.none;
    b.hp[0] = b.maxHp[0]; b.downed[0] = 0; b.down[0] = 0;
    step(w, inputs({ 0: goTo(w, 0, cx, cy) }));
  }
  return Math.hypot(b.x[0] - cx, b.y[0] - cy);
}

describe('X at a machine', () => {
  it('has a place listed here for every machine', () => {
    expect(Object.keys(PLACES)).toEqual(WORKS.map((f) => f.name));
  });

  it.each(Object.entries(PLACES))('%s reaches past whoever touches it', (_name, place) => {
    const w = createWorld(5, 1, { room: 'opening', checkpoint: place.checkpoint }), middle = place.middle(w);
    w.bodies.x[0] = middle[0] + place.reach + 3; w.bodies.y[0] = middle[1];
    for (let t = 0; t < 30; t++) step(w, inputs({}));
    for (let d = 0; d < 32; d++) {
      const stop = walkIn(w, middle, (d / 32) * 2 * Math.PI, place.reach + 2.5);
      if (stop < OTHER) expect(place.reach, `from side ${d} of 32, stopped at ${stop.toFixed(2)}`).toBeGreaterThanOrEqual(stop + SPARE - 1e-6);
    }
  });

  it('reaches the glowing stones by the Earth well, where a new player stood (issue 851)', () => {
    expect(QUARRY.reach).toBeGreaterThanOrEqual(Math.hypot(1.8, 4.4) + 0.4);
  });
});

describe('the work at a machine', () => {
  it('is told to anybody within reach, holding X or not, so a friend who let go still sees it', () => {
    const w = createWorld(5, 1, { room: 'opening', checkpoint: 'water' }), [x, y] = PLACES.basinWork.middle(w);
    w.bodies.x[0] = x + 3; w.bodies.y[0] = y;
    for (let t = 0; t < 30; t++) step(w, inputs({}));
    w.basin!.state[BA.phase] = BASIN_PHASE.well; w.basin!.state[BA.hands] = T(BASIN.hands) / 2; // half done, by a friend
    for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) w.bodies.kind[i] = KIND.none;
    expect(machineNear(w, 0)?.k).toBeCloseTo(0.5, 1);
    expect(workOf(w, 0)).toBeNull();
  });
});
