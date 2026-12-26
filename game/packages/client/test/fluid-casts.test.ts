import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FluidCasts, type WaveIn } from '../src/view3d/fx/fluid-casts';
import { stonePops, type Line } from '../src/view3d/fx/ring-shape';

const splash = (tick: number, x: number, y = 0, more: { cast?: number; line?: Line; who?: number; device?: boolean } = {}): WaveIn =>
  ({ rec: { tick, who: 0, x, y, r: 2, seed: 1, path: [], ...more }, face: 0, half: Math.PI, ring: false });
/** The boxes with something to set off, by where they stand. */
const lit = (f: FluidCasts): number[] => [...(f as unknown as { casts: Map<string, { x: number; wave: unknown }> }).casts.values()].filter((c) => c.wave).map((c) => c.x);
const make = (): FluidCasts => new FluidCasts(new THREE.Scene(), () => 0);

describe('splashes away from their caster', () => {
  it('burn where they went off, two at a time, the oldest giving way', () => {
    const f = make();
    expect(f.takes('fire', splash(100, 5), 0)).toBe(true);
    expect(f.takes('fire', splash(130, 12), 0)).toBe(true);
    expect(lit(f)).toEqual([5, 12]);
    expect(f.takes('fire', splash(160, 20), 0)).toBe(true);
    expect(lit(f)).toEqual([20, 12]);
  });

  it('are set off once when a rollback makes them again', () => {
    const f = make();
    f.takes('life', splash(100, 5), 0);
    expect(f.takes('life', splash(101, 5), 0.05)).toBe(true);
    expect(lit(f)).toEqual([5]);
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
});
