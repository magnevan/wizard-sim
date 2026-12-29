/**
 * A stand-in for the ox (sim ox.ts), put together from round shapes: he is hinged in the middle, his fore part over his chest and his
 * hind part over his hips, each turned the way it goes, and his legs step by how far he has walked. Sizes are in sim u (0.6 m).
 * HACK(until his real model is made): round shapes in place of a sculpted ox.
 */
import * as THREE from 'three';
import { OX, OX_DOES, T, type OxNow } from '@wizard-sim/sim';

/** u over the ground: the middle of his barrel and his hips' height; u to each side a leg stands, and how thick it is; u he walks in one round of steps. */
const BACK = 4.05, HIP = 3.3, WIDE = 1.15, LEG = 0.46, STRIDE = 4.4;
/** How far a leg swings (radians), and u a foot is lifted. */
const SWING = 0.34, LIFT = 0.55;
/** His neck's root, before his chest and over the ground, and how low his head hangs as he walks and as he bellows (radians). */
const NECK = [1.7, 4.7] as const, HANGS = -0.22, CALLS = 0.42;
const HIDE = 0x603a2a, DARK = 0x33201a, PALE = 0xd8bd97, HORN = 0xe9dcc0, WOOD = 0x9a6b3c;
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

interface Leg { hip: THREE.Object3D; at: number }

export class OxModel {
  readonly group = new THREE.Group();
  private readonly fore = new THREE.Group();
  private readonly hind = new THREE.Group();
  private readonly belly: THREE.Mesh;
  private readonly head = new THREE.Group();
  private readonly tail = new THREE.Group();
  private readonly legs: Leg[] = [];
  private readonly mats: THREE.MeshStandardMaterial[] = [];
  /** How low his head hangs now, and how solid he is drawn. */
  private nod = HANGS;
  private solid = 1;

  constructor() {
    const mat = (color: number, roughness = 0.95): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ color, roughness }); this.mats.push(m); return m; };
    const hide = mat(HIDE), dark = mat(DARK), pale = mat(PALE), horn = mat(HORN, 0.5), wood = mat(WOOD);
    const ball = new THREE.SphereGeometry(1, 20, 14);
    const put = (to: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, at: readonly [number, number, number], size: readonly [number, number, number] = [1, 1, 1]): THREE.Mesh => {
      const o = new THREE.Mesh(g, m); o.position.set(...at); o.scale.set(...size); o.castShadow = o.receiveShadow = true; o.raycast = () => {}; to.add(o); return o;
    };
    put(this.fore, ball, hide, [0.1, BACK + 0.1, 0], [2.35, 2.05, 1.8]);
    put(this.fore, ball, hide, [-0.1, BACK + 1.35, 0], [1.5, 1.0, 1.05]);
    put(this.fore, ball, hide, [1.6, BACK + 0.35, 0], [1.6, 1.35, 1.1]);
    put(this.fore, ball, pale, [1.9, BACK - 0.7, 0], [0.8, 1.15, 0.4]);
    put(this.hind, ball, hide, [0.1, BACK, 0], [2.2, 1.95, 1.75]);
    put(this.hind, ball, hide, [-0.9, BACK + 0.5, 0], [1.1, 1.1, 1.3]);
    this.belly = put(this.group, ball, hide, [0, BACK - 0.05, 0], [2.7, 1.9, 1.72]);
    // the yoke he wears: a beam over his neck and a bow under it
    put(this.fore, new THREE.CylinderGeometry(0.24, 0.24, 3.5, 10).rotateX(Math.PI / 2), wood, [1.75, BACK + 1.75, 0]);
    put(this.fore, new THREE.TorusGeometry(1.25, 0.11, 8, 24).rotateY(Math.PI / 2), wood, [1.75, BACK + 0.5, 0], [1, 1.1, 1]);
    // his head, from the neck's root on; his nose is +x
    this.head.position.set(NECK[0] + 0.9, NECK[1], 0);
    put(this.head, ball, hide, [0.75, 0, 0], [1.1, 0.88, 0.82]);
    put(this.head, ball, hide, [1.65, -0.3, 0], [0.85, 0.6, 0.6]);
    put(this.head, ball, pale, [2.2, -0.42, 0], [0.5, 0.5, 0.58]);
    put(this.head, ball, dark, [0.35, 0.75, 0], [0.6, 0.4, 0.55]);
    for (const side of [1, -1]) {
      put(this.head, ball, dark, [2.6, -0.32, side * 0.24], [0.1, 0.1, 0.1]);
      put(this.head, ball, dark, [1.3, 0.22, side * 0.62], [0.13, 0.15, 0.1]);
      put(this.head, ball, hide, [0.3, 0.2, side * 1.25], [0.2, 0.26, 0.6]);
      const curve = new THREE.CatmullRomCurve3([[0.5, 0.55, 0.5], [0.45, 0.7, 1.3], [0.7, 1.0, 2.0], [1.05, 1.6, 2.2]].map(([x, y, z]) => new THREE.Vector3(x, y, z * side)));
      const g = new THREE.TubeGeometry(curve, 14, 0.2, 8), p = g.attributes.position, c = new THREE.Vector3();
      // (thinner to its tip)
      for (let q = 0; q <= 14; q++) { curve.getPointAt(q / 14, c); for (let e = 0; e <= 8; e++) { const n = q * 9 + e, k = 1 - 0.85 * (q / 14) ** 1.5; p.setXYZ(n, lerp(c.x, p.getX(n), k), lerp(c.y, p.getY(n), k), lerp(c.z, p.getZ(n), k)); } }
      g.computeVertexNormals();
      put(this.head, g, horn, [0, 0, 0]);
    }
    this.fore.add(this.head);
    for (const [part, x, first] of [[this.fore, 0.2, 0], [this.hind, -0.5, 0.75]] as const) for (const side of [1, -1]) {
      const hip = new THREE.Group(); hip.position.set(x, HIP, side * WIDE);
      put(hip, ball, hide, [0, -0.2, 0], [0.8, 1.25, 0.6]);
      put(hip, new THREE.CylinderGeometry(LEG, LEG * 0.72, HIP - 0.6, 10), hide, [0, -(HIP - 0.6) / 2 - 0.3, 0]);
      put(hip, new THREE.CylinderGeometry(LEG * 0.85, LEG * 1.1, 0.5, 10), dark, [0.06, -HIP + 0.25, 0]);
      part.add(hip);
      this.legs.push({ hip, at: first + (side > 0 ? 0 : 0.5) });
    }
    this.tail.position.set(-1.95, BACK + 0.8, 0);
    put(this.tail, new THREE.CylinderGeometry(0.12, 0.08, 2.2, 6), hide, [0, -1.1, 0]); put(this.tail, ball, dark, [0, -2.3, 0], [0.22, 0.5, 0.22]);
    this.hind.add(this.tail);
    this.group.add(this.fore, this.hind);
  }

  /** Stands him over the three scene points along his back. `t`: s; `seen`: somebody he would hide is behind him, so he is drawn thin. */
  pose(o: OxNow, at: readonly THREE.Vector3[], t: number, dt: number, seen: boolean): void {
    const [c, m, h] = at, turn = (a: THREE.Vector3, b: THREE.Vector3): number => Math.atan2(-(a.z - b.z), a.x - b.x);
    const foreTurn = turn(c, m), hindTurn = turn(m, h);
    this.fore.position.copy(c); this.fore.rotation.y = foreTurn;
    this.hind.position.copy(h); this.hind.rotation.y = hindTurn;
    this.belly.position.set(m.x, m.y + BACK - 0.05, m.z); this.belly.rotation.y = turn(c, h);
    this.belly.scale.x = Math.min(2.7, c.distanceTo(h) / 2);
    const round = o.went / STRIDE, going = o.does === OX_DOES.walks || o.does === OX_DOES.backs ? 1 : 0;
    for (const l of this.legs) {
      const p = (round + l.at) * Math.PI * 2, moves = Math.min(1, Math.abs(o.speed) / 1.2) * going;
      l.hip.rotation.z = Math.sin(p) * SWING * moves; l.hip.position.y = HIP + Math.max(0, Math.cos(p)) * LIFT * moves;
    }
    const sway = Math.sin(round * Math.PI * 4) * 0.05 * going;
    this.fore.position.y += sway; this.hind.position.y -= sway;
    const calls = o.does === OX_DOES.bellows && (o.t / 60) % OX.bellows < 1.6, shakes = o.shakes ? Math.sin(((T(OX.shakes) - o.shakes) / 60) * 26) * 0.42 * Math.min(1, o.shakes / 20) : 0;
    this.nod += ((calls ? CALLS : HANGS) - this.nod) * (1 - Math.exp(-dt * 7));
    // his head turns ahead of his chest, the way he is going
    const ahead = Math.atan2(Math.sin(-o.face * Math.PI * 2 - foreTurn), Math.cos(-o.face * Math.PI * 2 - foreTurn));
    this.head.rotation.set(shakes * 0.5, Math.max(-0.6, Math.min(0.6, ahead)) + shakes, this.nod + sway + Math.sin(t * 1.3) * 0.03, 'YZX');
    this.tail.rotation.set(Math.sin(t * 1.9) * 0.3, 0, -0.18);
    this.solid += ((seen ? 0.6 : 1) - this.solid) * (1 - Math.exp(-dt * 9));
    const thin = this.solid < 0.985;
    for (const x of this.mats) { if (x.transparent !== thin) { x.transparent = thin; x.needsUpdate = true; } x.opacity = thin ? this.solid : 1; }
  }
}
