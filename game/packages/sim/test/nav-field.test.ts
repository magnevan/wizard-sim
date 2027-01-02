/**
 * The field enemies walk down (nav.ts) against a plain reading of its rules: from every cell the shortest way to the wizard, 10 a
 * step straight and 14 across, across only between two cells that are open, a barrier dearer, rock none; and the cells whose way may
 * lie outside the window marked so.
 */
import { describe, expect, it } from 'vitest';
import { NO_INPUT, STRUCT, WALL, createTerrain, createWorld, step, type World } from '../src';
import { wayNear, wayTo } from '../src/nav';

const INF = 0x3fffffff, OUT = INF - 1;
/** The field by going over every cell again and again until nothing gets shorter. */
function plain(w: World): Int32Array {
  const [GW, GH] = w.nav.win, nb = w.nav.blocked, goal = w.nav.field.subarray(0, GW * GH).indexOf(0), f = new Int32Array(GW * GH).fill(INF);
  f[goal] = 0;
  const rock = (x: number, y: number): boolean => x < 0 || y < 0 || x >= GW || y >= GH || nb[y * GW + x] === 1;
  for (let more = true; more;) {
    more = false;
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const c = y * GW + x;
      if (f[c] === INF) continue;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dy) || rock(x + dx, y + dy) || (dx && dy && (rock(x + dx, y) || rock(x, y + dy)))) continue;
        const n = (y + dy) * GW + x + dx, d = f[c] + (dx && dy ? 14 : 10) + (nb[n] === 2 ? Math.round(20 * STRUCT.barrierDetour) : 0);
        if (d < f[n]) { f[n] = d; more = true; }
      }
    }
  }
  return f;
}
/** A wizard in `room` at (x, y) with walls strewn about: every third a barrier. */
function strewn(room: 'sanctum' | 'court', seed: number, walls: number): World {
  const w = createWorld(seed, 1, { room, dummies: false }), b = w.bodies, wl = w.walls;
  let s = seed;
  const r = (): number => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let k = 0; k < walls; k++) {
    const x = b.x[0] + (r() - 0.5) * 24, y = b.y[0] + (r() - 0.5) * 16, l = 1 + r() * 5, flat = r() < 0.5;
    wl.type[k] = k % 3 ? WALL.rock : WALL.barrier; wl.owner[k] = 0; wl.hp[k] = wl.maxHp[k] = 1e6;
    wl.x1[k] = x; wl.y1[k] = y; wl.x2[k] = flat ? x + l : x; wl.y2[k] = flat ? y : y + l;
  }
  step(w, [NO_INPUT]);
  return w;
}

describe('the field enemies walk down', () => {
  for (const room of ['sanctum', 'court'] as const) it(`is the shortest way from every cell, among walls strewn about: ${room}`, () => {
    const wrong: string[] = [];
    let cut = 0, dear = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const w = strewn(room, seed, 36), want = plain(w), had = w.nav.field;
      dear += w.nav.blocked.includes(2) ? 1 : 0;
      for (let c = 0; c < want.length; c++) {
        if (want[c] === INF) cut++;
        if (had[c] !== want[c] && !(want[c] === INF && had[c] === OUT)) wrong.push(`seed ${seed} cell ${c}: ${had[c]}, not ${want[c]}`);
      }
    }
    expect(wrong).toEqual([]);
    expect([cut > 0, dear]).toEqual([true, 6]);
  });
});

describe('the ways kept between matches', () => {
  it('are not those of a match with walls of another thickness', () => {
    const s = STRUCT as { wallThickness: number }, was = s.wallThickness;
    const ways = (w: World): [number, number][] => {
      const b = w.bodies, out: [number, number][] = [], [x, y] = [b.x[0], b.y[0]];
      for (let k = 0; k < 120; k++) { b.x[0] = x + ((k % 12) - 6) * 3; b.y[0] = y + (Math.floor(k / 12) - 5) * 3; out.push(wayTo(w, 0, x, y), wayNear(w, 0, x, y)); }
      return out;
    };
    const match = (): World => createWorld(1, 1, { room: 'survive', dummies: false });
    try {
      const thin = ways(match());
      s.wallThickness = 0.5;
      const again = ways(match()), fresh = match();
      fresh.terrain = createTerrain(fresh.def);
      const own = ways(fresh);
      expect(again).toEqual(own);
      expect(own).not.toEqual(thin);
    } finally { s.wallThickness = was; }
  });
});
