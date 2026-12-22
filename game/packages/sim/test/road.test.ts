// The way to the infirmary (road.ts): straw goblins by the tipped cart, three clumps of thorns across the road, cut with the blade.
import { describe, expect, it } from 'vitest';
import { ARCH, BTN, EL, KIND, MAX_BODIES, MAX_SEATS, NO_INPUT, ROAD, createWorld, quantize, roadGroups, roadStanding, step, type PlayerInput, type World } from '../src';
import { remaining } from '../src/encounter';

const NONE: PlayerInput[] = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
const run = (w: World, ticks: number) => { for (let i = 0; i < ticks; i++) step(w, NONE); };
const bodies = (w: World, arch: number): number[] => {
  const out: number[] = [];
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === arch) out.push(i);
  return out;
};
const stand = (w: World, x: number, y: number) => { w.bodies.x[0] = x; w.bodies.y[0] = y; w.bodies.vx[0] = w.bodies.vy[0] = 0; };
/** Seat 0 with the plain blade stands just west of a clump and Sweeps it, then waits it out. */
function sweep(w: World): void {
  w.seats.weapon[0] = EL.sigil; w.seats.weaponUses[0] = 99;
  const inp = (buttons: number): PlayerInput[] => [quantize({ ...NO_INPUT, buttons, aimX: 32, aimY: 0 }), NO_INPUT, NO_INPUT, NO_INPUT];
  step(w, inp(0));
  step(w, inp(BTN.area));
  for (let t = 0; t < 90; t++) step(w, inp(0));
}
const middle = (w: World, g: number) => {
  const ms = roadGroups(w.def)[g].markers;
  return { x: Math.min(...ms.map((m) => m.x)), y: ms.reduce((a, m) => a + m.y, 0) / ms.length };
};

describe('the road to the infirmary', () => {
  it('has the straw and three clumps, each thicker than the last', () => {
    const w = createWorld(7, 1, { room: 'opening' });
    const g = roadGroups(w.def);
    expect(g.map((o) => o.id)).toEqual(['straw', 'thorns-0', 'thorns-1', 'thorns-2']);
    expect(g.map((o) => o.markers.length)).toEqual([3, 5, 7, 10]);
  });

  it('lays every knot and straw on its marker, clear of walls', () => {
    const w = createWorld(7, 1, { room: 'opening' });
    for (const g of roadGroups(w.def)) {
      stand(w, g.markers[0].x - 8, g.markers[0].y);
      run(w, 2);
    }
    for (const g of roadGroups(w.def)) for (const m of g.markers) {
      const arch = g.id === 'straw' ? ARCH.loose : ARCH.thorns;
      const off = Math.min(...bodies(w, arch).map((i) => Math.hypot(w.bodies.x[i] - m.x, w.bodies.y[i] - m.y)));
      expect(off, m.id).toBeLessThan(0.05);
    }
  });

  it('lays a group only when someone is near, and none of it counts in a fight', () => {
    const w = createWorld(7, 1, { room: 'opening' });
    run(w, 2);
    expect(bodies(w, ARCH.thorns)).toHaveLength(0);
    const before = remaining(w);
    const m = roadGroups(w.def)[1].markers[0];
    stand(w, m.x - 10, m.y);
    run(w, 2);
    expect(bodies(w, ARCH.thorns)).toHaveLength(5);
    expect(remaining(w)).toBe(before);
  });

  it('one Sweep of the plain blade clears a clump, all but the back of the ramp one, and scratches lightly', () => {
    for (const [g, most] of [[1, 0], [2, 0], [3, 2]]) {
      const w = createWorld(7, 1, { room: 'opening' });
      const at = middle(w, g), n = roadGroups(w.def)[g].markers.length;
      stand(w, at.x - 0.8, at.y);   // walked up to the first knot
      run(w, 2);
      const hp = w.bodies.hp[0];
      expect(roadStanding(w, g)).toBe(n);
      sweep(w);
      expect(roadStanding(w, g), `thorns ${g}`).toBeLessThanOrEqual(most);
      expect(hp - w.bodies.hp[0]).toBeGreaterThan(0);
      expect(hp - w.bodies.hp[0]).toBeLessThanOrEqual(ROAD.scratch);
      if (most) {   // a step on and a second one finishes it
        stand(w, at.x + 0.4, at.y);
        sweep(w);
        expect(roadStanding(w, g)).toBe(0);
      }
    }
  });

  it('the straw is cut by the blade and gives nothing back', () => {
    const w = createWorld(7, 1, { room: 'opening' });
    const m = roadGroups(w.def)[0].markers[0];
    stand(w, m.x - 1, m.y);
    run(w, 2);
    const n = bodies(w, ARCH.loose).length, hp = w.bodies.hp[0];
    expect(n).toBe(3);
    sweep(w);
    expect(bodies(w, ARCH.loose).length).toBeLessThan(n);
    expect(w.bodies.hp[0]).toBe(hp);
  });
});
