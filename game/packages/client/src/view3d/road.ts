/**
 * The things on the way to cut, drawn (sim road.ts): the straw goblins fallen off the cart, lying where they are (the
 * drum's goblin model, yard-models.ts), and the clumps of thorn vines across the road, grown like the
 * infirmary's (world/overgrowth.ts) in from the road's edge and drawn back as their knots are cut; with them a few
 * loose runners along the way that nothing cuts. Each is grown the first time a wizard comes near it, and lives in the
 * kit's scene, so a rebuilt scene grows them again.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARCH, KIND, MAX_BODIES, MAX_SEATS, roadGroups, roadLaid, roadLie as lie, roadKnots, roadStanding, type RoadGroup, type World } from '@wizard-sim/sim';
import { M } from '../world/kit-render';
import { overgrowthSlot, setOvergrowth, shakeOvergrowth, thicketOvergrowth, thicketVines, type Vine } from '../world/overgrowth';
import type { Cuttings } from './cuttings';
import { Bitten, KNOT_FADE, KNOT_THROW, thrownFrom } from './vine-knots';
import { drillModels, loadYard } from './yard-models';

/** u: a clump is grown, and the straw drawn, once a wizard is this near (the sim lays them at 45). */
const NEAR = 55;
/** s for a cut clump's vines to draw back. */
const CUT_FADE = 0.9;
/** m: how high each clump stands, each thicker than the last. */
const TALL = [0.5, 0.75, 1.2];
/**
 * How each clump's runners come over the road's edge, as [m in from the edge, m above the road] pairs from where the
 * runner starts: out of the grass past the gate, out of the bridge's side and up over its parapet, and off the top of the
 * rock wall down onto the ramp. A height of null is on the ground there (the cliff's top), less a little so the cane's
 * cut end is buried.
 */
const OVER: [number, number | null][][] = [
  [[-0.4, 0.02], [0.3, 0.07]],
  [[0.1, -0.55], [-0.3, 0.1], [-0.2, 0.95], [0.1, 1.2], [0.45, 0.45], [0.8, 0.07]],
  [[-1.1, null], [-0.35, null], [0.15, 0.9], [0.45, 0.25], [0.85, 0.07]],
];

type Ground = (x: number, y: number) => THREE.Vector3;

/** A cut goblin's heap, painted on its vertices, so it is one mesh. */
const STRAW = 0xd9b04c, DARK = 0x6f5626;
const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
/** The straw goblin model's colour is taken down by this, as the drum's is, or a low sun burns its folds out. */
const TONE = 0.8;
/** u: how far off the ground a goblin lies on its back (the model stands on its feet, drum.ts). */
const LIE = 0.3;

type Put = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rx?: number, ry?: number, rz?: number) => void;

/** One geometry from the parts `build` places. */
function merged(build: (part: Put) => void): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], c = new THREE.Color(), o = new THREE.Object3D();
  build((geo, color, x, y, z, rx = 0, ry = 0, rz = 0) => {
    o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.updateMatrix();
    geo.applyMatrix4(o.matrix);
    c.set(color);
    const n = geo.attributes.position.count, col = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) col.set([c.r, c.g, c.b], k * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(geo);
  });
  const out = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return out;
}

/** What is left of a cut one: a low heap of loose straw (u). */
const heapGeo = () => merged((part) => {
  for (let k = 0; k < 26; k++) {
    part(new THREE.CylinderGeometry(0.045, 0.03, 0.75, 3, 1, true), k % 4 ? STRAW : DARK,
      Math.cos(k * 2.4) * 0.025 * k, 0.05 + 0.004 * k, Math.sin(k * 2.4) * 0.025 * k, 0, k * 1.7, Math.PI / 2);
  }
});

/** All the goblins, or all the heaps, as one draw: `n` of them at most. */
function figures(geo: THREE.BufferGeometry, mat: THREE.Material, n: number): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.count = 0; m.castShadow = m.receiveShadow = true;
  return m;
}
const POSE = new THREE.Object3D();
/** Instance k of `m` at `p`, turned `turns` round; `fallen`: tipped onto its back and lifted off the ground. */
function place(m: THREE.InstancedMesh, k: number, p: THREE.Vector3, turns: number, fallen = false): void {
  POSE.position.copy(p); POSE.rotation.set(0, turns * Math.PI * 2, 0);
  if (fallen) { POSE.position.y += LIE; POSE.rotateZ(1.5); }
  POSE.updateMatrix();
  m.setMatrixAt(k, POSE.matrix);
}

export class RoadView {
  private group = new THREE.Group();
  private world: World | null = null;
  private goblins: THREE.InstancedMesh | null = null;
  private heaps: THREE.InstancedMesh | null = null;
  /** Where each live straw body was last seen: a heap is left there when it's cut. */
  private seen = new Map<number, { p: THREE.Vector3; turns: number }>();
  private clumps = new Set<number>();
  private runners = false;
  private bitten = new Bitten();

  constructor(private cuttings: Cuttings) {}

  hide(): void { this.group.removeFromParent(); this.world = null; }

  private reset(w: World): void {
    this.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    if (this.goblins) { (this.goblins.material as THREE.Material).dispose(); this.goblins.dispose(); this.heaps?.dispose(); }
    this.group.clear(); this.seen.clear(); this.clumps.clear(); this.runners = false; this.bitten.reset(); this.goblins = this.heaps = null;
    this.world = w;
  }

  sync(w: World, root: THREE.Object3D, ground: Ground): void {
    // a new world, or a scene rebuilt under us (its overgrowth groups forgotten): start over
    if (w !== this.world || this.group.parent !== root) { this.reset(w); root.add(this.group); }
    loadYard();
    const groups = roadGroups(w.def);
    for (let k = 0; k < groups.length; k++) {
      if (groups[k].id === 'straw') continue;
      const id = `road-${groups[k].id}`;
      if (!this.clumps.has(k)) {
        if (!near(w, groups[k].markers[0])) continue;
        this.grow(k, id, groups[k], w, ground);
        setOvergrowth(id, level(w, k), 0);
      } else setOvergrowth(id, level(w, k), CUT_FADE);
      this.bite(k, id, groups[k], w, ground);
    }
    this.syncRunners(w, ground);
    this.syncStraw(w, ground);
  }

  /** Each knot of a clump goes at its own blow, and the clump is shaken with it. */
  private bite(k: number, id: string, g: RoadGroup, w: World, ground: Ground): void {
    const n = Number(g.id.split('-')[1]), high = (TALL[n] ?? 0.6) * M;
    roadKnots(w, k).forEach((left, j) => {
      const own = `${id}-${j}`, m = g.markers[j];
      setOvergrowth(own, left, KNOT_FADE);
      if (!this.bitten.by(own, left)) return;
      shakeOvergrowth(own, KNOT_THROW); shakeOvergrowth(id, KNOT_THROW / 2);
      const at = ground(m.x, m.y), [dx, dz] = thrownFrom(w, m.x, m.y);
      this.cuttings.burst(new THREE.Vector3(at.x, at.y + high * 0.5, at.z), at.y, dx, dz, 0.5 + high * 0.25, left <= 0);
    });
  }

  private grow(k: number, id: string, g: RoadGroup, w: World, ground: Ground): void {
    const slot = overgrowthSlot(id);
    if (slot === undefined) return;
    const n = Number(g.id.split('-')[1]), edge = w.def.markers.find((m) => m.id === `road-edge-${n}`);
    const at = g.markers.map((m) => ground(m.x, m.y).clone());
    const mid = at.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(at.length);
    const local = (p: THREE.Vector3): [number, number, number] => [(p.x - mid.x) / M, (p.y - mid.y) / M, (p.z - mid.z) / M];
    const runners: [number, number, number][][] = [];
    if (edge) {
      // from the edge to the knots, one for every other knot and one more, spread a little along the road
      const count = Math.ceil(g.markers.length / 2) + 1, in_ = Math.sign(g.markers[0].y - edge.y) || 1;
      for (let j = 0; j < count; j++) {
        const knot = g.markers[(j * 2 + 1) % g.markers.length], x = edge.x + (j / (count - 1) - 0.5) * 3 + (lie(j) - 0.5) * 0.6;
        const base = ground(x, edge.y + in_ * 0.7 * M).y;   // the road's own height, just inside the edge
        // (slanting and wandering as it comes over, or a climb reads as a row of posts)
        const lean = (j % 2 ? 1 : -1) * (2 + lie(j) * 1.6);
        const pts = OVER[n].map(([d, up], i): [number, number, number] => {
          const left = 1 - i / (OVER[n].length - 1);
          const flat = ground(x + lean * left + Math.sin(j * 3.1 + i * 2.2) * 0.6 * left, edge.y + in_ * d * M);
          // (measured from the road: past the edge is a gorge, or a cliff)
          const y = up === null ? flat.y + (i ? 0.08 : -0.15) * M : base + up * M;
          return local(new THREE.Vector3(flat.x, y, flat.z));
        });
        // and on over the road to its knot, wandering
        const from = OVER[n][OVER[n].length - 1][0] * M, y0 = edge.y + in_ * from;
        for (const t of [0.35, 0.7, 1]) {
          const p = ground(x + (knot.x - x) * t + Math.sin(j * 2.7 + t * 5) * 0.5 * (1 - t), y0 + (knot.y - y0) * t);
          pts.push(local(p.clone().setY(p.y + 0.07 * M)));
        }
        runners.push(pts);
      }
    }
    const clump = thicketOvergrowth(thicketVines(at.map(local), 71 + k, TALL[n] ?? 0.6, runners, n === 2 ? 0 : 0.3, n === 2 && edge ? (edge.y + 0.9 * M - mid.z) / M : undefined, g.markers.map((_, j) => overgrowthSlot(`${id}-${j}`, 1))), 71 + k, slot);   // (bare off the ramp's wall: a leaf on a cane inside the rock would float)
    this.show(clump, mid);
    this.clumps.add(k);
  }

  private show(vines: THREE.Group, at: THREE.Vector3): void {
    vines.scale.setScalar(M); vines.position.copy(at);
    vines.userData.noFade = true;
    this.group.add(vines);
  }

  /** The loose runners along the way (markers road-runner-<i>-<end>): flat on the ground, with no knots, all one group. */
  private syncRunners(w: World, ground: Ground): void {
    if (this.runners) return;
    const mark = (i: number, e: number) => w.def.markers.find((m) => m.id === `road-runner-${i}-${e}`);
    const first = mark(0, 0);
    const slot = first && near(w, first) ? overgrowthSlot('road-runners') : undefined;
    if (!first || slot === undefined) return;
    const from = ground(first.x, first.y).clone(), vines: Vine[] = [];
    for (let i = 0; ; i++) {
      const a = mark(i, 0), b = mark(i, 1);
      if (!a || !b) break;
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      // a cane from the edge (its first point, the cut end sunk in the grass) with a side shoot that leaves it a third along
      const wave = (t: number) => Math.sin(i * 2 + t * 6) * 0.2;
      const cane = (start: number, side: number, r0: number): Vine => ({
        pts: [0, 0.25, 0.5, 0.75, 1].map((u): [number, number, number] => {
          const t = start + (1 - start) * u, off = wave(t) + side * u;
          const p = ground(a.x + dx * t - (dy / len) * off, a.y + dy * t + (dx / len) * off);
          return [(p.x - from.x) / M, (p.y - from.y) / M + (t ? 0.06 : -0.12), (p.z - from.z) / M];
        }),
        r0, r1: 0.018, lag: 0, stump: 0.12, leaf: 0.3, bloom: 0, thorn: 2.2,
      });
      vines.push(cane(0, 0, 0.1), cane(0.35, i % 2 ? 0.8 : -0.8, 0.05));
    }
    this.show(thicketOvergrowth(vines, 131, slot), from);
    this.runners = true;
  }

  private syncStraw(w: World, ground: Ground): void {
    const b = w.bodies, k = roadGroups(w.def).findIndex((g) => g.id === 'straw');
    if (k < 0) return;
    const group = roadGroups(w.def)[k];
    if (!this.goblins) {
      const model = drillModels()?.straw;
      if (!model || !near(w, group.markers[0])) return;
      // (its own copies: a rebuilt scene disposes what is under it, and the drum wears the loaded one)
      const mat = model.material.clone();
      mat.color.setScalar(TONE);
      this.group.add((this.goblins = figures(model.geometry.clone(), mat, group.markers.length)), (this.heaps = figures(heapGeo(), MAT, group.markers.length)));
    }
    let n = 0;
    if (!roadLaid(w, k)) {
      // not laid in the sim yet (it does that nearer): drawn where it will lie, so it never pops into view
      for (const [j, m] of group.markers.entries()) place(this.goblins, n++, ground(m.x, m.y), lie(j), true);
    } else {
      // heaps are placed afresh each time from what is gone now, so a cut that rolls back leaves none
      let cut = 0;
      for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
        const live = b.kind[i] === KIND.enemy && b.arch[i] === ARCH.loose;
        let at = this.seen.get(i);
        if (!live) {
          // cut: it comes apart where it lay
          if (at && cut < group.markers.length) place(this.heaps!, cut++, at.p, at.turns);
          continue;
        }
        if (!at) this.seen.set(i, (at = { p: new THREE.Vector3(), turns: 0 }));
        at.p.copy(ground(b.x[i], b.y[i])); at.turns = b.face[i];
        place(this.goblins, n++, at.p, at.turns, true);
      }
      this.heaps!.count = cut;
      this.heaps!.instanceMatrix.needsUpdate = true;
    }
    this.goblins.count = n;
    this.goblins.instanceMatrix.needsUpdate = true;
    // (culled by where they lie now, or they're drawn from anywhere on the map)
    this.goblins.computeBoundingSphere();
    this.heaps!.computeBoundingSphere();
  }
}

/** How grown a clump is drawn: while any knot stands, well clear of its stumps, so what still blocks you is still seen. */
function level(w: World, k: number): number {
  const n = roadStanding(w, k);
  return n ? 0.55 + 0.45 * (n / roadGroups(w.def)[k].markers.length) : 0;
}

function near(w: World, m: { x: number; y: number }): boolean {
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && Math.hypot(w.bodies.x[s] - m.x, w.bodies.y[s] - m.y) < NEAR) return true;
  return false;
}
