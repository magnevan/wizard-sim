import { describe, expect, it } from 'vitest';
import court from '../src/world/kit-court.json';
import practice from '../src/world/kit-practice.json';
import infirmary from '../src/world/kit-infirmary.json';
import { heightGrid, heightIn, shoreFromBake } from '../src/world/kit-bake';
import { archFacesOf, fallLipsOf, onSegs, type KitData } from '../src/world/kit-render';
import { shoreField } from '../src/world/kit-water';

// the committed scenes' bakes (tools/kit/bake.py) against the TypeScript they stand in for
const SCENES = { court, practice, infirmary } as unknown as Record<string, KitData>;

/** Crossing-number test, as kit-water.ts's shoreField does it. */
function inRing(r: number[][], px: number, py: number): boolean {
  let inside = false;
  for (let i = 0; i < r.length; i++) {
    const [ax, ay] = r[i], [bx, by] = r[(i + 1) % r.length];
    if ((ay > py) !== (by > py) && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}
/** Distance from a point to a ring's outline. */
function toRing(r: number[][], px: number, py: number): number {
  let d = Infinity;
  for (let i = 0; i < r.length; i++) {
    const [ax, ay] = r[i], [bx, by] = r[(i + 1) % r.length], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0;
    d = Math.min(d, Math.hypot(px - ax - t * dx, py - ay - t * dy));
  }
  return d;
}

describe('kit bake', () => {
  for (const [name, data] of Object.entries(SCENES)) {
    it(`${name}: every water body's baked shore field is the one shoreField computes`, () => {
      expect(data.bake).toBeTruthy();
      const faces = archFacesOf(data.instances), lips = fallLipsOf(data.instances), bad: string[] = [];
      const open = (ax: number, ay: number, bx: number, by: number) => onSegs(faces, ax, ay, bx, by);
      let bodies = 0;
      data.floors.forEach((f, fi) => f.polys.forEach((rings, pi) => {
        if (f.mat !== 'water') return;
        bodies++;
        const b = data.bake!.shore[`${fi}:${pi}`];
        if (!b) { bad.push(`${fi}:${pi} not baked`); return; }
        const mine = lips.filter((l) => l[4] === f.h), lip = (ax: number, ay: number, bx: number, by: number) => onSegs(mine, ax, ay, bx, by);
        const xs = rings.flat().map((p) => p[0]), ys = rings.flat().map((p) => p[1]);
        const box = { x0: Math.min(...xs) - 0.5, y0: Math.min(...ys) - 0.5, x1: Math.max(...xs) + 0.5, y1: Math.max(...ys) + 0.5 };
        const W = Math.max(2, Math.ceil((box.x1 - box.x0) / 0.5) + 1), H = Math.max(2, Math.ceil((box.y1 - box.y0) / 0.5) + 1), baked = shoreFromBake(b);
        if (W !== baked.W || H !== baked.H) { bad.push(`${fi}:${pi} is ${baked.W} x ${baked.H}, not ${W} x ${H}`); return; }
        // bands of rows (the whole court takes seconds): computed over a box cut to them, against the bake's same rows
        const band = 6;
        for (const j0 of [...new Set([0, Math.floor(H / 3), Math.floor((2 * H) / 3), H - band].map((j) => Math.max(0, Math.min(H - 2, j))))]) {
          const n = Math.min(band, H - j0), y0 = box.y0 + j0 * 0.5;
          const ts = shoreField(rings, { x0: box.x0, y0, x1: box.x1, y1: y0 + (n - 1) * 0.5 }, 0.5, data.size, open, lip);
          let off = 0;
          for (let k = 0; k < ts.W * n * 2; k++) if (Math.abs(ts.data[k] - baked.data[j0 * W * 2 + k]) > 1) off++;   // (a rounding hair either way)
          if (off) bad.push(`${fi}:${pi} rows ${j0}..: ${off} bytes differ`);
        }
      }));
      expect(Object.keys(data.bake!.shore).length).toBe(bodies);
      expect(bad).toEqual([]);
    });

    it(`${name}: the baked height grid is the highest floor at each point`, () => {
      const g = heightGrid(data.bake!.heights, (m) => m), bad: string[] = [];
      expect(g.nx).toBe(data.size[0] * 4 + 1);
      expect(g.ny).toBe(data.size[1] * 4 + 1);
      let s = 12345;
      const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
      for (let n = 0; n < 3000; n++) {
        const x = Math.round(rnd() * data.size[0] * 4) / 4, z = Math.round(rnd() * data.size[1] * 4) / 4;
        let want = NaN, edge = false;
        for (const f of data.floors) for (const [outer, ...holes] of f.polys) {
          if ([outer, ...holes].some((r) => toRing(r, x, z) < 1e-3)) edge = true;
          if (inRing(outer, x, z) && !holes.some((h) => inRing(h, x, z)) && !(f.h <= want)) want = f.h;
        }
        if (edge) continue;   // on an outline the bake takes the higher floor; the crossing test picks one side
        const got = heightIn(g, x, z);
        if (!Object.is(got, want) && got !== want) bad.push(`(${x}, ${z}): ${got}, not ${want}`);
      }
      expect(bad.slice(0, 5)).toEqual([]);
    });
  }
});
