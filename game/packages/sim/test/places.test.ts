import { describe, expect, it } from 'vitest';
import { BODY, ROOMS, createTerrain, createWorld, markerOf, terrainNear, type RoomDef } from '../src';
import { OPENING, composeRoom, placeOffset } from '../src/places';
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

describe('the opening, composed from places', () => {
  const def = ROOMS.opening;

  it('sets each place down at its district centre', () => {
    for (const p of OPENING.places) {
      const own = ROOMS[p.room], [ox, oy] = placeOffset(OPENING, p);
      for (const m of own.markers) expect(markerOf(def, `${p.id}:${m.id}`)).toEqual({ ...m, id: `${p.id}:${m.id}`, x: m.x + ox, y: m.y + oy });
    }
    // the armillary is the district's origin
    const arm = markerOf(def, 'court:armillary')!;
    expect([arm.x - OPENING.origin[0], arm.y - OPENING.origin[1]]).toEqual([0, 0]);
  });

  it('walks from the courtyard to the infirmary without a room change', () => {
    // from the courtyard's first start to the infirmary's, each place's own spot where a party stands
    const at = (id: string): [number, number] => {
      const p = OPENING.places.find((q) => q.id === id)!, [ox, oy] = placeOffset(OPENING, p), [x, y] = ROOMS[p.room].starts[0];
      return [x + ox, y + oy];
    };
    const d = walk(def, at('court'), at('infirmary'));
    expect(d).not.toBeNull();
    // and not by a long way round: walk A is about 540 u from the yard, so well under that from the courtyard
    expect(d!).toBeLessThan(400);
  });

  it('keeps a place shut where it has no seam', () => {
    const shut = composeRoom({ ...OPENING, places: OPENING.places.map((p) => (p.id === 'court' ? { ...p, seams: [] } : p)) });
    const p = OPENING.places[0], [ox, oy] = placeOffset(OPENING, p), [x, y] = ROOMS.court.starts[0];
    const q = OPENING.places[1], [qx, qy] = placeOffset(OPENING, q), [x2, y2] = ROOMS.infirmary.starts[0];
    expect(walk(shut, [x + ox, y + oy], [x2 + qx, y2 + qy])).toBeNull();
  });

  it('is a world like any other', () => {
    const w = createWorld(1, 1, { room: 'opening' });
    expect(w.def).toBe(def);
    expect(w.terrain.n).toBe(def.rock.length + def.propRock.length);
  });
});
