/**
 * The things on the way to cut, drawn (sim road.ts): the straw goblins fallen off the cart, lying where they are (the
 * drum's goblin model, yard-models.ts), and the clumps of thorn vines across the road, grown like the
 * infirmary's (world/overgrowth.ts) and drawn back as their knots are cut. Each clump is grown the first time a wizard
 * comes near it, and lives in the kit's scene, so a rebuilt scene grows them again.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARCH, KIND, MAX_BODIES, MAX_SEATS, roadGroups, roadLaid, roadLie as lie, roadStanding, type RoadGroup, type World } from '@wizard-sim/sim';
import { M } from '../world/kit-render';
import { overgrowthSlot, setOvergrowth, thicketOvergrowth } from '../world/overgrowth';
import { drillModels, loadYard } from './yard-models';

/** u: a clump is grown, and the straw drawn, once a wizard is this near (the sim lays them at 45). */
const NEAR = 55;
/** s for a cut clump's vines to draw back. */
const CUT_FADE = 0.9;
/** m: how high each clump stands and how far its runners reach across the road, each thicker than the last (the ramp is narrow). */
const TALL = [0.5, 0.75, 1.2], REACH = [2.6, 1.7, 1.05];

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
  m.frustumCulled = false;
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

  hide(): void { this.group.removeFromParent(); this.world = null; }

  private reset(w: World): void {
    this.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    if (this.goblins) { (this.goblins.material as THREE.Material).dispose(); this.goblins.dispose(); this.heaps?.dispose(); }
    this.group.clear(); this.seen.clear(); this.clumps.clear(); this.goblins = this.heaps = null;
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
        if (!near(w, groups[k])) continue;
        this.grow(k, id, groups[k], ground);
        setOvergrowth(id, level(w, k), 0);
      } else setOvergrowth(id, level(w, k), CUT_FADE);
    }
    this.syncStraw(w, ground);
  }

  private grow(k: number, id: string, g: RoadGroup, ground: Ground): void {
    const slot = overgrowthSlot(id);
    if (slot === undefined) return;
    const at = g.markers.map((m) => ground(m.x, m.y).clone());
    const mid = at.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(at.length);
    const n = Number(g.id.split('-')[1]);
    const clump = thicketOvergrowth(at.map((p) => [(p.x - mid.x) / M, (p.y - mid.y) / M, (p.z - mid.z) / M]), 71 + k, TALL[n] ?? 0.6, REACH[n] ?? 1.2, slot);
    clump.scale.setScalar(M); clump.position.copy(mid);
    clump.userData.noFade = true;
    this.group.add(clump);
    this.clumps.add(k);
  }

  private syncStraw(w: World, ground: Ground): void {
    const b = w.bodies, k = roadGroups(w.def).findIndex((g) => g.id === 'straw');
    if (k < 0) return;
    const group = roadGroups(w.def)[k];
    if (!this.goblins) {
      const model = drillModels()?.straw;
      if (!model || !near(w, group)) return;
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
  }
}

/** How grown a clump is drawn: while any knot stands, well clear of its stumps, so what still blocks you is still seen. */
function level(w: World, k: number): number {
  const n = roadStanding(w, k);
  return n ? 0.55 + 0.45 * (n / roadGroups(w.def)[k].markers.length) : 0;
}

function near(w: World, g: RoadGroup): boolean {
  const m = g.markers[0];
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && Math.hypot(w.bodies.x[s] - m.x, w.bodies.y[s] - m.y) < NEAR) return true;
  return false;
}
