import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FluidCasts, type WaveIn } from '../src/view3d/fx/fluid-casts';
import { HitWaves } from '../src/view3d/fx/missile-hit';
import type { MissileRec } from '../src/view3d/fx/missile-look';
import { LifeFx } from '../src/view3d/fx/life';
import { stonePops, type Line } from '../src/view3d/fx/ring-shape';

const splash = (tick: number, x: number, y = 0, more: { cast?: number; line?: Line; who?: number; device?: boolean } = {}): WaveIn =>
  ({ rec: { tick, who: 0, x, y, r: 2, seed: 1, path: [], ...more }, face: 0, half: Math.PI, ring: false });
/** The boxes with something to set off, by where they stand. */
const lit = (f: FluidCasts): number[] => [...(f as unknown as { casts: Map<string, { x: number; wave: unknown }> }).casts.values()].filter((c) => c.wave).map((c) => c.x);
/** As if a frame had been drawn: each burns in a box, with nothing left to set off. */
const burn = (f: FluidCasts): void => { for (const c of (f as unknown as { casts: Map<string, { flame: unknown; wave: unknown }> }).casts.values()) if (c.wave) { c.flame = { forget: () => {} }; c.wave = null; } };
const make = (): FluidCasts => new FluidCasts(new THREE.Scene(), () => 0);

describe('a healing rock', () => {
  it('lands in a box of its own, not in its caster\'s', () => {
    const life = new LifeFx(), seen: WaveIn[] = [];
    life.fluid = (v) => { seen.push(v); return true; };
    (life as unknown as { bursts: { push(b: unknown): void } }).bursts.push({ rec: splash(0, 5).rec, face: 0, half: Math.PI });
    (life as unknown as { drawRings(t: number, l: null): void }).drawRings(0.05, null);
    expect(seen.map((v) => v.ring)).toEqual([false]);
  });
});

describe('a rock carrying an element', () => {
  const rock = (): MissileRec => ({ slot: 3, owner: 0, t0: 1, x0: 0, z0: 4, vx: 10, vz: 0, n: 3, r: 0.3, seed: 7, end: 2, endX: 0, endZ: 0, y: 1, key: 1, share: new Float32Array(9), splash: 2, rings: [0.5, 1.4, 2], through: [] });

  it('breaks on the fluid where its flight ended, centred on its outer ring, and not before', () => {
    const f = make(), hit = new HitWaves(), seen: WaveIn[] = [], r = rock();
    hit.takes = (v, age) => { seen.push(v); return f.takes('fire', v, age); };
    expect(hit.drawn(r, -1, 2)).toBe(false);
    expect(hit.drawn(r, 0, 2)).toBe(true);
    expect(hit.drawn(r, 0.5, 2)).toBe(true);
    expect(seen[0].rec).toMatchObject({ tick: 120, who: 0, y: 4, r: 2, hot: 2 });
    expect(seen[0].rec.x).toBeCloseTo(10.6);
    expect(lit(f)).toHaveLength(1);
  });

  it('breaks somewhere else when a rollback ends it there', () => {
    const f = make(), hit = new HitWaves(), r = rock();
    hit.takes = (v, age) => f.takes('fire', v, age);
    hit.drawn(r, 0, 2); r.end = 2.4;
    expect(hit.drawn(r, 0, 2)).toBe(true);
    expect(lit(f)).toHaveLength(2);
  });
});

describe('splashes away from their caster', () => {
  it('burn where they went off, two at a time, the oldest giving way', () => {
    const f = make();
    expect(f.takes('fire', splash(100, 5), 0)).toBe(true);
    expect(f.takes('fire', splash(130, 12), 0)).toBe(true);
    expect(lit(f)).toEqual([5, 12]);
    burn(f);
    expect(f.takes('fire', splash(160, 20), 0)).toBe(true);
    expect(lit(f)).toEqual([20]);
  });

  it('are set off once when a rollback makes them again', () => {
    const f = make();
    f.takes('life', splash(100, 5), 0);
    expect(f.takes('life', splash(101, 5), 0.05)).toBe(true);
    expect(lit(f)).toEqual([5]);
  });

  it('keep their own look, from first to last, when others went off just before', () => {
    const f = make(), late = splash(108, 20);
    f.takes('life', splash(100, 5), 0); f.takes('life', splash(104, 12), 0); burn(f);
    expect(f.takes('life', late, 0)).toBe(false);
    f.takes('life', splash(140, 30), 0);
    expect(f.takes('life', late, 0.2)).toBe(false);
    expect(lit(f)).toEqual([30]);
  });

  it('are left to their own effect when first seen halfway, or when a glyph made them', () => {
    const f = make();
    expect(f.takes('fire', splash(100, 5), 0.5)).toBe(false);
    expect(f.takes('fire', splash(100, 5, 0, { device: true }), 0)).toBe(false);
    expect(lit(f)).toEqual([]);
  });

  it('draw a Stone burst as one line, however many rings it is made of', () => {
    const f = make(), pops = stonePops({ x: 1, y: 0, x2: 8, y2: 0 });
    expect(pops.length).toBeGreaterThan(3);
    for (const p of pops) expect(f.takes('frost', splash(100 + p.wait, p.x, p.y, { cast: 100, line: p.line }), 0)).toBe(true);
    expect(lit(f)).toEqual([1]);
  });

  it('a Stone burst has no more rings than its pool draws, spread out to its end', () => {
    for (const [len, half] of [[4.5, 0.45], [12, 1], [15.6, 2.24]]) {
      const pops = stonePops({ x: 0, y: 0, x2: len, y2: 0 }, half), last = pops[pops.length - 1];
      expect(pops.length).toBeLessThanOrEqual(8);
      expect(last.x).toBeLessThanOrEqual(len);
      expect(last.x + 2 * last.r).toBeGreaterThan(len);
    }
  });
});
