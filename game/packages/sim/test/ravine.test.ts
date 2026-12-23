/** The ravine west of the opening's battery: its brink stops whoever comes to it however they come, and nobody gets round the glass there. */
import { describe, expect, it } from 'vitest';
import { ARCH, BTN, CELL, KIND, MAX_SEATS, NO_INPUT, T, createWorld, glassEndAt, quantize, spawnEnemy, step, type PlayerInput, type World } from '../src';
import { siteOf } from '../src/battery';
import { fireSpell } from '../src/effects';
import { compile } from '../src/compile';
import { queueFromCounts } from '../src/elements';
import { addKnock } from '../src/hit';

const world = (): World => createWorld(1, 1, { room: 'opening', checkpoint: 'battery-repair' });
const { def } = world(), { brink, wallY } = siteOf(def);
const floor = (x: number, y: number) => def.terrain[Math.floor((y + def.h / 2) / CELL)]?.[Math.floor((x + def.w / 2) / CELL)] === '.';
const MID = (brink![0] + brink![1]) / 2;
/** Each bank's edge at y: the last floor going from its pylon toward the water. */
const edge = (side: -1 | 1, y: number): number => { let x = brink![side < 0 ? 0 : 1]; while (floor(x - side * 0.25, y)) x -= side * 0.25; return x; };
/** Along both banks, clear of the shield's line; north of it the west bank is trees and the gully's mouth. */
const SPOTS = [-1, 1].flatMap((side) => [...(side > 0 ? [-188, -176, -162] : []), -145, -138, -132].map((y) => ({ side: side as -1 | 1, y, x: edge(side as -1 | 1, y) })));
const push = (mx: number): PlayerInput => quantize({ ...NO_INPUT, moveX: mx * 127, moveY: 0 });

/** Puts seat 0 `back` u from the brink, does `first` to it, and plays `s` seconds walking at the water; every tick off the floor. */
function toward(s: { side: -1 | 1; x: number; y: number }, back: number, first: (w: World) => void, secs = 1.5): { off: number; x: number } {
  const w = world(), b = w.bodies;
  step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]);
  b.x[0] = s.x + s.side * back; b.y[0] = s.y;
  first(w);
  let off = 0;
  for (let t = 0; t < T(secs); t++) { step(w, [push(-s.side), NO_INPUT, NO_INPUT, NO_INPUT]); if (!floor(b.x[0], b.y[0])) off++; }
  return { off, x: b.x[0] };
}

describe('the brink', () => {
  it('has water between the two banks everywhere along it, and each bank\'s pylon on its own floor', () => {
    expect(SPOTS.filter((s) => floor(MID, s.y))).toEqual([]);
    expect(brink!.map((x) => floor(x, wallY))).toEqual([true, true]);
  });

  it.each([['walking', () => {}], ['a hard shove', (side: number, w: World) => addKnock(w, 0, -side, 0, 40)], ['a hop', (side: number, w: World) => step(w, [quantize({ ...NO_INPUT, buttons: BTN.weapon, aimX: side * 500, aimY: 0 }), NO_INPUT, NO_INPUT, NO_INPUT])]] as [string, (side: number, w: World) => void][])('stops %s', (_, how) => {
    const bad = SPOTS.map((s) => ({ ...s, r: toward(s, 3, (w) => how(s.side, w)) })).filter(({ r, side }) => r.off || (r.x - MID) * side < 5).map((s) => [s.side, s.y, s.r.x, s.r.off]);
    expect(bad).toEqual([]);
  });

  it('a Blink aimed over the water lands short of it', () => {
    const bad: unknown[] = [], blink = compile(queueFromCounts(new Uint8Array(11)), 'area');
    for (const s of SPOTS) {
      const w = world(), b = w.bodies;
      step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]);
      b.x[0] = s.x + s.side * 3; b.y[0] = s.y;
      fireSpell(w, 0, { ...blink, shape: 'blink' }, 0, MID, s.y);
      if (!floor(b.x[0], b.y[0])) bad.push([s.side, s.y, b.x[0]]);
    }
    expect(bad).toEqual([]);
  });

  it('lets nobody round the glass: no goblin north of it reaches a wizard south of it', () => {
    const bad: unknown[] = [];
    for (const side of [-1, 1] as const) {
      const w = world(), b = w.bodies, x = brink![side < 0 ? 0 : 1];
      w.battery!.wellT[1] = 1000; w.battery!.wellT[2] = 1;
      while (w.battery!.wellT[2] < glassEndAt(def) + 5) step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]);
      for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) b.kind[i] = KIND.none;
      b.x[0] = x + side * 2; b.y[0] = wallY + 5;
      const foes = [0, 1, 2].map((k) => spawnEnemy(w, ARCH.swarmer, x + side * (k - 0.5) * 1.5, wallY - 4, {}));
      for (let t = 0; t < T(12); t++) {
        b.x[0] = x + side * 2; b.y[0] = wallY + 5; b.hp[0] = b.maxHp[0];
        step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]);
        for (const i of foes) if (b.kind[i] === KIND.enemy && b.y[i] > wallY) bad.push([side, t, b.x[i], b.y[i]]);
      }
    }
    expect(bad.slice(0, 4)).toEqual([]);
  });
});
