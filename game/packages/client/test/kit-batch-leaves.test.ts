import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Foliage, rng } from '../src/lab/foliage';
import { Camera3D } from '../src/view3d/camera3d';
import type { KitScene } from '../src/view3d/kit-scene';
import { batchKit } from '../src/view3d/kit-batch';

// the game's own camera, standing in the middle of the plants below
const game = new Camera3D({ heightAt: () => 0 } as unknown as KitScene);
game.follow([{ x: 5, y: 20 }], 1);
/** How far in front of the game camera a world point is. */
const depth = (v: THREE.Vector3) => -v.clone().applyMatrix4(game.cam.matrixWorldInverse).z;

/** A plant of `n` cards scattered in a 2 m ball, its cards' mesh alone (no canvas textures are drawn in node). */
function plant(seed: number, n: number): THREE.Group {
  const r = rng(seed), F = new Foliage(r);
  for (let i = 0; i < n; i++) F.card([r() * 2 - 1, r() * 2, r() * 2 - 1], [0, 1, 0], 0.2, 'leaf', 'green', 1);
  return F.build();
}
/** A batch's cards in the order they are drawn: each one's centre in the world. */
function drawn(m: THREE.Mesh): THREE.Vector3[] {
  const ix = m.geometry.index!, pos = m.geometry.attributes.position, out: THREE.Vector3[] = [];
  for (let i = 0; i < ix.count; i += 6) {
    if (ix.getX(i) === ix.getX(i + 1)) continue;   // cut out of the batch
    out.push(new THREE.Vector3().fromBufferAttribute(pos, ix.getX(i)).applyMatrix4(m.matrixWorld));
  }
  return out;
}
const key = (v: THREE.Vector3) => v.toArray().map((x) => x.toFixed(3)).join(' ');

describe('kit batching: leaves nearest first', () => {
  it('draws each plant\'s cards near to far, keeps every card, orders the batches, and still cuts one plant out', () => {
    const kit = new THREE.Group(), pieces: THREE.Group[] = [], want: string[] = [];
    const spots: [number, number][] = [[2, 2], [4, 9], [7, 5], [3, 30], [5, 60]];   // three in one cell, then two cells nearer the camera
    spots.forEach(([x, z], i) => {
      const p = plant(i + 1, 40); p.position.set(x, 0, z); p.scale.set(i === 2 ? -1.5 : 1.5, 1.5, 1.5); kit.add(p);   // one mirrored
      pieces.push(p);
    });
    kit.updateMatrixWorld(true);
    for (const p of pieces) want.push(...drawn(p.children[0] as THREE.Mesh).map(key));
    const b = batchKit(kit);
    b.group.updateMatrixWorld(true);
    const ms = b.group.children.filter((o) => (o as THREE.Mesh).geometry.attributes.aCorner) as THREE.Mesh[];
    expect(ms.length).toBe(3);
    expect(ms.flatMap(drawn).map(key).sort()).toEqual(want.sort());
    const bad: string[] = [];
    for (const m of ms) drawn(m).map(depth).forEach((d, i, a) => { if (i % 40 && d < a[i - 1] - 1e-3) bad.push(`card ${i}: ${d} after ${a[i - 1]}`); });
    expect(bad).toEqual([]);
    // the three plants sharing a batch: the one whose nearest card is nearest goes first
    const trio = ms.map(drawn).find((c) => c.length === 120)!, lead = [0, 40, 80].map((i) => depth(trio[i]));
    expect(lead).toEqual([...lead].sort((p, q) => p - q));
    const order = [...ms].sort((p, q) => p.renderOrder - q.renderOrder), first = order.map((m) => Math.min(...drawn(m).map(depth)));
    expect(first).toEqual([...first].sort((p, q) => p - q));
    expect(order.every((m) => m.renderOrder < 0)).toBe(true);
    // one plant cut: its 40 cards leave the batch, the others stay; put back, all are there again
    b.cut(pieces[1], true);
    const gone = new Set(drawn(pieces[1].children[0] as THREE.Mesh).map(key)), left = ms.flatMap(drawn).map(key);
    expect(left.length).toBe(160);
    expect(left.some((k) => gone.has(k))).toBe(false);
    b.cut(pieces[1], false);
    expect(ms.flatMap(drawn).map(key).sort()).toEqual(want);
  });
});
