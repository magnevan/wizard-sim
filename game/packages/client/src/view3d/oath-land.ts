/**
 * What the sworn knights and the levy leave about the land of "The oath" (sim oath-land.ts), drawn: the seven's gravestones, by them, before
 * them, on their backs and at last under the grass of the hill; the big fork of the one with a brother; the doors on their way to the king;
 * the forks and doors that lie in rows along the white paths once the dead have been sent home; and the wedding cake.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARCH, MAX_BODIES, MAX_SEATS, SWORN, behindStone, bringsDoor, goesUp, hasGone, inOath, markerOf, oathNow, swornBody, taleEnded, type World } from '@wizard-sim/sim';
import { moodLit } from '../world/mood';
import { chalkFigure } from './chalk-figure';
import { hash } from './fx/math';
import { PAINTS, boardsShape, trimShape } from './oath';
import { inColour } from './oath-people';
import { LONG, forkShape, stoneShape } from './oath-props';

type Ground = (x: number, y: number) => THREE.Vector3;
type At = readonly [number, number];
type Pt = { x: number; y: number };
type Carried = Pt & { a: number; k: number; t: number };
/** u off the ground that a door is carried. */
const OVERHEAD = 2.35;
const TAU = Math.PI * 2;
/** Of each knight's stone, where it lies: the marker, and how: upright, or flat (the goblins' table, on two logs). */
const STONES = [['cutting-stone-0', 0], ['sheepfold-stone-0', 0], ['sheepfold-stone-1', 0], ['stonecamp-stone-0', 0.72], ['steinar-stone-0', 0]] as const;
/** × a levy fork that the brother's is, and u from its butt that he holds it. */
const FORK = { big: 1.35, held: 1.5 } as const;
const MOST = { forks: 90, doors: 60, stones: 16 } as const;
/** u from the party that things on the ground are drawn at all. */
const FAR = 70;

/** The cake on its board, its foot in the origin: three tiers, icing that has run, and two figures under an arch. */
function cakeShape(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [inColour(new THREE.CylinderGeometry(0.78, 0.78, 0.07, 20).translate(0, 0.035, 0), '#8a6a45')];
  [[0.64, 0.4], [0.46, 0.36], [0.28, 0.32]].reduce((y, [r, h], k) => {
    parts.push(inColour(new THREE.CylinderGeometry(r, r, h, 20).translate(0, y + h / 2, 0), '#f4ead8'), inColour(new THREE.TorusGeometry(r, 0.045, 6, 20).rotateX(Math.PI / 2).translate(0, y + 0.03, 0), k % 2 ? '#c9647c' : '#d98a9a'));
    for (let q = 0; q < 10 - k * 2; q++) { const a = (q / (10 - k * 2)) * TAU; parts.push(inColour(new THREE.SphereGeometry(0.055, 6, 5).translate(Math.cos(a) * r, y + h, Math.sin(a) * r), q % 2 ? '#c94a4a' : '#ffffff')); }
    return y + h;
  }, 0.07);
  parts.push(inColour(new THREE.TorusGeometry(0.17, 0.025, 5, 12, Math.PI).translate(0, 1.15, 0), '#7f9a55'), inColour(new THREE.ConeGeometry(0.06, 0.2, 6).translate(-0.06, 1.25, 0), '#ffffff'), inColour(new THREE.ConeGeometry(0.055, 0.2, 6).translate(0.06, 1.25, 0), '#3a3f58'));
  return mergeGeometries(parts)!;
}
const tableShape = (): THREE.BufferGeometry => mergeGeometries([inColour(new THREE.CylinderGeometry(0.95, 0.95, 0.09, 18).translate(0, 0.92, 0), '#8c6844'), ...[0, 1, 2].map((k) => inColour(new THREE.CylinderGeometry(0.06, 0.08, 0.9, 6).translate(Math.cos(k * 2.09) * 0.6, 0.45, Math.sin(k * 2.09) * 0.6), '#6d4f34'))])!;
const logsShape = (): THREE.BufferGeometry => mergeGeometries([-0.55, 0.55].map((x) => inColour(new THREE.CylinderGeometry(0.27, 0.3, 1.3, 9).rotateX(Math.PI / 2).translate(x, 0.3, 0), '#6a4c33')))!;

export class OathLandView {
  readonly group = new THREE.Group();
  private readonly stones: THREE.InstancedMesh;
  private readonly forks: THREE.InstancedMesh;
  private readonly doors: THREE.InstancedMesh;
  private readonly trims: THREE.InstancedMesh;
  private readonly cake: THREE.Mesh;
  private readonly table: THREE.Mesh;
  private readonly logs: THREE.Mesh;
  private readonly o = new THREE.Object3D();
  /** Doors over somebody's head as of the last frame, by whose, and those let go of since, with when. */
  private readonly brought = new Map<number, Carried>();
  private fallen: Carried[] = [];
  private of: World['def'] | null = null;
  private last = 0;
  /** The crown in the chalk and the edge of the turf round it, once somebody comes near. */
  private chalk: { def: World['def']; all: THREE.Group } | null = null;
  /** Everything of the levy's that lies along the paths, once it is over. */
  private left: { def: World['def']; at: Pt[] } | null = null;

  constructor() {
    const lit = (roughness = 0.92): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness }); moodLit(m); return m; };
    const many = (g: THREE.BufferGeometry, m: THREE.Material, n: number): THREE.InstancedMesh => { const i = new THREE.InstancedMesh(g, m, n); i.castShadow = i.receiveShadow = true; i.frustumCulled = false; i.raycast = () => {}; i.count = 0; this.group.add(i); return i; };
    const one = (g: THREE.BufferGeometry): THREE.Mesh => { const i = new THREE.Mesh(g, lit()); i.castShadow = i.receiveShadow = true; i.raycast = () => {}; i.visible = false; this.group.add(i); return i; };
    this.stones = many(stoneShape(), lit(), MOST.stones); this.forks = many(forkShape(), lit(), MOST.forks); this.doors = many(boardsShape(), lit(), MOST.doors); this.trims = many(trimShape(), lit(0.75), MOST.doors); this.doors.setColorAt(0, PAINTS[0]);
    this.cake = one(cakeShape()); this.table = one(tableShape()); this.logs = one(logsShape());
  }

  private cut(def: World['def'], m: Pt, ground: Ground): void {
    if (this.chalk) { this.group.remove(this.chalk.all); this.chalk.all.traverse((q) => { if (q instanceof THREE.Mesh) { q.geometry.dispose(); if (q.castShadow || q.name === 'chalk-figure') (q.material as THREE.Material).dispose(); } }); } // (the grass has the whole map's)
    const all = chalkFigure(m, ground); this.group.add(all); this.chalk = { def, all };
  }

  /** Who has a door over his head, and who has just let go of one: asked of every step, so that none falls unseen between two frames. */
  afterStep(w: World): void {
    if (!inOath(w)) return;
    const b = w.bodies, t = w.clock[0] / 60;
    if (this.of !== w.def || t < this.last - 1) { this.brought.clear(); this.fallen = []; }
    this.of = w.def; this.last = t;
    if (taleEnded(w)) { this.brought.clear(); return; }
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      const was = this.brought.get(i);
      if (b.arch[i] === ARCH.skeleton && bringsDoor(w, i)) {
        if (!was) this.fallen = this.fallen.filter((q) => q.k !== i || t - q.t > 0.5); // (a step played again after he let go)
        this.brought.set(i, { x: b.x[i], y: b.y[i], a: b.face[i] * TAU, k: i, t });
      } else if (was) { this.brought.delete(i); this.fallen.push({ ...was, t }); }
    }
  }

  sync(w: World, alpha: number, drawnAt: (i: number) => At, ground: Ground, palm: (i: number, left?: boolean) => THREE.Vector3 | null, bone: (i: number, name: string) => THREE.Object3D | null): void {
    this.group.visible = inOath(w);
    if (!this.group.visible) return;
    const o = this.o, b = w.bodies, t = (w.clock[0] + alpha) / 60, over = taleEnded(w); let s = 0, f = 0, d = 0;
    const eyes: Pt[] = []; for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) eyes.push({ x: b.x[i], y: b.y[i] });
    const seen = (p: Pt | undefined): p is Pt => !!p && eyes.some((e) => Math.hypot(e.x - p.x, e.y - p.y) < FAR);
    const set = (): void => { o.scale.setScalar(1); o.updateMatrix(); if (s < MOST.stones) this.stones.setMatrixAt(s++, o.matrix); };
    /** Upright in the grass, looking down the screen, a little crooked. */
    const stands = (p: Pt, k: number): void => { const g = ground(p.x, p.y); o.position.set(g.x, g.y - 0.2, g.z); o.rotation.set(0, -Math.PI / 2 + (hash(k * 3.3) - 0.5) * 0.4, (hash(k * 5.1) - 0.5) * 0.12, 'YXZ'); set(); };
    /** Held before body i. */
    const before = (i: number, out: number): void => { const [x, y] = drawnAt(i), a = b.face[i] * TAU, g = ground(x + Math.cos(a) * out, y + Math.sin(a) * out); o.position.set(g.x, g.y + 0.3, g.z); o.rotation.set(0, -a, -0.1, 'YXZ'); set(); };
    const going = goesUp(w);
    // (as long as the knights stand in the hollow each has his own stone beside him: oath.ts)
    const beside = (oathNow(w)?.allies.length ?? 0) > 1;
    this.logs.visible = false;
    const figure = markerOf(w.def, 'figure');
    if (seen(figure) && this.chalk?.def !== w.def) this.cut(w.def, figure, ground);
    if (this.chalk) this.chalk.all.visible = seen(figure);
    for (let k = 0; k < SWORN.length; k++) {
      const m = markerOf(w.def, STONES[k][0]), i = swornBody(w, k), g = going.find((q) => q.k === k);
      if (k === 3 && seen(m)) { const p = ground(m.x, m.y); this.logs.visible = true; this.logs.position.set(p.x, p.y, p.z); }
      if (g?.carries) {
        // (on his back, low enough that his head is over it)
        const [x, y] = drawnAt(g.i), a = b.face[g.i] * TAU, back = 0.62, p = ground(x, y), sway = 0.04 * Math.sin(t * 6);
        o.position.set(p.x - Math.cos(a) * (back + 0.25), p.y + 0.95, p.z - Math.sin(a) * (back + 0.25)); o.rotation.set(sway, -a, -0.3, 'YXZ'); set();
        continue;
      }
      if (!g && hasGone(w, k)) { const r = over && !beside ? markerOf(w.def, `rest-${k}`) : undefined; if (seen(r)) stands(r, k); continue; }
      if (i >= 0 && k === 0 && behindStone(w, i)) { before(i, 0.9); continue; }
      if (i >= 0 && k === 2) { before(i, 0.95); continue; }
      if (!seen(m)) continue;
      const flat = STONES[k][1];
      if (flat) { const p = ground(m.x, m.y); o.position.set(p.x - 1.2, p.y + flat, p.z); o.rotation.set(0, 0, -Math.PI / 2, 'YXZ'); set(); } else stands(m, k);
    }
    const spear = swornBody(w, 1), hand = spear >= 0 ? palm(spear) : null;
    if (hand) {
      // his fork is level as he fights, and drawn back before it thrusts (the arm does that)
      const a = b.face[spear] * TAU; o.rotation.set(0, -a, 0.05, 'YXZ'); o.scale.setScalar(FORK.big);
      o.position.copy(hand).addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(o.quaternion), -FORK.held); o.updateMatrix(); this.forks.setMatrixAt(f++, o.matrix);
    }
    const door = (x: number, y: number, z: number, turn: number, tip: number, k: number): void => { if (d >= MOST.doors) return; o.position.set(x, y, z); o.rotation.set(0, turn, tip, 'YXZ'); o.scale.setScalar(1); o.updateMatrix(); this.doors.setMatrixAt(d, o.matrix); this.doors.setColorAt(d, PAINTS[k % PAINTS.length]); this.trims.setMatrixAt(d++, o.matrix); };
    // doors on their way to the king, over the heads of whoever brings them
    if (!over) for (const [i, q] of this.brought) { const [x, y] = drawnAt(i); if (bringsDoor(w, i)) { q.x = x; q.y = y; } }
    for (const q of this.brought.values()) { const g = ground(q.x, q.y); door(g.x - Math.cos(q.a) * 0.96, g.y + OVERHEAD, g.z - Math.sin(q.a) * 0.96, -q.a, -Math.PI / 2 + 0.08, q.k); }
    // (thrown down to one side of whoever had it, a door turns over once in the air a little and lies there)
    this.fallen = this.fallen.filter(seen);
    for (const q of this.fallen) {
      const u = Math.min(1, Math.max(0, t - q.t) / 0.55), side = q.k % 2 ? 1 : -1, out = side * (1.25 + 0.3 * hash(q.k * 1.3)) * u, back = 0.96 * (1 - 0.3 * u), turn = -q.a - side * (0.5 + 0.7 * hash(q.k * 2.7)) * u;
      const g = ground(q.x - Math.cos(q.a) * back - Math.sin(q.a) * out, q.y - Math.sin(q.a) * back + Math.cos(q.a) * out), up = u < 1 ? OVERHEAD * (1 - u * u) + 0.5 * Math.sin(Math.PI * u) : 0;
      door(g.x, g.y + up + 0.24, g.z, turn, -Math.PI / 2 + 0.08 * (1 - u) + 0.25 * Math.sin(Math.PI * u) + 0.03, q.k);
    }
    // the cart they had with them: forks across it, and two doors
    const cart = markerOf(w.def, 'whitepath-cart');
    if (seen(cart)) {
      const g = ground(cart.x, cart.y);
      for (let k = 0; k < 6; k++) { o.position.set(g.x - LONG * 0.45, g.y + 1.12 + k * 0.05, g.z - 0.5 + k * 0.2); o.rotation.set(0, (hash(k * 2.1) - 0.5) * 0.3, 0.05); o.scale.setScalar(1); o.updateMatrix(); this.forks.setMatrixAt(f++, o.matrix); }
      door(g.x + 1.7, g.y - 0.05, g.z + 0.9, -Math.PI / 2 - 0.2, 0.34, 2); door(g.x + 2.1, g.y - 0.05, g.z + 1.2, -Math.PI / 2 - 0.05, 0.42, 5);
    }
    if (over) {
      if (this.left?.def !== w.def) this.left = { def: w.def, at: w.def.markers.filter((m) => m.id.startsWith('left-')) };
      this.left.at.forEach((p, k) => {
        if (!seen(p)) return;
        const g = ground(p.x, p.y);
        if (k % 3 === 2) { door(g.x, g.y + 0.1, g.z, hash(k * 1.7) * 0.5 - 0.25, -Math.PI / 2 + 0.05, k); return; }
        if (f < MOST.forks) { o.position.set(g.x, g.y - 0.25, g.z); o.rotation.set(0, hash(k * 4.3) * TAU, Math.PI / 2 - 0.09, 'YXZ'); o.scale.setScalar(1); o.updateMatrix(); this.forks.setMatrixAt(f++, o.matrix); }
      });
    }
    // the cake: over here on its cart, and afterwards over there
    const by = markerOf(w.def, over ? 'wedding-cake' : 'ingrid-cart'); this.cake.visible = this.table.visible = false;
    if (seen(by)) { const g = ground(by.x, by.y); this.cake.visible = true; this.table.visible = over; this.cake.position.set(g.x, g.y + (over ? 0.96 : 1.12), g.z); this.table.position.copy(g); }
    this.stones.count = s; this.forks.count = f; this.doors.count = this.trims.count = d;
    for (const m of [this.stones, this.forks, this.doors, this.trims]) m.instanceMatrix.needsUpdate = true; if (this.doors.instanceColor) this.doors.instanceColor.needsUpdate = true;
  }
}
