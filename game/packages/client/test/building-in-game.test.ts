import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { columnsAt } from '../src/lab/building/columns';
import { wound, type Building, type Pt } from '../src/lab/building/model';
import scene from '../src/lab/kit-buildings.json';

// The compiled buildings yard (tools/kit/compile.py buildings) against the buildings' own files: the outlines and the
// columns room.py walls in must be where the game draws the building. Fails once a building changes after its scene
// was compiled (run `python tools/kit/compile.py buildings --room`, then `npm run content:build`).
const BUILDINGS = join(__dirname, '../../../../tools/kit/buildings');
type Geo = { src: string; building: string; volumes: { id: string; poly: number[][] }[]; columns?: { vol: string; poly: number[][] }[] };
const OUT: Record<string, Pt> = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] };

describe('buildings in the game', () => {
  const data = scene as unknown as { G: number; instances: { p: string; x: number; y: number; rot: number; src: string }[]; buildings: Geo[] };
  it('the yard stands stone-demo, with its outlines and columns where its file puts them', () => {
    expect(data.buildings.map((b) => b.building)).toEqual(['stone-demo']);
    const bad: string[] = [];
    for (const b of data.buildings) {
      const doc = JSON.parse(readFileSync(join(BUILDINGS, `${b.building}.building.json`), 'utf8')) as Building;
      const it = data.instances.find((i) => i.src === b.src)!;
      const d: Pt = [Math.cos(it.rot), Math.sin(it.rot)];
      expect(Object.values(OUT).some((o) => Math.hypot(o[0] - d[0], o[1] - d[1]) < 1e-9)).toBe(true);
      const all = doc.volumes.flatMap((v) => v.poly).map((p) => [p[0] * doc.cell, p[1] * doc.cell]);
      const mx = (Math.min(...all.map((p) => p[0])) + Math.max(...all.map((p) => p[0]))) / 2, my = (Math.min(...all.map((p) => p[1])) + Math.max(...all.map((p) => p[1]))) / 2;
      // plan +x along (dy, -dx), plan +y along the front (dx, dy); metres to u
      const place = (p: Pt): Pt => [it.x + ((p[0] - mx) * d[1] + (p[1] - my) * d[0]) / 0.6, it.y + (-(p[0] - mx) * d[0] + (p[1] - my) * d[1]) / 0.6];
      const near = (a: number[], q: Pt) => Math.hypot(a[0] - q[0], a[1] - q[1]) < 1e-3;
      for (const v of doc.volumes.filter((x) => x.poly.length >= 3)) {
        const got = b.volumes.find((x) => x.id === v.id);
        const want = wound(v.poly).map((p) => place([p[0] * doc.cell, p[1] * doc.cell]));
        if (!got || got.poly.length !== want.length || !got.poly.every((p, i) => near(p, want[i]))) bad.push(`${b.building} ${v.id}`);
        if (!v.colonnade) continue;
        const cols = (b.columns ?? []).filter((c) => c.vol === v.id).map((c) => [c.poly.reduce((s, p) => s + p[0], 0) / 4, c.poly.reduce((s, p) => s + p[1], 0) / 4]);
        const ts = columnsAt(v, doc).map(({ c }) => place(c));
        if (cols.length !== ts.length || !ts.every((t, i) => near(cols[i], t))) bad.push(`${b.building} ${v.id} columns`);
      }
    }
    expect(bad).toEqual([]);
  });
});
