import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { columnsAt } from '../src/lab/building/columns';
import { expand } from '../src/lab/building/features';
import { wound, type Building, type Pt } from '../src/lab/building/model';
import { rangeOf, rangeProblem, rangeLength, type RangeOpts } from '../src/lab/building/range';
import scene from '../src/lab/kit-buildings.json';

// The compiled buildings yard (tools/kit/compile.py buildings) against the buildings' own files: the outlines and the
// columns room.py walls in must be where the game draws the building. Fails once a building changes after its scene
// was compiled (run `python tools/kit/compile.py buildings --room`, then `npm run content:build`).
const BUILDINGS = join(__dirname, '../../../../tools/kit/buildings');
type Geo = { src: string; building: string; volumes: { id: string; poly: number[][] }[]; columns?: { vol: string; poly: number[][] }[] };
const OUT: Record<string, Pt> = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] };
const objects = (JSON.parse(readFileSync(join(__dirname, '../../../../tools/kit/scenes/buildings.scene.json'), 'utf8')) as { objects: { id: string; front?: string; turn?: number }[] }).objects;
/** A building object's front as the scene's (dx, dy): its compass bearing `turn` (0 north, 90 east) or its N/E/S/W (compile.py front_of). */
const frontOf = (o: { front?: string; turn?: number }): Pt => (typeof o.turn === 'number' ? [Math.sin((o.turn * Math.PI) / 180), -Math.cos((o.turn * Math.PI) / 180)] : OUT[o.front ?? 'S']);

describe('buildings in the game', () => {
  const data = scene as unknown as { G: number; instances: { p: string; x: number; y: number; rot: number; src: string; range?: RangeOpts }[]; buildings: Geo[] };
  it('the yard stands stone-demo, three range pieces (one turned to a bearing) and the five gatehouses, with their outlines and columns where their files put them', () => {
    expect(data.buildings.map((b) => b.building)).toEqual(['stone-demo', 'range-academy', 'range-academy', 'range-academy', 'gate-main', 'gate-standard', 'gate-postern', 'gate-standard-side', 'gate-main-side']);
    const bad: string[] = [];
    for (const b of data.buildings) {
      const it = data.instances.find((i) => i.src === b.src)!;
      // a range piece stands its file stretched and raised as its placement says (range.ts; compile.py range_of)
      const doc = rangeOf(JSON.parse(readFileSync(join(BUILDINGS, `${b.building}.building.json`), 'utf8')) as Building, it.range);
      // the instance faces where its object says, and the game turns it by that (kit-render: rot)
      const d: Pt = [Math.cos(it.rot), Math.sin(it.rot)], want = frontOf(objects.find((o) => o.id === b.src)!);
      if (Math.hypot(want[0] - d[0], want[1] - d[1]) > 1e-9) bad.push(`${b.src} faces (${d}), not (${want})`);
      const all = doc.volumes.filter((v) => v.poly.length >= 3).flatMap((v) => v.poly).map((p) => [p[0] * doc.cell, p[1] * doc.cell]);
      const mx = (Math.min(...all.map((p) => p[0])) + Math.max(...all.map((p) => p[0]))) / 2, my = (Math.min(...all.map((p) => p[1])) + Math.max(...all.map((p) => p[1]))) / 2;
      // plan +x along (dy, -dx), plan +y along the front (dx, dy); metres to u
      const place = (p: Pt): Pt => [it.x + ((p[0] - mx) * d[1] + (p[1] - my) * d[0]) / 0.6, it.y + (-(p[0] - mx) * d[0] + (p[1] - my) * d[1]) / 0.6];
      const near = (a: number[], q: Pt) => Math.hypot(a[0] - q[0], a[1] - q[1]) < 1e-3;
      // its own volumes and its features' ground parts (a cross gable's pavilion), laid out after the stretch (features.ts expand; building_features.py)
      for (const v of expand(doc).volumes.filter((x) => x.poly.length >= 3 && (x.base <= 0.05 || x.colonnade))) {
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

describe('range pieces', () => {
  it('stretch in the middle, keep their ends, and take storeys and a roof', () => {
    const doc = JSON.parse(readFileSync(join(BUILDINGS, 'range-academy.building.json'), 'utf8')) as Building;
    const span = (d: Building) => { const xs = d.volumes.flatMap((v) => v.poly.map((p) => p[0])); return (Math.max(...xs) - Math.min(...xs)) * d.cell; };
    const long = rangeOf(doc, { length: 22, storeys: 3, roof: 'shed' }), m = (d: Building, id: string) => d.volumes.find((v) => v.id === id)!;
    expect(span(long)).toBeCloseTo(22);
    // the pavilions keep their width, the range takes a storey, the pavilions ride up with it, the roof is the range's alone
    const w = (d: Building, id: string) => { const xs = m(d, id).poly.map((p) => p[0]); return Math.max(...xs) - Math.min(...xs); };
    expect(w(long, 'e1')).toBeCloseTo(w(doc, 'e1')); expect(w(long, 'e2')).toBeCloseTo(w(doc, 'e2'));
    expect(m(long, 'm').top).toBeCloseTo(m(doc, 'm').top + 3.4); expect(m(long, 'e1').top).toBeCloseTo(m(doc, 'e1').top + 3.4);
    expect(m(long, 'm').roof.kind).toBe('shed'); expect(m(long, 'e1').roof.kind).toBe('hip');
    expect(m(long, 'm').openings![0].rows).toBe(3);
    // the file is not changed, and no range leaves it as it is
    expect(span(doc)).toBeCloseTo(18.24); expect(rangeOf(doc, null)).toBe(doc);
    // a stretch shrinks to 30% at most
    expect(span(rangeOf(doc, { length: 1 }))).toBeCloseTo(18.24 - 12 * 0.7);
    expect(rangeLength(doc, 1)).toBeCloseTo(18.24 - 12 * 0.7); expect(rangeLength(doc, 22)).toBeCloseTo(22);
    // a turret starts as much lower as the wall drops, a corbelled turret still (features.ts GROUND_TOWER)
    const low = rangeOf(doc, { storeys: 1 }), tower = (d: Building) => m(d, 'e1').features!.find((f) => f.kind === 'tower')! as { from: number };
    expect(tower(doc).from).toBe(4); expect(tower(low).from).toBeCloseTo(2.4); expect(tower(rangeOf(doc, { storeys: 3 })).from).toBeCloseTo(7.4);
  });
  it('a malformed range is a problem, the same one compile.py names, and the file stands as it is', () => {
    const doc = JSON.parse(readFileSync(join(BUILDINGS, 'range-academy.building.json'), 'utf8')) as Building;
    const cases = JSON.parse(readFileSync(join(BUILDINGS, '../range-cases.json'), 'utf8')).cases as { file?: Record<string, unknown> | null; opts: unknown; problem: string | null }[];
    for (const c of cases) {
      const d = JSON.parse(JSON.stringify(doc)) as Building;
      if (c.file === null) delete d.range; else if (c.file) Object.assign(d.range!, c.file);
      expect(rangeProblem(d, c.opts), JSON.stringify(c)).toBe(c.problem);
      if (c.problem) expect(rangeOf(d, c.opts as RangeOpts)).toBe(d);
    }
  });
});
describe('range pieces with features and wings', () => {
  // compile.py range_of then building_features.py ground_volumes, against rangeOf then expand: the same ground volumes
  const KIT = join(BUILDINGS, '..');
  const py = (d: Building, o: RangeOpts) => JSON.parse(execFileSync('python3', ['-c', 'import json,sys; from building_range import range_of; from building_features import ground_volumes; a = json.load(sys.stdin); print(json.dumps(ground_volumes(range_of(a[0], a[1]))))'], { cwd: KIT, input: JSON.stringify([d, o]) }).toString()) as { id: string; poly: Pt[]; base: number; top: number }[];
  // a volume drawn as wings (wings.ts) is blocked whole by compile.py: its wings count as the ranged volume they draw
  const ts = (d: Building, o: RangeOpts) => {
    const r = rangeOf(d, o), out: { id: string; poly: Pt[]; base: number; top: number }[] = [];
    for (const v of expand(r).volumes.filter((x) => x.poly.length >= 3 && (x.base <= 0.05 || x.colonnade))) {
      const w = /^(.*)~wing~\d+$/.exec(v.id), src = w ? r.volumes.find((x) => x.id === w[1])! : v;
      if (!out.some((x) => x.id === src.id)) out.push({ id: src.id, poly: src.poly, base: src.base, top: src.top });
    }
    return out;
  };
  const close = (a: unknown, b: unknown) => JSON.stringify(a, (_k, v) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v)) === JSON.stringify(b, (_k, v) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v));
  const academy = JSON.parse(readFileSync(join(BUILDINGS, 'range-academy.building.json'), 'utf8')) as Building;
  // the range bent into an L: a wing runs back from its west end, inside the stretch, so it stretches with it
  const bent = JSON.parse(JSON.stringify(academy)) as Building;
  bent.volumes.find((v) => v.id === 'm')!.poly = [[0, 0], [10, 0], [10, 4], [3, 4], [3, 8], [0, 8]];
  for (const [name, d] of [['range-academy', academy], ['an L-shaped range', bent]] as const)
    for (const o of [{ length: 14, storeys: 1, roof: 'hip' }, { length: 22, storeys: 3 }, { length: 30, roof: 'gable' }] as RangeOpts[])
      it(`${name} stood ${JSON.stringify(o)}: the same ground volumes on both sides`, () => {
        const a = py(d, o).map((v) => ({ id: v.id, poly: v.poly, base: v.base, top: v.top })), b = ts(d, o);
        expect(a.map((v) => v.id)).toEqual(b.map((v) => v.id));
        if (d === academy) expect(b.some((v) => v.id.includes('~'))).toBe(true);
        else expect(expand(rangeOf(d, o)).volumes.some((v) => v.id.includes('~wing~'))).toBe(true);
        expect(close(a, b)).toBe(true);
      });
});
