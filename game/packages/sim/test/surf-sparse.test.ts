import { describe, expect, it } from 'vitest';
import { createWorld, hashSnapshot, hashWorld, restore, snapshot, snapshotInto, step, type World } from '../src';
import { EL } from '../src/elements';
import { cellAt, touchFloor } from '../src/surfaces';
import { SURF } from '../src/world';

const lit = (w: World): number => { let n = 0; for (const k of w.surf.kind) if (k) n++; return n; };
const run = (w: World, n: number) => { for (let i = 0; i < n; i++) step(w, []); };

describe('sparse floor surfaces', () => {
  it('only lit cells are aged, wherever they are', () => {
    const w = createWorld(1, 1);
    const far = cellAt(w, 10, 6), near = cellAt(w, 0, 0);
    touchFloor(w, far, EL.water); touchFloor(w, near, EL.fire);
    expect(w.live.n).toBe(2);
    const life = w.surf.life[far];
    run(w, 10);
    expect(w.surf.life[far]).toBe(life - 10);
    run(w, 4000);
    expect(lit(w)).toBe(0);
    expect(w.live.n).toBe(0);
    expect(w.surf.life[far]).toBe(0);
  });

  it('a cell put out and lit again is listed once', () => {
    const w = createWorld(1, 1), c = cellAt(w, 3, 3);
    touchFloor(w, c, EL.fire); touchFloor(w, c, EL.water); // fire met by water: out
    expect(w.surf.kind[c]).toBe(SURF.none);
    touchFloor(w, c, EL.water);
    expect(w.live.n).toBe(1);
    const life = w.surf.life[c];
    run(w, 5);
    expect(w.surf.life[c]).toBe(life - 5);
  });

  it('restores an earlier tick whose lit cells differ, and its hash matches', () => {
    const w = createWorld(1, 1);
    touchFloor(w, cellAt(w, 3, 3), EL.water);
    run(w, 20);
    const snap = snapshot(w), h = hashWorld(w), kinds = w.surf.kind.slice(), lives = w.surf.life.slice();
    expect(hashSnapshot(snap)).toBe(h);
    touchFloor(w, cellAt(w, 10, -6), EL.cold); touchFloor(w, cellAt(w, 3, 3), EL.fire);
    run(w, 30);
    expect(hashWorld(w)).not.toBe(h);
    restore(w, snap);
    expect(hashWorld(w)).toBe(h);
    expect(w.surf.kind).toEqual(kinds);
    expect(w.surf.life).toEqual(lives);
    expect(w.live.n).toBe(1);
  });

  it('the hash does not depend on the order cells were lit', () => {
    const a = createWorld(1, 1), b = createWorld(1, 1);
    const cs = [cellAt(a, 1, 1), cellAt(a, -9, 4), cellAt(a, 10, 7)];
    cs.forEach((c) => touchFloor(a, c, EL.water));
    [...cs].reverse().forEach((c) => touchFloor(b, c, EL.water));
    expect(hashWorld(a)).toBe(hashWorld(b));
  });

  it('a snapshot is reused in place when the lit set keeps its size, and a different size still works', () => {
    const w = createWorld(1, 1);
    touchFloor(w, cellAt(w, 3, 3), EL.water);
    const s = snapshotInto(w, null);
    run(w, 3);
    expect(snapshotInto(w, s)).toBe(s);
    touchFloor(w, cellAt(w, 8, 6), EL.water);
    const t = snapshotInto(w, s);
    expect(hashSnapshot(t)).toBe(hashWorld(w));
  });

  it('a snapshot from a peer naming a cell off the grid is refused', () => {
    const w = createWorld(1, 1);
    touchFloor(w, cellAt(w, 3, 3), EL.water);
    const s = snapshot(w), last = s[s.length - 1];
    new DataView(last.buffer, last.byteOffset).setUint32(8, w.surf.kind.length + 5, true);
    expect(() => restore(w, s)).toThrow();
  });

  it('snapshot size does not grow with the map when nothing is lit', () => {
    const w = createWorld(1, 1);
    const s = snapshot(w);
    expect(s[s.length - 1].length).toBe(8);
  });
});

describe('a bad floor entry', () => {
  it('is refused by restore before anything is written', () => {
    const w = createWorld(1, 1);
    touchFloor(w, cellAt(w, 3, 3), EL.water);
    const s = snapshot(w);
    const hurt = createWorld(1, 1); hurt.clock[0] = 77;
    const bad = s.map((b) => b.slice()), last = bad[bad.length - 1];
    new DataView(last.buffer).setUint32(8, w.surf.kind.length + 1, true);
    expect(() => restore(hurt, bad)).toThrow();
    expect(hurt.clock[0]).toBe(77);
  });
});
