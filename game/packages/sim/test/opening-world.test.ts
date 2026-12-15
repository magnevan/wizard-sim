import { describe, expect, it } from 'vitest';
import { BODY, ROOMS, createTerrain, createWorld, markerOf, terrainNear, type RoomDef } from '../src';
import { segLen } from '../src/walls';

/** The cells (1 u) a wizard can stand in, and a walk over them from a to b, or null if there's none. */
function walk(def: RoomDef, a: readonly [number, number], b: readonly [number, number]): number | null {
  const t = createTerrain(def), W = Math.floor(def.w), H = Math.floor(def.h), r = BODY.wizardRadius + 0.1;
  const free = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = i + 0.5 - def.w / 2, y = j + 0.5 - def.h / 2;
    let ok = 1;
    for (let q = 0, n = terrainNear(t, x, y, r); q < n && ok; q++) {
      const k = t.out[q];
      if (segLen(x, y, t.x1[k], t.y1[k], t.x2[k], t.y2[k]) <= r) ok = 0;
    }
    free[j * W + i] = ok;
  }
  const cell = (p: readonly [number, number]): number => Math.floor(p[1] + def.h / 2) * W + Math.floor(p[0] + def.w / 2);
  const from = cell(a), to = cell(b), dist = new Int32Array(W * H).fill(-1), queue = new Int32Array(W * H);
  let head = 0, tail = 0;
  dist[from] = 0; queue[tail++] = from;
  while (head < tail) {
    const c = queue[head++];
    if (c === to) return dist[c];
    const i = c % W, j = (c - i) / W;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nj = j + dj, n = nj * W + ni;
      if (ni < 0 || nj < 0 || ni >= W || nj >= H || !free[n] || dist[n] >= 0) continue;
      dist[n] = dist[c] + 1; queue[tail++] = n;
    }
  }
  return null;
}

describe('the opening, one world of places (tools/kit/compose.py)', () => {
  const def = ROOMS.opening;
  const at = (id: string): [number, number] => { const m = markerOf(def, id)!; return [m.x, m.y]; };

  it('carries every place\'s markers, named for the place', () => {
    for (const id of ['court--armillary', 'court--start-0', 'infirmary--well', 'infirmary--start-0']) expect(markerOf(def, id), id).toBeDefined();
    // the courtyard and the infirmary keep their own layout: the well is where it is in the infirmary's room
    const [wx, wy] = at('infirmary--well'), [sx, sy] = at('infirmary--start-0'), own = ROOMS.infirmary;
    const ow = markerOf(own, 'well')!, [ox, oy] = own.starts[0];
    expect([wx - sx, wy - sy]).toEqual([ow.x - ox, ow.y - oy]);
  });

  it('walks from the courtyard to the infirmary without a room change', () => {
    const d = walk(def, at('court--start-0'), at('infirmary--start-0'));
    expect(d).not.toBeNull();
    // and not a long way round: walk A from the yard is about 640 u with its hairpin down the cliff, so well under that
    // from the courtyard
    expect(d!).toBeLessThan(520);
  });

  it('is a world like any other', () => {
    const w = createWorld(1, 1, { room: 'opening' });
    expect(w.def).toBe(def);
    expect(w.terrain.n).toBe(def.rock.length + def.propRock.length);
  });
});
