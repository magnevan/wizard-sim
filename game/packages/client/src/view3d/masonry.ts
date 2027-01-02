/**
 * Walls, arches and timber for a place the game lays by itself and not from a kit scene (the hall of doors, places.ts), of the game's own
 * building stone and wood (world/building). In sim u: x east, y south, z up from the floor.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { beam, colour, log, type Rnd } from '../world/building/dress';
import { M, geometry } from '../world/building/mesh';
import type { Face, V3 } from '../world/building/model';
import { roofSlate } from '../world/building/place';
import { gilt, leafless, lookMats, surface, trimStone, wallStone } from '../world/building/surface';
import { lanternIron } from '../world/kit-lights';

export type Stuff = 'wall' | 'shade' | 'trim' | 'floor' | 'wood' | 'slate' | 'gold' | 'iron' | 'grey' | 'ice' | 'cope';
/** What the hall of doors is made of, and its doors: one material each, so that every part of one joins one mesh. */
export function stuffs(): Record<Stuff, THREE.Material> {
  const dry = { moss: 0, foot: 0.3 };
  return {
    wall: wallStone({ ...dry, color: 0xd6b9a6, blocks: { l: 1.05, h: 0.55, joint: 0.009, shoulder: 0.035, tone: 0.3 } }), shade: wallStone({ ...dry, color: 0x7d6a78, blocks: { l: 1.05, h: 0.55, joint: 0.009, shoulder: 0.035, tone: 0.3 } }),
    trim: trimStone({ ...dry, color: 0xf2dcc0, alt: undefined }), grey: trimStone({ ...dry, color: 0xb9bcc6, alt: undefined }), ice: trimStone({ ...dry, color: 0x93a9d2, alt: undefined }), cope: trimStone({ ...dry, color: 0x8c96b4, alt: undefined }),
    floor: surface('sandstone-plain', { color: 0x8f86a6, relief: 1.1, mottle: 2, blocks: { l: 1.3, h: 0.85, joint: 0.012, shoulder: 0.03, tone: 0.36, dark: 0.55 } }),
    wood: leafless(lookMats().wood), slate: leafless(roofSlate()), gold: gilt(), iron: lanternIron(),
  };
}
export const v = (x: number, y: number, z: number): V3 => [x / M, y / M, z / M];
/** The faces made so far, by what they are made of. */
export class Masonry {
  readonly faces = new Map<Stuff, Face[]>();
  add(of: Stuff, ...f: Face[]): void { const at = this.faces.get(of); if (at) at.push(...f); else this.faces.set(of, [...f]); }
  /** A flat piece with these corners, its outside toward `out`. */
  face(of: Stuff, out: V3, ...p: [number, number, number][]): void { this.add(of, { pts: p.map((q) => v(...q)), out }); }
  /** A squared block, x, y and z from and to. */
  box(of: Stuff, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void {
    this.face(of, [0, 0, 1], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); this.face(of, [0, 0, -1], [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]);
    for (const [y, o] of [[y0, -1], [y1, 1]]) this.face(of, [0, o, 0], [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);
    for (const [x, o] of [[x0, -1], [x1, 1]]) this.face(of, [o, 0, 0], [x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]);
  }
  /** A run of blocks about `long` u each along x or y, with open joints between them. */
  course(of: Stuff, along: 'x' | 'y', from: number, to: number, side0: number, side1: number, z0: number, z1: number, long = 2): void {
    const n = Math.max(1, Math.round((to - from) / long)), each = (to - from) / n, gap = 0.02, sunk = 0.035;
    // (one long block a little within them closes the joints)
    if (along === 'x') this.box(of, from + sunk, to - sunk, side0 + sunk, side1 - sunk, z0, z1 - sunk); else this.box(of, side0 + sunk, side1 - sunk, from + sunk, to - sunk, z0, z1 - sunk);
    for (let k = 0; k < n; k++) { const a = from + k * each + gap, b = from + (k + 1) * each - gap; if (along === 'x') this.box(of, a, b, side0, side1, z0, z1); else this.box(of, side0, side1, a, b, z0, z1); }
  }
  /** Timber from p to q (u), `wide` across and `deep` along `up`. */
  timber(p: readonly [number, number, number], q: readonly [number, number, number], wide: number, deep: number, up: V3, tint: string, rnd: Rnd): void { this.add('wood', ...beam(v(...p), v(...q), wide / M, deep / M, up, colour(tint, 'wood', 0.9 + 0.2 * rnd()), rnd)); }
  /** A round log from p to q (u), its ends cut, or drawn to a point `tip` u past q. */
  trunk(p: readonly [number, number, number], q: readonly [number, number, number], thick: number, tint: string, rnd: Rnd, tip = 0): void {
    const bark = colour(tint, 'wood', 0.85 + 0.3 * rnd()), cut = colour('#c99a62', 'wood');
    this.add('wood', ...log(v(...p), v(...q), thick / M, bark, cut, rnd));
    for (let k = 0; tip && k < 8; k++) { const a = (k / 8) * 2 * Math.PI, b = ((k + 1) / 8) * 2 * Math.PI, m = (a + b) / 2; this.add('wood', { pts: [v(q[0] + thick * Math.cos(a), q[1] + thick * Math.sin(a), q[2]), v(q[0] + thick * Math.cos(b), q[1] + thick * Math.sin(b), q[2]), v(q[0], q[1], q[2] + tip)], out: [Math.cos(m), Math.sin(m), 0.4], tint: cut }); }
  }
  /** The stones of an arch that stands out of the wall face `front` (y), round an opening `half` u to each side of x. */
  arch(of: Stuff, x: number, spring: number, half: number, rise: number, wide: number, front: number, proud: number, n: number, key = true): void {
    const at = (a: number, grow: number): [number, number] => [x - Math.cos(a) * (half + grow), spring + Math.sin(a) * (rise + grow)];
    for (let k = 0; k < n; k++) {
      const mid = key && k === (n - 1) / 2, a = (k / n) * Math.PI + 0.006, b = ((k + 1) / n) * Math.PI - 0.006, m = (a + b) / 2, more = mid ? 0.22 : 0, y = front + proud + (mid ? 0.1 : 0);
      const [a0, b0, b1, a1] = [at(a, mid ? -0.1 : 0), at(b, mid ? -0.1 : 0), at(b, wide + more), at(a, wide + more)], o: V3 = [-Math.cos(m), 0, Math.sin(m)];
      this.face(of, [0, 1, 0], [a0[0], y, a0[1]], [b0[0], y, b0[1]], [b1[0], y, b1[1]], [a1[0], y, a1[1]]);
      this.face(of, o, [a1[0], front, a1[1]], [b1[0], front, b1[1]], [b1[0], y, b1[1]], [a1[0], y, a1[1]]);
      this.face(of, [-o[0], 0, -o[2]], [a0[0], front, a0[1]], [b0[0], front, b0[1]], [b0[0], y, b0[1]], [a0[0], y, a0[1]]);
      this.face(of, [-Math.sin(a), 0, -Math.cos(a)], [a0[0], front, a0[1]], [a1[0], front, a1[1]], [a1[0], y, a1[1]], [a0[0], y, a0[1]]);
      this.face(of, [Math.sin(b), 0, Math.cos(b)], [b0[0], front, b0[1]], [b1[0], front, b1[1]], [b1[0], y, b1[1]], [b0[0], y, b0[1]]);
    }
  }
  /** One mesh for each thing it is made of. */
  meshes(mats: Record<Stuff, THREE.Material>): THREE.Mesh[] {
    return [...this.faces].map(([of, f]) => { const m = new THREE.Mesh(geometry(f, false, of === 'wood'), mats[of]); m.castShadow = of !== 'floor'; m.receiveShadow = true; m.raycast = () => {}; return m; });
  }
}

/** Joins the pieces that one material covers into one mesh each, but for those in `apart`. */
export function joined(group: THREE.Group, apart: ReadonlySet<THREE.Object3D>): void {
  const sets = new Map<string, THREE.Mesh[]>();
  group.updateMatrixWorld(true);
  const seek = (o: THREE.Object3D): void => {
    if (apart.has(o)) return;
    if (o instanceof THREE.Mesh && !Array.isArray(o.material)) { const k = [o.material.uuid, Object.keys(o.geometry.attributes).sort(), o.castShadow, o.receiveShadow, o.renderOrder].join(); sets.set(k, [...(sets.get(k) ?? []), o]); }
    o.children.forEach(seek);
  };
  seek(group);
  const home = group.matrixWorld.clone().invert();
  for (const ms of sets.values()) {
    if (ms.length < 2) continue;
    const gs = ms.map((m) => { const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); return g.applyMatrix4(home.clone().multiply(m.matrixWorld)); });
    const one = new THREE.Mesh(mergeGeometries(gs)!, ms[0].material); one.castShadow = ms[0].castShadow; one.receiveShadow = ms[0].receiveShadow; one.renderOrder = ms[0].renderOrder; one.raycast = () => {};
    if (ms.every((m) => m.userData.kit)) one.userData.shared = true; // (the kit's own material: not ours to throw away)
    for (const g of gs) g.dispose();
    for (const m of ms) m.removeFromParent();
    group.add(one);
  }
}
