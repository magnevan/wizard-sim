/**
 * Bo's cart (sim carter.ts): a hand cart of turnips with a lantern on a post in it, and the light round that, drawn as the town's lamps are
 * (town-lamps.ts). Its wheels turn by the way it has gone. Read from the world each frame. why: design/2026-12-29-the-lamps
 */
import * as THREE from 'three';
import { CARTER, carterNow, type World } from '@wizard-sim/sim';
import { kitModel } from '../world/kit-render';
import { LANTERN } from './kit-scene';
import { TownLamps, type LampKind } from './town-lamps';

/** The cart's wheels in its one mesh (model u; its shafts point to -x): where their middle is, how big they are, and from how far out they begin. */
const WHEEL = { x: 0.68, y: 0.75, r: 0.8, from: 0.86 };
/** The lantern's post: its size, and where it stands in the cart, on the bed. */
const POST = { k: 0.72, x: 0.95, y: 0.75 };
/** Turnips: how many, how big, and what they are painted. */
const LOAD = { n: 15, r: 0.25, tops: 0x9c5a80, tips: 0xf0e6cc, stalks: 0x6f8f3a };

/** The triangles of `mesh` for which `of` holds, as a mesh of their own about (x, y), and taken off the old one. */
function split(mesh: THREE.Mesh, of: (p: THREE.Vector3) => boolean, x: number, y: number): THREE.Mesh {
  const g = mesh.geometry, at = g.getAttribute('position'), ix = g.index!, mine: number[] = [], rest: number[] = [], p = new THREE.Vector3();
  for (let n = 0; n < ix.count; n += 3) { const t = [0, 1, 2].map((k) => ix.getX(n + k)); (t.every((q) => of(p.fromBufferAttribute(at, q))) ? mine : rest).push(...t); }
  const own = g.clone(); own.setIndex(mine); own.translate(-x, -y, 0);
  mesh.geometry = g.clone(); mesh.geometry.setIndex(rest);
  const o = new THREE.Mesh(own, mesh.material); o.position.set(x, y, 0); mesh.parent!.add(o);
  return o;
}

export class CarterCart {
  private readonly lamp: TownLamps;
  private wheels: THREE.Object3D | null = null;
  private last: { x: number; y: number } | null = null;

  constructor(parent: THREE.Object3D) {
    const [fx, fy, fz] = LANTERN['dress.lantern-post'], kind: LampKind = { model: () => this.make(), flame: [-POST.x + fx * POST.k, POST.y + fy * POST.k, fz * POST.k], light: CARTER.light, pool: 0.4, core: 0.9 };
    this.lamp = new TownLamps(parent, kind);
  }
  hide(): void { this.lamp.hide(); this.last = null; }

  private make(): THREE.Object3D | null {
    const cart = kitModel('cart'), post = kitModel('lantern-post');
    if (!cart || !post) return null;
    // (its shafts to -x, and the way it goes is +x here)
    const all = new THREE.Group(), turned = new THREE.Group(); turned.rotation.y = Math.PI; turned.add(cart); all.add(turned);
    let body: THREE.Mesh | undefined; cart.traverse((o) => { if ((o as THREE.Mesh).isMesh) body ??= o as THREE.Mesh; });
    if (body?.geometry.index) this.wheels = split(body, (p) => Math.abs(p.z) > WHEEL.from && Math.hypot(p.x - WHEEL.x, p.y - WHEEL.y) < WHEEL.r, WHEEL.x, WHEEL.y);
    post.scale.setScalar(POST.k); post.position.set(-POST.x, POST.y, 0); all.add(post);
    const ball = new THREE.SphereGeometry(1, 9, 7), own = ball.getAttribute('position'), paint = new Float32Array(own.count * 3), top = new THREE.Color(LOAD.tops), tip = new THREE.Color(LOAD.tips), stalk = new THREE.Color(LOAD.stalks), c = new THREE.Color();
    for (let i = 0; i < own.count; i++) c.lerpColors(tip, top, THREE.MathUtils.smoothstep(own.getY(i), 0.15, 0.45)).lerp(stalk, THREE.MathUtils.smoothstep(own.getY(i), 0.8, 0.92)).toArray(paint, i * 3);
    ball.setAttribute('color', new THREE.BufferAttribute(paint, 3));
    const load = new THREE.InstancedMesh(ball, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), LOAD.n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let n = 0; n < LOAD.n; n++) {
      const a = n * 2.4, r = Math.sqrt((n + 0.5) / LOAD.n), s = LOAD.r * (0.85 + 0.3 * ((n * 0.37) % 1));
      m.compose(new THREE.Vector3(-0.5 + Math.cos(a) * r * 0.85, 1.42 + 0.22 * (1 - r), Math.sin(a) * r * 0.55), q.setFromEuler(e.set(n * 1.7, n, n * 0.9)), new THREE.Vector3(s, s * 0.95, s)); load.setMatrixAt(n, m);
    }
    all.add(load);
    all.traverse((o) => { o.castShadow = o.receiveShadow = true; o.raycast = () => {}; });
    return all;
  }

  sync(w: World, t: number, ground: (x: number, y: number) => THREE.Vector3): void {
    const c = carterNow(w);
    if (!c) { this.lamp.sync([null], t, ground); this.last = null; return; }
    if (this.wheels && this.last) this.wheels.rotation.z += Math.min(1, Math.hypot(c.x - this.last.x, c.y - this.last.y)) / WHEEL.y;
    this.last = { x: c.x, y: c.y };
    this.lamp.sync([{ x: c.x, y: c.y, lit: c.k > 0, heat: c.k > 0 ? 0 : c.heat, ember: true, turn: -c.face * Math.PI * 2, share: c.k > 0 ? c.r / CARTER.light : 1 }], t, ground);
  }
}
