import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyOps, changedKeys, dumpScene, OpError, revert, type Scene } from '../map-editor/ops';

const base = (): Scene => ({
  schema: 1, name: 't', G: 2,
  terraces: [{ id: 't-plaza', glyph: 'P', name: 'the plaza', h: 0, mat: 'plaza', edge: 'parapet' }, { id: 't-up', glyph: 'U', name: 'up', h: 2, mat: 'paving', edge: 'parapet' }],
  corners: ['UUUU', 'PPPP', 'PPPP'],
  objects: [{ id: 'f1', kind: 'flight', name: 'stair', head: [[1, 0.5], [3, 0.5]] }],
});

describe('map editor ops', () => {
  it('paints points and rectangles by glyph or id, and ignores corners off the map', () => {
    const { scene } = applyOps(base(), [{ op: 'paint', terrace: 't-up', at: [[0, 2], [9, 9]] }, { op: 'paint', terrace: 'U', rect: [2, 1, 3, 2] }]);
    expect(scene.corners).toEqual(['UUUU', 'PPUU', 'UPUU']);
  });

  it('refuses a bad op without changing anything', () => {
    const b = base();
    expect(() => applyOps(b, [{ op: 'paint', terrace: 'P', at: [[0, 0]] }, { op: 'remove', id: 'nope' }])).toThrow(OpError);
    expect(b.corners[0]).toBe('UUUU');
  });

  it('mints ids and glyphs that are free', () => {
    const r = applyOps(base(), [{ op: 'add', kind: 'flight', head: [[0, 0.5], [1, 0.5]] }, { op: 'add_terrace', name: 'the road', h: -0.6 }]);
    expect(r.minted).toEqual(['f2', 't-road']);
    expect(r.scene.terraces[2].glyph).toBe('A');
  });

  it('moves objects with inserted rows', () => {
    const r = applyOps(base(), [{ op: 'insert_rows', at: 0, n: 2 }]);
    expect(r.scene.corners.length).toBe(5);
    expect(r.scene.objects[0].head).toEqual([[1, 2.5], [3, 2.5]]);
    expect(r.shifts).toEqual([{ axis: 'y', at: 0, n: 2 }]);
  });

  it('moves the box a dressing keeps to, and the one a scatter swaps its trees in', () => {
    const from = base(); from.objects.push({ id: 'd1', kind: 'dressing', area: [1, 1, 3, 2] }, { id: 'w1', kind: 'scatter', swap_area: [0, 0, 2, 1] });
    const { scene } = applyOps(from, [{ op: 'insert_rows', at: 1, n: 2 }, { op: 'insert_cols', at: 3, n: 1 }]);
    expect(scene.objects.slice(-2)).toMatchObject([{ area: [1, 3, 4, 4] }, { swap_area: [0, 0, 2, 3] }]);
    expect(from.objects.at(-1)).toMatchObject({ swap_area: [0, 0, 2, 1] });
    const tall = applyOps(from, [{ op: 'insert_rows', at: 2, n: 8 }]).scene;
    tall.objects.at(-2)!.area = [1, 4, 3, 6];
    expect(applyOps(tall, [{ op: 'remove_rows', at: 5, n: 3 }]).scene.objects.at(-2)).toMatchObject({ area: [1, 4, 3, 5] });
    expect(from.objects.at(-2)).toMatchObject({ area: [1, 1, 3, 2] });
  });

  it('undoes an older group without losing later edits elsewhere', () => {
    const s0 = base();
    const s1 = applyOps(s0, [{ op: 'paint', terrace: 'U', at: [[0, 1]] }]).scene;          // group A
    const s2 = applyOps(s1, [{ op: 'move', id: 'f1', by: [0, 1] }, { op: 'paint', terrace: 'U', at: [[3, 2]] }]).scene;   // group B
    const undoneA = revert(s2, s0, s1);
    expect(undoneA.corners).toEqual(['UUUU', 'PPPP', 'PPPU']);
    expect(undoneA.objects[0].head).toEqual([[1, 1.5], [3, 1.5]]);
    expect(changedKeys(s0, s1)).toEqual(['c:0,1']);
  });

  it('refuses to undo a resize under later edits', () => {
    const s0 = base(), s1 = applyOps(s0, [{ op: 'insert_cols', at: 4, n: 1 }]).scene;
    const s2 = applyOps(s1, [{ op: 'paint', terrace: 'U', at: [[0, 2]] }]).scene;
    expect(revert(s1, s0, s1)).toEqual(s0);
    expect(() => revert(s2, s0, s1)).toThrow(OpError);
  });

  it('takes rounds, lines and set pieces, and shifts a line with the map', () => {
    const r = applyOps(base(), [
      { op: 'add', kind: 'line', a: [0, 1.5], b: [3, 0.5] }, { op: 'add', kind: 'round', centre: [2, 2], r: 3 },
      { op: 'add', kind: 'setpiece', piece: 'setpiece.post', at: [1, 1] }, { op: 'insert_rows', at: 0, n: 1 },
    ]);
    expect(r.minted).toEqual(['l1', 'r1', 's1']);
    expect(r.scene.objects.find((o) => o.id === 'l1')).toMatchObject({ a: [0, 2.5], b: [3, 1.5] });
    expect(r.scene.objects.find((o) => o.id === 's1')).toMatchObject({ name: 'post', front: 'S' });
    expect(() => applyOps(base(), [{ op: 'add', kind: 'round', centre: [0, 0], r: 2, from: 10 }])).toThrow(OpError);
    const w = applyOps(base(), [{ op: 'add', kind: 'scatter', terrace: 'P', pieces: ['setpiece.tree-oak'] }]);
    expect(w.minted).toEqual(['w1']);
    expect(w.scene.objects[1]).toMatchObject({ terrace: 't-plaza', seed: 1 });
    expect(() => applyOps(base(), [{ op: 'add', kind: 'scatter', terrace: 'P', pieces: [] }])).toThrow(OpError);
    expect(applyOps(base(), [{ op: 'add', kind: 'dress', style: 'courtyard-formal' }]).scene.objects[1]).toMatchObject({ id: 'd1', seed: 1 });
    expect(() => applyOps(base(), [{ op: 'add', kind: 'dress' }])).toThrow(OpError);
    // a building stands by name, facing south until turned, and moves like a prop
    const b = applyOps(base(), [{ op: 'add', kind: 'building', building: 'library', at: [2, 1] }, { op: 'move', id: 'b1', by: [0.5, 0] }]);
    expect(b.scene.objects.find((o) => o.id === 'b1')).toMatchObject({ building: 'library', name: 'library', front: 'S', at: [2.5, 1] });
    expect(() => applyOps(base(), [{ op: 'add', kind: 'building', at: [2, 1] }])).toThrow(OpError);
    expect(() => applyOps(base(), [{ op: 'add', kind: 'building', building: '../x', at: [2, 1] }])).toThrow(OpError);
  });

  it('places a portal, and refuses one without a design', () => {
    const { minted } = applyOps(base(), [{ op: 'add', kind: 'portal', design: 'sun', at: [1, 1] }]);
    expect(minted).toContain('portal-1');
    expect(() => applyOps(base(), [{ op: 'add', kind: 'portal', at: [1, 1] }])).toThrow(OpError);
  });
  it('places a frieze, and refuses one without a design', () => {
    expect(applyOps(base(), [{ op: 'add', kind: 'frieze', design: 'spells', at: [1, 1] }]).minted).toContain('frieze-1');
    expect(() => applyOps(base(), [{ op: 'add', kind: 'frieze', at: [1, 1] }])).toThrow(OpError);
  });
  it('places a roundel, moves it, and refuses one without a design', () => {
    const { scene, minted } = applyOps(base(), [{ op: 'add', kind: 'roundel', design: 'compass', at: [1, 1] }, { op: 'insert_rows', at: 0, n: 1 }]);
    expect(minted).toContain('roundel-1');
    expect(scene.objects.find((o) => o.id === 'roundel-1')).toMatchObject({ design: 'compass', at: [1, 2] });
    expect(() => applyOps(base(), [{ op: 'add', kind: 'roundel', at: [1, 1] }])).toThrow(OpError);
  });

  it("places, moves, renames and tags markers (the sim's starts and exits), and refuses a bad marker id", () => {
    const r = applyOps(base(), [
      { op: 'add', kind: 'marker', id: 'start-0', at: [1.2, 1.6], name: 'seat 0' },
      { op: 'add', kind: 'marker', at: [3, 2] },
      { op: 'move', id: 'start-0', by: [0.5, 0] },
      { op: 'rename', id: 'marker-1', to: 'gate-west' },
      { op: 'set', id: 'gate-west', tag: 'vista' },
    ]);
    expect(r.minted).toEqual(['start-0', 'marker-1']);
    expect(r.scene.objects.slice(1)).toEqual([
      { kind: 'marker', id: 'start-0', at: [1.7, 1.6], name: 'seat 0' },
      { kind: 'marker', id: 'gate-west', at: [3, 2], tag: 'vista' },
    ]);
    expect(dumpScene(r.scene)).toContain('{"kind": "marker", "id": "start-0", "at": [1.7, 1.6], "name": "seat 0"}');
    expect(() => applyOps(base(), [{ op: 'add', kind: 'marker', id: 'Start 0', at: [1, 1] }])).toThrow(OpError);
    expect(() => applyOps(base(), [{ op: 'add', kind: 'marker', id: 'gate-a' }])).toThrow(OpError);
    expect(() => applyOps(r.scene, [{ op: 'rename', id: 'gate-west', to: 'start-0' }])).toThrow(OpError);
  });

  // a scene file in another layout would be rewritten whole by its first save (and its room's sceneHash with it): one
  // written by hand or by a script goes through dumpScene or scene.py's dump() first
  it('writes every scene file as it is: the one layout, the same as tools/kit/scene.py', () => {
    const dir = new URL('../../../../tools/kit/scenes/', import.meta.url);
    const files = readdirSync(dir).filter((f) => f.endsWith('.scene.json') && !f.startsWith('zz-'));   // zz-: a check's throwaway copy
    expect(files).toContain('patch-b.scene.json');
    const bad = files.filter((f) => {
      const text = readFileSync(new URL(f, dir), 'utf8').replace(/\r\n/g, '\n');   // git may check it out with CRLF
      return dumpScene(JSON.parse(text) as Scene) !== text;
    });
    expect(bad).toEqual([]);
  });
});
