/**
 * Shield's force field (view3d/fx/force-field.ts): a barrier cast through the real sim draws, goblins hitting it leave
 * hit records (EV.wallHit), a replayed step adds none twice, and a rewind drops what came after.
 */
import { describe, expect, test } from 'vitest';
import { Mesh, PerspectiveCamera, type Object3D } from 'three';
import { ARCH, EL, KEYED_EL, MAX_SEATS, NO_INPUT, QUEUE_MAX, WALL, createWorld, devRefillRunes, devSpawnEnemy, step } from '@wizard-sim/sim';
import { spendCoat } from '../../sim/src/walls';
import { demoInput, parseDemo } from '../src/demo';
import { ForceFields } from '../src/view3d/fx/force-field';

describe('force field', () => {
  test('skips the distant opening gate and draws it again when the camera returns', () => {
    const w = createWorld(7, 1, { room: 'opening', dummies: false });
    const f = new ForceFields(), cam = new PerspectiveCamera(60, 1, 0.1, 500);
    const pane = (f.group.getObjectByName('field.pane') as Mesh).geometry;
    const x = (w.walls.x1[0] + w.walls.x2[0]) / 2, z = w.walls.y1[0];
    let samples = 0;
    const draw = (offset: number) => {
      cam.position.set(x + offset, 2, z + 20);
      cam.updateMatrixWorld();
      samples = 0;
      f.update(w, 2, () => { samples++; return 0; }, null, cam);
    };
    draw(0);
    expect(f.group.visible).toBe(true);
    expect(pane.drawRange.count).toBeGreaterThan(0);
    expect(samples).toBeLessThan(pane.drawRange.count / 10);
    const version = pane.index!.version;
    draw(200);
    expect(samples).toBe(Math.ceil((w.walls.x2[0] - w.walls.x1[0]) / 6)); // one for each stretch it is culled in
    expect(f.group.visible || f.haze.visible || f.coatHaze.visible).toBe(false);
    expect(pane.index!.version).toBe(version);
    draw(0);
    expect(f.group.visible).toBe(true);
    expect(pane.index!.version).toBeGreaterThan(version);
    f.dispose();
  });

  test('draws a barrier, records its hits once, rewinds', () => {
    const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
    w.bodies.x[0] = -4; w.bodies.y[0] = 0;
    w.mode = { ...w.mode, runeMax: (_w, _i, id) => (id > KEYED_EL ? 0 : QUEUE_MAX) };
    devRefillRunes(w, 0);
    for (const [x, y] of [[-5, -5.5], [-3, -5.5], [-4, -6.5]]) devSpawnEnemy(w, ARCH.swarmer, x, y);
    const d = parseDemo('shield/place@-4,-2.5')!, f = new ForceFields();
    const hits = () => (f as unknown as { hits: { tick: number }[] }).hits;
    let drawn = false, castAt = -1;
    for (let k = 0; k < 360; k++) {
      step(w, Array.from({ length: MAX_SEATS }, (_, p) => (p === 0 && castAt < 0 ? demoInput(w, k, 0, d) : NO_INPUT)));
      if (castAt < 0 && w.events.some((e) => e.kind === 'cast' && e.who === 0)) castAt = k;
      f.afterStep(w);
      const n = hits().length;
      f.afterStep(w);   // the same step again, as a replay would
      expect(hits().length).toBe(n);
      f.update(w, w.clock[0] / 60, () => 0, null);
      drawn ||= f.group.visible;
    }
    expect(drawn).toBe(true);
    expect(hits().length).toBeGreaterThan(0);
    const first = Math.min(...hits().map((h) => h.tick));
    w.clock[0] = first;
    f.rewind(w);
    expect(hits().every((h) => h.tick <= first)).toBe(true);
  });

  test('glass down a stair has a straight crest over its joints, and is cut at a ledge', () => {
    const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), wl = w.walls;
    // three pieces along x, the middle one the other way round
    for (const [k, a, b] of [[0, 0, 1.2], [1, 2.4, 1.2], [2, 2.4, 3.6]]) { wl.type[k] = WALL.barrier; wl.owner[k] = 0; wl.born[k] = 60; wl.x1[k] = a; wl.x2[k] = b; wl.y1[k] = wl.y2[k] = 0; }
    /** The drawn columns' feet [x, height], in order. */
    const feet = (ground: (x: number) => number): [number, number][] => {
      const f = new ForceFields(), pane = (f.group.getObjectByName('field.pane') as Mesh).geometry;
      f.update(w, 4, (x) => ground(Math.round(x * 4) / 4), null);
      const p = pane.getAttribute('position'), v = pane.getAttribute('aUV'), out: [number, number][] = [];
      for (const i of new Set(Array.from(pane.index!.array).slice(0, pane.drawRange.count))) if (v.getY(i) === 0) out.push([p.getX(i), p.getY(i)]);
      f.dispose();
      return out.sort((a, b) => a[0] - b[0]);
    };
    const slope = feet((x) => -0.25 * Math.ceil(x / 0.5)).filter(([x]) => x > 1 && x < 2.6);   // clear of the wall's ends
    for (const [x, y] of slope) expect(Math.abs(y - slope[0][1] + 0.5 * (x - slope[0][0]))).toBeLessThan(0.08);
    expect(feet((x) => (x > 2 ? -5 : 0)).every(([x, y]) => y === (x > 2 ? -5 : 0) || Math.abs(x - 2) < 0.15)).toBe(true);
  });

  test('a spent coat is kept to run off its glass, once, until a rewind', () => {
    const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), f = new ForceFields(), wl = w.walls;
    wl.type[0] = WALL.curtain; wl.owner[0] = 0; wl.born[0] = 60;
    wl.x1[0] = 1; wl.x2[0] = 2; wl.y1[0] = wl.y2[0] = 1;
    wl.els[EL.cold - 1] = wl.els[EL.shield - 1] = 1;
    wl.hp[0] = wl.maxHp[0] = 30;
    const spent = () => (f as unknown as { spent: { length: number } }).spent.length;
    w.clock[0] = 119; f.afterStep(w);
    expect(spent()).toBe(0);
    w.clock[0] = 120; spendCoat(w, 0); f.afterStep(w); f.afterStep(w);
    expect(spent()).toBe(1);
    f.update(w, 2.2, () => 0, null);
    expect(f.group.visible).toBe(true);
    w.clock[0] = 119; f.rewind(w);
    expect(spent()).toBe(0);
    f.dispose();
  });

  test('a second ForceFields keeps its own coats and does not re-parent the first one\'s (#158)', () => {
    const a = new ForceFields(), b = new ForceFields();
    type Look = { id: number; group?: Object3D };
    const looks = (f: ForceFields) => (f as unknown as { looks: Look[] }).looks.filter((l) => l.group);
    const la = looks(a), lb = looks(b);
    expect(la.length).toBeGreaterThan(0);
    for (const l of la) {
      expect(lb.some((m) => m.group === l.group)).toBe(false);
      expect(l.group!.parent).not.toBeNull();
      let root: Object3D = l.group!;
      while (root.parent) root = root.parent;
      expect(root).toBe(a.group);
    }
  });
});
