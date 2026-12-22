import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { WELL, type CrystalState } from '@wizard-sim/sim';
import { BatteryWell, shards, stutter } from '../src/world/battery-well';

type Faces = ReturnType<typeof shards>[number];
const volume = (s: Faces): number => {
  let v = 0;
  for (const f of s) for (let i = 1; i + 1 < f.loop.length; i++) v += f.loop[0].dot(f.loop[i].clone().cross(f.loop[i + 1])) / 6;
  return v;
};
/** The shards' places and turns, the arms' lean, and what of the light is drawn. */
const picture = (w: BatteryWell): number[] => {
  const out: number[] = [];
  w.group.traverse((o) => { out.push(...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray(), o.visible ? 1 : 0); });
  return out;
};
const meshes = (w: BatteryWell): THREE.Mesh[] => { const out: THREE.Mesh[] = []; w.group.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.castShadow) out.push(o as THREE.Mesh); }); return out; };
/** The four shards: the solid pieces after the plinth and the three arms. */
const pieces = (w: BatteryWell): THREE.Mesh[] => meshes(w).slice(4);
const bounds = (m: THREE.Mesh): THREE.Box3 => new THREE.Box3().setFromObject(m, true);
const dead: CrystalState = { is: 'dead', k: 0 };

describe("the battery's crystal (world/battery-well.ts)", () => {
  it('is cut into four closed shards that make up the whole diamond', () => {
    const four = shards(), vols = four.map(volume);
    expect(four).toHaveLength(4);
    for (const v of vols) expect(v).toBeGreaterThan(0.1);
    // closed: every edge is walked once each way, so the faces' areas sum to nothing
    for (const s of four) {
      const sum = new THREE.Vector3();
      for (const f of s) for (let i = 1; i + 1 < f.loop.length; i++) sum.add(f.loop[i].clone().sub(f.loop[0]).cross(f.loop[i + 1].clone().sub(f.loop[0])));
      expect(sum.length()).toBeLessThan(1e-6);
    }
    // whole again when nothing is loose: no gap between them
    const w = new BatteryWell(), ps = pieces(w);
    expect(ps).toHaveLength(4);
    const box = ps.reduce((b, p) => b.union(bounds(p)), new THREE.Box3());
    expect(box.max.y - box.min.y).toBeGreaterThan(4);
  });

  it('draws the same picture for the same state and time, whatever it drew before', () => {
    const a = new BatteryWell(), b = new BatteryWell();
    const seen: [CrystalState, number][] = [[{ is: 'burst', k: 0.7 }, 31], [dead, 32], [{ is: 'relit', k: 0.5 }, 40], [{ is: 'failing', k: 0.6 }, 12]];
    for (const [s, t] of seen) a.pose(s, t);
    b.pose(...seen[3]);
    expect(picture(a)).toEqual(picture(b));
  });

  it('drops its shards straight down and leaves them on the disc and the paving, none under it', () => {
    const w = new BatteryWell(), tops: number[] = [];
    for (let i = 0; i <= 40; i++) { w.pose({ is: 'burst', k: i / 40 }, 5 + (i / 40) * WELL.burst); tops.push(Math.max(...pieces(w).map((p) => bounds(p).max.y))); }
    expect(Math.max(...tops)).toBeLessThan(tops[0] + 0.3);   // nothing flies up
    w.pose({ is: 'burst', k: 1 }, 9); const last = picture(w);
    w.pose(dead, 9);
    picture(w).forEach((v, i) => expect(v).toBeCloseTo(last[i], 3));   // the burst ends where dead begins
    const bs = pieces(w).map(bounds);
    for (const b of bs) { expect(b.min.y).toBeGreaterThan(-0.05); expect(b.max.y).toBeLessThan(3.4); }
    expect(bs[0].max.y).toBeGreaterThan(2);   // the lower half still stands
    expect(bs.filter((b) => b.min.y < 0.1)).toHaveLength(2);   // two on the paving
  });

  it('ends its relighting whole, as it stands healthy', () => {
    const a = new BatteryWell(), b = new BatteryWell();
    a.pose({ is: 'relit', k: 1 }, 7); b.pose({ is: 'healthy', k: 0 }, 7);
    pieces(a).forEach((p, k) => { expect(p.position.distanceTo(pieces(b)[k].position)).toBeLessThan(1e-3); });
  });

  it('stutters only while it fails, and more the worse it is', () => {
    const lit = (f: number) => { let n = 0; for (let i = 0; i < 2000; i++) n += stutter(3, i / 20, f); return n / 2000; };
    expect(lit(0)).toBe(1);
    expect(lit(0.33)).toBeLessThan(0.95); expect(lit(1)).toBeLessThan(lit(0.33));
  });
});
