import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { WELL, type CrystalState } from '@wizard-sim/sim';
import { BatteryWell, diamond, shards, gasps, heave, stutter, supply } from '../src/world/battery-well';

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
/** The four shards: the solid pieces after the plinth and the arms, which are one mesh. */
const pieces = (w: BatteryWell): THREE.Mesh[] => meshes(w).slice(2);
const corners = (m: THREE.Mesh): THREE.Vector3[] => { m.updateWorldMatrix(true, false); return Array.from({ length: m.geometry.attributes.position.count }, (_, i) => m.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(m.matrixWorld)); };
/** Shard k's faces as planes where mesh m has it: inside is n . p < d. */
const faces = (k: number, m: THREE.Mesh): [THREE.Vector3, number][] => {
  const turn = new THREE.Matrix3().getNormalMatrix(m.matrixWorld), all = corners(m);
  return shards()[k].map((f) => {
    const n = new THREE.Vector3(); for (let i = 1; i + 1 < f.loop.length; i++) n.add(f.loop[i].clone().sub(f.loop[0]).cross(f.loop[i + 1].clone().sub(f.loop[0])));
    n.applyMatrix3(turn).normalize();
    return [n, Math.max(...all.map((v) => n.dot(v)))];
  });
};
const bounds = (m: THREE.Mesh): THREE.Box3 => new THREE.Box3().setFromObject(m, true);
const dead: CrystalState = { is: 'dead', k: 0 };

describe("the battery's crystal (world/battery-well.ts)", () => {
  it('is cut into four closed shards that make up the whole diamond', () => {
    const four = shards(), vols = four.map(volume);
    expect(four).toHaveLength(4);
    for (const v of vols) expect(v).toBeGreaterThan(0.1);
    // nothing is missing and nothing overlaps
    expect(vols.reduce((a, b) => a + b)).toBeCloseTo(volume(diamond()), 6);
    // closed: the faces' areas, as arrows out of them, sum to nothing
    for (const s of four) {
      const sum = new THREE.Vector3();
      for (const f of s) for (let i = 1; i + 1 < f.loop.length; i++) sum.add(f.loop[i].clone().sub(f.loop[0]).cross(f.loop[i + 1].clone().sub(f.loop[0])));
      expect(sum.length()).toBeLessThan(1e-6);
    }
  });

  it('draws the same picture for the same state and time, whatever it drew before', () => {
    const a = new BatteryWell(), b = new BatteryWell();
    const seen: [CrystalState, number][] = [[{ is: 'burst', k: 0.7 }, 31], [dead, 32], [{ is: 'relit', k: 0.5 }, 40], [{ is: 'failing', k: 0.6 }, 12]];
    for (const [s, t] of seen) a.pose(s, t);
    b.pose(...seen[3]);
    expect(picture(a)).toEqual(picture(b));
  });

  it('drops its shards straight down and leaves them on the disc', () => {
    const w = new BatteryWell(), tops: number[] = [];
    for (let i = 0; i <= 40; i++) { w.pose({ is: 'burst', k: i / 40 }, 5 + (i / 40) * WELL.burst); tops.push(Math.max(...pieces(w).map((p) => bounds(p).max.y))); }
    expect(Math.max(...tops)).toBeLessThan(tops[0] + 0.3);   // nothing flies up
    w.pose({ is: 'burst', k: 1 }, 9); const last = picture(w);
    w.pose(dead, 9);
    picture(w).forEach((v, i) => expect(v).toBeCloseTo(last[i], 3));   // the burst ends where dead begins
    const bs = pieces(w).map(bounds), disc = 0.9;
    for (const b of bs) { expect(b.min.y).toBeGreaterThan(disc - 0.2); expect(b.min.y).toBeLessThan(disc + 0.05); }
    expect(bs[0].max.y).toBeGreaterThan(disc + 2);   // the lower half still stands
  });

  it('lies dead inside the ring no foot can enter, no shard cutting into another or an arm', () => {
    const w = new BatteryWell(); w.pose(dead, 9);
    const solid = pieces(w).map((p) => corners(p)), arms = corners(meshes(w)[1]);
    // a wizard's middle stays 1.95 u out (the prop's circle, 1.5, and a body's 0.45)
    for (const s of solid) for (const v of s) expect(Math.hypot(v.x, v.z)).toBeLessThan(2.05);
    const planes = pieces(w).map((p, k) => faces(k, p)), deep: string[] = [];
    const inside = (v: THREE.Vector3, k: number) => Math.min(...planes[k].map(([n, d]) => d - n.dot(v)));
    solid.forEach((s, i) => planes.forEach((_, k) => { if (i !== k) for (const v of s) if (inside(v, k) > 0.03) deep.push(`shard ${i} in ${k}`); }));
    for (const v of arms) planes.forEach((_, k) => { if (inside(v, k) > 0.03) deep.push(`arm in ${k}`); });
    expect([...new Set(deep)]).toEqual([]);
  });

  it('ends its relighting whole, as it stands healthy', () => {
    const a = new BatteryWell(), b = new BatteryWell();
    a.pose({ is: 'relit', k: 1 }, 7); b.pose({ is: 'healthy', k: 0 }, 7);
    pieces(a).forEach((p, k) => { expect(p.position.distanceTo(pieces(b)[k].position)).toBeLessThan(1e-3); expect(p.quaternion.angleTo(pieces(b)[k].quaternion)).toBeLessThan(1e-3); });
  });

  it('sends its last along the lines in gulps: what reaches a lotus is what the line shows there, later the further off', () => {
    const wrong: string[] = []; let low = 0, n = 0;
    for (let t = 3; t < 40; t += 0.05, n++) {
      const here = supply(t, 9), dark = gasps(t).some(([mid, half]) => Math.abs(mid - 9) < half * 0.5), clear = gasps(t).every(([mid, half]) => Math.abs(mid - 9) > half * 1.3);
      if (here < 0.5) low++;
      if ((dark && here > 0.05) || (clear && here < 0.99)) wrong.push(t.toFixed(2));
      if (Math.abs(supply(t + 1, 18) - here) > 1e-6) wrong.push(`late ${t.toFixed(2)}`);
    }
    expect(wrong).toEqual([]);
    expect(low / n).toBeGreaterThan(0.25); expect(low / n).toBeLessThan(0.6);   // it falters: mostly lit, and dark often
  });

  it('strains in heaves, each harder than the last, and is at its fullest as it bursts', () => {
    const peaks: number[] = [];
    for (let q = 0.01; q < 0.99; q += 0.01) if (heave(q) > heave(q - 0.01) && heave(q) >= heave(q + 0.01)) peaks.push(heave(q));
    expect(peaks.length).toBeGreaterThanOrEqual(2);
    expect(peaks).toEqual([...peaks].sort((a, b) => a - b));
    expect(heave(0)).toBe(0); expect(heave(1)).toBeCloseTo(1);
  });

  it('stutters only while it fails, and more the worse it is', () => {
    const lit = (f: number) => { let n = 0; for (let i = 0; i < 2000; i++) n += stutter(3, i / 20, f); return n / 2000; };
    expect(lit(0)).toBe(1);
    expect(lit(0.33)).toBeLessThan(0.95); expect(lit(1)).toBeLessThan(lit(0.33));
  });
});
